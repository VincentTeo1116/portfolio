-- Replaces the one-line YYC internship description with short bullets from the internship logbook. Safe to rerun.
-- Check the wording with your supervisor first: internal names and accuracy figures are left out on purpose.

begin;

-- 1. Bullet points (one per line).
update public.work_experience
set detail = $$Built a finance-claim automation app that reads invoices with OCR and an LLM and exports the completed claim form.
Built an internal knowledge base where staff search documents and ask questions, with every answer citing its source.
Improved and evaluated the company's RAG chatbot using fixed test question sets, retrieval tuning and reranker comparisons.
Benchmarked eight OCR tools for PDF-to-Markdown conversion.$$
where company like 'YYC Holdings%'
  and (btrim(detail, E' \r\n\t') = 'AI RAG Chatbot' or detail like 'Built a finance-claim automation app that reads uploaded invoices%');

-- 2. Start month, from the logbook (14 Sept 2026). Remove this statement if "Aug 2026" is correct.
update public.work_experience
set period = 'Sep 2026 - Now'
where company like 'YYC Holdings%' and period = 'Sep 2026 - Now';

commit;
