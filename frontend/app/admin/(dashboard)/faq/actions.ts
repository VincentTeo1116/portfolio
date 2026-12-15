"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { queueChatbotSync } from "@/lib/chatbot-sync";
import { requireAdmin } from "@/lib/auth";

const MAX_QUESTION = 200;
const MAX_ANSWER = 800;

/** No id in the form means add a new entry; otherwise save the one it names. */
export async function saveFaq(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const question = String(formData.get("question") ?? "").trim();
  const answer = String(formData.get("answer") ?? "").trim();
  if (!question || !answer) return { error: "Fill in both the question and the answer." };
  if (question.length > MAX_QUESTION || answer.length > MAX_ANSWER) {
    return { error: `Keep the question within ${MAX_QUESTION} characters and the answer within ${MAX_ANSWER}.` };
  }

  const supabase = await createClient();
  const row = { question, answer, is_published: formData.get("published") === "on" };
  let error;
  if (id) {
    ({ error } = await supabase.from("faq").update(row).eq("id", id));
  } else {
    const { count } = await supabase.from("faq").select("*", { count: "exact", head: true });
    ({ error } = await supabase.from("faq").insert({ ...row, sort_order: count ?? 0 }));
  }
  if (error) return { error: error.message };

  queueChatbotSync();
  revalidatePath("/admin/faq");
  return { ok: true };
}

export async function deleteFaq(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("faq").delete().eq("id", String(formData.get("id") ?? ""));
  if (error) return { error: error.message };

  queueChatbotSync();
  revalidatePath("/admin/faq");
  return { ok: true };
}
