-- Lets the admin reply to a meeting request from /admin, and records what was sent and when.

alter table public.meeting_requests
  add column if not exists status text not null default 'pending' check (status in ('pending', 'replied'));
alter table public.meeting_requests add column if not exists reply_message text;
alter table public.meeting_requests add column if not exists replied_at timestamptz;

-- 007 only gave the admin select/insert/delete, and replying needs update too.
create policy "admin update" on public.meeting_requests for update
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
