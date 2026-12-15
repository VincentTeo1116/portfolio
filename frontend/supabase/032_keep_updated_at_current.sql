-- Triggers keep "last changed" current on projects and research however they're edited. Reordering doesn't count.

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end
$$;

drop trigger if exists projects_touch_updated_at on public.projects;
create trigger projects_touch_updated_at before update on public.projects
  for each row when ((to_jsonb(old) - 'updated_at' - 'sort_order') is distinct from (to_jsonb(new) - 'updated_at' - 'sort_order'))
  execute function public.touch_updated_at();

drop trigger if exists research_touch_updated_at on public.research;
create trigger research_touch_updated_at before update on public.research
  for each row when ((to_jsonb(old) - 'updated_at' - 'sort_order') is distinct from (to_jsonb(new) - 'updated_at' - 'sort_order'))
  execute function public.touch_updated_at();

-- Adding, removing or changing a picture changes the project's page too.
create or replace function public.touch_project_of_image() returns trigger language plpgsql as $$
begin
  update public.projects set updated_at = now() where id = coalesce(new.project_id, old.project_id);
  return null;
end
$$;

drop trigger if exists project_images_touch_project on public.project_images;
create trigger project_images_touch_project after insert or update or delete on public.project_images
  for each row execute function public.touch_project_of_image();
