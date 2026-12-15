-- Lets the admin upload a resume PDF; contact_resume_url stays as a fallback for an external link.

alter table public.profile add column if not exists resume_path text;
