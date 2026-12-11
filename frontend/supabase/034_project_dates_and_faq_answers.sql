-- The month each project was built, and more chatbot Q&A, both from the owner's answers on 11 Dec 2026.
-- Run 033 first. Safe to run more than once: a date or answer already there (for example edited in /admin) is left as it is.
-- Published answers are public. After running it, press "Sync chatbot now" on /admin/chatbot.

update public.projects p set built_on = d.month
from (values
  ('cuti2u', date '2026-12-01'),
  ('skybrief-telegram-bot', date '2026-10-01'),
  ('rapid-kl-ridership-forecast', date '2026-09-01'),
  ('automated-onboarding', date '2026-09-01'),
  ('manaduit', date '2026-08-01'),
  ('portfolio-chatbot', date '2026-06-01'),
  ('care-ai', date '2026-06-01'),
  ('snoopy-treasury', date '2026-05-01'),
  ('foodloop', date '2026-04-01'),
  ('apmoodle-lms', date '2026-03-01'),
  ('abang-karipap', date '2026-01-01'),
  ('traffic-volume-forecasting', date '2025-12-01'),
  ('secinsight-ai', date '2025-11-01')
) as d (slug, month)
where p.slug = d.slug and p.built_on is null;

insert into public.faq (question, answer, sort_order) values
  ($$Is Vincent open to another internship?$$,
   $$Not at the moment. Vincent is currently an AI Intern at YYC Holdings, and is looking for part-time or freelance work while studying and a full-time graduate role after graduating.$$, 3),
  ($$What are Vincent's biggest strengths?$$,
   $$Learning fast, explaining things simply (helped by tutoring children in programming), leading a team, and shipping: taking a project all the way to a live app.$$, 4),
  ($$Which project is Vincent proudest of?$$,
   $$SecInsight AI, which placed 2nd Runner-Up at the Maybank Hackathon 2025. Vincent was its frontend developer, prompt engineer and presenter.$$, 5),
  ($$How does Vincent work in a team?$$,
   $$Takes the lead when needed, owns the backend work end to end, and raises problems early so the team stays informed.$$, 6),
  ($$Which languages does Vincent speak?$$,
   $$English, Malay and Chinese.$$, 7),
  ($$What does Vincent do outside coding? Any hobbies or interests?$$,
   $$Teaching children to code, joining hackathons, and looking at other people's projects to work out what their MVPs and unique selling points are.$$, 8)
on conflict (question) do nothing;
