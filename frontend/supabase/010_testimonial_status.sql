-- Lets visitors submit a testimonial, held as "pending" until an admin approves it.

-- Default is 'approved' on purpose: ADD COLUMN backfills existing rows, and 'pending' would hide the live ones.
alter table public.testimonials
  add column if not exists status text not null default 'approved' check (status in ('pending', 'approved'));

drop policy if exists "public read" on public.testimonials;
create policy "public read approved" on public.testimonials for select using (status = 'approved');

-- Visitors can only insert as "pending", never approved directly.
create policy "anon insert pending" on public.testimonials for insert
  with check (status = 'pending');
