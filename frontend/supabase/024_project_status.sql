-- Lets the admin hide a project without deleting it; sort_order is untouched, so it comes back in the same place.
-- The read policy changes too, so the public key can't read a hidden project at all.

alter table public.projects
  add column if not exists status text not null default 'published' check (status in ('published', 'hidden'));

drop policy if exists "public read" on public.projects;
create policy "public read published" on public.projects for select using (status = 'published');

-- A hidden project's image list is private as well.
drop policy if exists "public read" on public.project_images;
create policy "public read published" on public.project_images for select using (
  exists (select 1 from public.projects p where p.id = project_id and p.status = 'published')
);
