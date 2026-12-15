"use server";

import { after } from "next/server";
import { getProfile } from "@/lib/data";
import { sendMeetingRequestEmail } from "@/lib/notify";
import { HUMAN_CHECK_MESSAGE, passesHumanCheck, RATE_LIMIT_MESSAGE, tooManyRequests } from "@/lib/request-guard";
import { createClient } from "@/lib/supabase/server";
import { validateMeetingRequest, hasErrors, type MeetingRequestErrors } from "@/lib/validation/meetingRequest";

export type MeetingRequestState =
  | { ok: true; recorded?: true }
  | { ok: false; errors?: MeetingRequestErrors; error?: string }
  | undefined;

export async function submitMeetingRequest(
  _prevState: MeetingRequestState,
  formData: FormData
): Promise<MeetingRequestState> {
  // Honeypot: only bots fill this hidden field, so fake a success and they won't adjust and retry.
  if (String(formData.get("website") ?? "").trim()) return { ok: true };

  // Every submission emails the owner, so allow only a handful per visitor per 10 minutes.
  if (await tooManyRequests("meeting-request", 5, 10 * 60 * 1000)) return { ok: false, error: RATE_LIMIT_MESSAGE };

  const input = {
    name: String(formData.get("name") ?? ""),
    position: String(formData.get("position") ?? ""),
    company: String(formData.get("company") ?? ""),
    email: String(formData.get("email") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    message: String(formData.get("message") ?? ""),
  };

  // Checked again on the server, since anyone can skip the client checks by posting the form directly.
  const errors = validateMeetingRequest(input);
  if (hasErrors(errors)) return { ok: false, errors };
  if (!(await passesHumanCheck(formData))) return { ok: false, error: HUMAN_CHECK_MESSAGE };

  const supabase = await createClient();
  const { error } = await supabase.from("meeting_requests").insert({
    name: input.name.trim().replace(/\s+/g, " "),
    position: input.position.trim(),
    company: input.company.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    message: input.message.trim() || null,
  });

  if (error) {
    // Logged server-side only, never shown to the visitor.
    console.error("meeting_requests insert failed:", error.message);
    return { ok: false, error: "Something went wrong submitting your request. Please try again or email me directly." };
  }

  // Runs after the response is sent, so a slow or missing email provider can't fail the submission.
  after(async () => {
    const profile = await getProfile().catch(() => null);
    if (profile?.contact.email) {
      await sendMeetingRequestEmail(input, profile.contact.email);
    }
  });

  return { ok: true, recorded: true };
}
