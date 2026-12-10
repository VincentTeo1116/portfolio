-- Migration 029 rewrote five project pages but left their "last changed" time at October, because a change made in the SQL editor
-- does not update it (only saving in /admin does). The sitemap shows that time to search engines, so they had no sign that the pages
-- are worth visiting again. This sets it to now for those five pages.
--
-- Run it once. Running it again only moves the time forward, which is harmless.
--
-- After running this, press "Refresh site" on the /admin home page.

update public.projects
set updated_at = now()
where slug in ('care-ai', 'foodloop', 'abang-karipap', 'automated-onboarding', 'snoopy-treasury');
