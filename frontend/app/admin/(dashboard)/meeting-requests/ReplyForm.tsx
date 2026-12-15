"use client";

import { useActionState } from "react";
import { replyToMeetingRequest, type ReplyState } from "./actions";
import type { MeetingRequest } from "@/lib/types";
import { useAdminFeedback } from "@/components/admin/AdminFeedback";

export default function ReplyForm({ request }: { request: MeetingRequest }) {
  const { showSuccess } = useAdminFeedback();
  // Confirm from the action itself, because this form is swapped for the "replied" view as soon as it succeeds.
  const [state, action, pending] = useActionState<ReplyState, FormData>(async (prev, formData) => {
    const result = await replyToMeetingRequest(prev, formData);
    if (result?.ok) showSuccess({ title: "Reply sent", detail: "They'll get it by email." });
    return result;
  }, undefined);


  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="id" value={request.id} />
      <textarea
        name="replyMessage"
        rows={3}
        required
        placeholder={`Hi ${request.name}, ...`}
        className="admin-input"
      />
      {state?.ok === false && <p className="text-xs text-red-500">{state.error}</p>}
      <button type="submit" disabled={pending} className="admin-btn admin-btn-primary px-4 py-1.5 text-xs">
        {pending ? "Sending…" : "Send reply"}
      </button>
    </form>
  );
}
