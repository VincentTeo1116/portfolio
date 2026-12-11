-- 1. projects.built_on: the month a project was built, so the chatbot knows which ones are the latest. Fill it in per project in
--    /admin/projects. While it is empty, the day the project was added to the site is used instead.
-- 2. faq: your own questions and answers, edited at /admin/faq, for things the rest of the site does not say.
--    Published answers are public: the chatbot repeats them and anyone can read them. Put nothing private there.
--
-- Safe to run more than once. After running it, press "Sync chatbot now" on /admin/chatbot.

alter table public.projects add column if not exists built_on date;
update public.projects set built_on = date '2026-12-01' where slug = 'cuti2u' and built_on is null;

create table if not exists public.faq (
  id uuid primary key default gen_random_uuid(),
  question text not null unique,
  answer text not null,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.faq enable row level security;

drop policy if exists "public read published" on public.faq;
create policy "public read published" on public.faq for select using (is_published);

drop policy if exists "admin write" on public.faq;
create policy "admin write" on public.faq for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

insert into public.faq (question, answer, sort_order) values
  ('What kind of work or opportunities is Vincent looking for?',
   'Part-time or freelance work while still studying, and a full-time graduate role after graduating (expected December 2027).', 0),
  ('Which roles is Vincent most interested in?',
   'AI and machine learning engineering, full-stack development, and data or forecasting work.', 1),
  ('Where can Vincent work? Is remote work or relocating possible?',
   'Vincent is based in Kuala Lumpur and is also open to remote work or relocating overseas.', 2)
on conflict (question) do nothing;
