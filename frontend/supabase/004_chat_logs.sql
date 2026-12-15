-- Chatbot question log: the backend inserts (src/services/chat_logging.py), only the admin can read.

create table public.chat_logs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  matched boolean not null default false,
  top_score real,
  cache_hit boolean not null default false,
  latency_ms int,
  created_at timestamptz not null default now()
);
create index on public.chat_logs (created_at desc);

alter table public.chat_logs enable row level security;

-- No "public read" policy on purpose: visitor questions must not be readable with the anon key.
create policy "anon insert" on public.chat_logs for insert with check (true);
create policy "admin read" on public.chat_logs for select using (auth.role() = 'authenticated');
