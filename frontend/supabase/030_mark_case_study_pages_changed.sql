-- Bumps "last changed" on the five pages 029 rewrote; SQL editor changes don't update it, and the sitemap uses it.

update public.projects
set updated_at = now()
where slug in ('care-ai', 'foodloop', 'abang-karipap', 'automated-onboarding', 'snoopy-treasury');
