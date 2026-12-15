-- Adds the missing Storage write policies; without them uploads fail with "Bucket not found". Safe to rerun.

drop policy if exists "public read portfolio-content" on storage.objects;
drop policy if exists "authenticated insert portfolio-content" on storage.objects;
drop policy if exists "authenticated update portfolio-content" on storage.objects;
drop policy if exists "authenticated delete portfolio-content" on storage.objects;

create policy "public read portfolio-content" on storage.objects for select
  using (bucket_id = 'portfolio-content');
create policy "authenticated insert portfolio-content" on storage.objects for insert
  with check (bucket_id = 'portfolio-content' and auth.role() = 'authenticated');
create policy "authenticated update portfolio-content" on storage.objects for update
  using (bucket_id = 'portfolio-content' and auth.role() = 'authenticated');
create policy "authenticated delete portfolio-content" on storage.objects for delete
  using (bucket_id = 'portfolio-content' and auth.role() = 'authenticated');
