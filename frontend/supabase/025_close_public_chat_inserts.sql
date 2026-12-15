-- Removes the public insert rule on chat logs and feedback; the backend writes with its own private key instead.
-- Run only after the backend has SUPABASE_SERVICE_ROLE_KEY set, or logs and feedback stop being saved.

drop policy if exists "anon insert" on public.chat_logs;
drop policy if exists "anon insert" on public.chat_feedback;

-- To undo, recreate the "anon insert" policy (for insert with check (true)) on both tables.
