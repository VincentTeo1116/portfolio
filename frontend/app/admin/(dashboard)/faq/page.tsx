import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import PageHeader from "@/components/admin/PageHeader";
import DeleteButton from "@/components/admin/DeleteButton";
import { AdminForm } from "@/components/admin/AdminFeedback";
import { deleteFaq, saveFaq } from "./actions";

type Entry = { id: string; question: string; answer: string; is_published: boolean };

function Fields({ entry }: { entry?: Entry }) {
  const key = entry?.id ?? "new";
  return (
    <>
      {entry && <input type="hidden" name="id" value={entry.id} />}
      <div>
        <label className="admin-label" htmlFor={`question-${key}`}>Question</label>
        <input id={`question-${key}`} name="question" defaultValue={entry?.question} maxLength={200} className="admin-input" required />
      </div>
      <div>
        <label className="admin-label" htmlFor={`answer-${key}`}>Answer</label>
        <textarea id={`answer-${key}`} name="answer" defaultValue={entry?.answer} maxLength={800} rows={3} className="admin-input" required />
      </div>
      <label className="flex items-center gap-2 text-sm text-text-secondary">
        <input type="checkbox" name="published" defaultChecked={entry?.is_published ?? true} />
        Published
      </label>
    </>
  );
}

export default async function FaqPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("faq").select("id, question, answer, is_published").order("sort_order");
  const entries = (data ?? []) as Entry[];

  return (
    <div>
      <PageHeader eyebrow="Chatbot" title="Questions and answers" />
      <p className="mb-6 max-w-2xl text-sm text-text-secondary">
        What the chatbot should say about things the rest of the site does not cover. Published answers are public, so leave out
        anything private.
      </p>

      {error ? (
        <p className="admin-card p-6 text-sm text-text-secondary">
          Run supabase/033_chatbot_faq_and_built_on.sql in the Supabase SQL editor first.
        </p>
      ) : (
        <div className="max-w-2xl space-y-4">
          {entries.map((entry) => (
            <div key={entry.id} className="admin-card space-y-3 p-6">
              <AdminForm action={saveFaq} message="Changes saved" className="space-y-4">
                <Fields entry={entry} />
                <button type="submit" className="admin-btn admin-btn-primary">Save</button>
              </AdminForm>
              <AdminForm action={deleteFaq} message="Entry deleted">
                <input type="hidden" name="id" value={entry.id} />
                <DeleteButton what="this question" className="admin-btn admin-btn-danger px-3 py-1.5 text-xs" />
              </AdminForm>
            </div>
          ))}

          <AdminForm key={entries.length} action={saveFaq} message="Question added" className="admin-card space-y-4 p-6">
            <h2 className="text-sm font-semibold text-foreground">Add a question</h2>
            <Fields />
            <button type="submit" className="admin-btn admin-btn-primary">Add</button>
          </AdminForm>
        </div>
      )}
    </div>
  );
}
