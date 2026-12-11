create table public.profile (
  id smallint primary key default 1,
  name text not null,
  tagline text not null,
  location text not null,
  hero_summary text not null,
  about text not null,
  avatar_path text,
  skills jsonb not null default '[]'::jsonb,
  stat_cgpa numeric,
  stat_hackathons int,
  contact_email text not null,
  contact_github text not null default '',
  contact_linkedin text not null default '',
  contact_resume_url text not null default '',
  updated_at timestamptz not null default now(),
  constraint profile_singleton check (id = 1)
);

create table public.education (
  id uuid primary key default gen_random_uuid(),
  degree text not null,
  institution text not null,
  period text not null,
  detail text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.education_images (
  id uuid primary key default gen_random_uuid(),
  education_id uuid not null references public.education(id) on delete cascade,
  storage_path text not null,
  caption text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.education_images (education_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null,
  tags text[] not null default '{}',
  links jsonb not null default '[]'::jsonb,
  demo_video_url text,
  featured boolean not null default false,
  award text,
  sort_order int not null default 0,
  status text not null default 'published' check (status in ('published', 'hidden')), -- hidden projects keep their sort_order (see 024_project_status.sql)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  storage_path text not null,
  is_cover boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.project_images (project_id);
create unique index project_images_one_cover_idx on public.project_images (project_id) where is_cover;

create table public.research (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  venue text not null,
  authors text[] not null default '{}',
  supervisor text not null default '',
  doi text not null default '',
  doi_url text not null default '',
  description text not null,
  image_path text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.hackathon_photos (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null,
  caption text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.work_experience (
  id uuid primary key default gen_random_uuid(),
  role text not null,
  company text not null,
  period text not null,
  detail text not null,
  logo_path text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.work_experience_images (
  id uuid primary key default gen_random_uuid(),
  work_experience_id uuid not null references public.work_experience(id) on delete cascade,
  storage_path text not null,
  caption text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.work_experience_images (work_experience_id);

-- Row Level Security: public read, admin-only (authenticated) write
alter table public.profile enable row level security;
alter table public.education enable row level security;
alter table public.education_images enable row level security;
alter table public.projects enable row level security;
alter table public.project_images enable row level security;
alter table public.research enable row level security;
alter table public.hackathon_photos enable row level security;
alter table public.work_experience enable row level security;
alter table public.work_experience_images enable row level security;

create policy "public read" on public.profile for select using (true);
create policy "public read" on public.education for select using (true);
create policy "public read" on public.education_images for select using (true);
create policy "public read published" on public.projects for select using (status = 'published');
create policy "public read published" on public.project_images for select using (
  exists (select 1 from public.projects p where p.id = project_id and p.status = 'published')
);
create policy "public read" on public.research for select using (true);
create policy "public read" on public.hackathon_photos for select using (true);
create policy "public read" on public.work_experience for select using (true);
create policy "public read" on public.work_experience_images for select using (true);

create policy "admin write" on public.profile for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "admin write" on public.education for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "admin write" on public.education_images for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "admin write" on public.projects for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "admin write" on public.project_images for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "admin write" on public.research for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "admin write" on public.hackathon_photos for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "admin write" on public.work_experience for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "admin write" on public.work_experience_images for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Storage: public read, authenticated (admin) write on the portfolio-content bucket
create policy "public read portfolio-content" on storage.objects for select
  using (bucket_id = 'portfolio-content');
create policy "authenticated insert portfolio-content" on storage.objects for insert
  with check (bucket_id = 'portfolio-content' and auth.role() = 'authenticated');
create policy "authenticated update portfolio-content" on storage.objects for update
  using (bucket_id = 'portfolio-content' and auth.role() = 'authenticated');
create policy "authenticated delete portfolio-content" on storage.objects for delete
  using (bucket_id = 'portfolio-content' and auth.role() = 'authenticated');

-- "Last changed" is kept current by triggers; see 032_keep_updated_at_current.sql.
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

-- Chatbot Q&A and the month each project was built; see 033_chatbot_faq_and_built_on.sql.
alter table public.projects add column if not exists built_on date;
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

