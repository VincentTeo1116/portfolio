-- Adds testimonials: a short quote, who said it, and an optional small avatar photo.

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  author_role text not null default '',
  quote text not null,
  avatar_path text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.testimonials (sort_order);

alter table public.testimonials enable row level security;

create policy "public read" on public.testimonials for select using (true);
create policy "admin write" on public.testimonials for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- No new Storage policies needed: the bucket policies in schema.sql already cover any new folder.
