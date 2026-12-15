"use server";

import { HUMAN_CHECK_MESSAGE, passesHumanCheck, RATE_LIMIT_MESSAGE, tooManyRequests } from "@/lib/request-guard";
import { createClient } from "@/lib/supabase/server";
import { validateTestimonial, hasErrors, type TestimonialErrors } from "@/lib/validation/testimonial";

export type TestimonialState =
  | { ok: true }
  | { ok: false; errors?: TestimonialErrors; error?: string }
  | undefined;

export async function submitTestimonial(
  _prevState: TestimonialState,
  formData: FormData
): Promise<TestimonialState> {
  // Honeypot: only bots fill this hidden field, so fake a success and they won't adjust and retry.
  if (String(formData.get("website") ?? "").trim()) return { ok: true };

  if (await tooManyRequests("testimonial", 5, 10 * 60 * 1000)) return { ok: false, error: RATE_LIMIT_MESSAGE };

  const input = {
    authorName: String(formData.get("authorName") ?? ""),
    authorRole: String(formData.get("authorRole") ?? ""),
    quote: String(formData.get("quote") ?? ""),
  };

  // Checked again on the server, since anyone can skip the client checks by posting the form directly.
  const errors = validateTestimonial(input);
  if (hasErrors(errors)) return { ok: false, errors };
  if (!(await passesHumanCheck(formData))) return { ok: false, error: HUMAN_CHECK_MESSAGE };

  const supabase = await createClient();
  const { error } = await supabase.from("testimonials").insert({
    author_name: input.authorName.trim().replace(/\s+/g, " "),
    author_role: input.authorRole.trim(),
    quote: input.quote.trim(),
    // Set here as well as in the column default and RLS: a testimonial stays hidden until an admin approves it.
    status: "pending",
  });

  if (error) {
    // Logged server-side only, never shown to the visitor.
    console.error("testimonials insert failed:", error.message);
    return { ok: false, error: "Something went wrong submitting your testimonial. Please try again." };
  }

  return { ok: true };
}
