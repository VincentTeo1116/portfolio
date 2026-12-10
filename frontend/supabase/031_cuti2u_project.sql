-- Adds the cuti2u project (ILMUcode: Jom Bina hackathon, December 2026) with a full case study.
--
-- It is added as HIDDEN, so nothing appears on the site yet. Upload the cover image and screenshots in /admin, read the page through,
-- then switch its status to Published there.
--
-- Position: it becomes the 5th project, just before APMoodle; APMoodle and every project after it move down one place.
-- Marked Featured.
--
-- Safe to run twice: if a project with this address already exists, nothing is inserted and nothing is moved.
-- Facts are from the owner's notes and the public repository as of 10 Dec 2026. Test and data counts are the owner's figures.
--
-- After publishing in /admin, press "Sync chatbot now" on /admin/chatbot.

do $do$
declare
  target int;
begin
  if exists (select 1 from public.projects where slug = 'cuti2u') then
    return;
  end if;

  -- The place APMoodle holds now; if APMoodle is ever removed, cuti2u simply goes to the end.
  select coalesce(
    (select sort_order from public.projects where slug = 'apmoodle-lms'),
    (select max(sort_order) + 1 from public.projects),
    0
  ) into target;

  update public.projects set sort_order = sort_order + 1 where sort_order >= target;

  insert into public.projects (slug, title, description, tags, links, featured, sort_order, status, role, impact, seo_title, seo_description, case_study)
  values (
    'cuti2u',
    'cuti2u',
    $t$A Malaysia trip and food assistant you chat with, in English, Malay or Chinese. It plans your days and finds places to eat, and it never loosens your halal or allergy needs. Answers come as place cards with photos, prices, safety labels and transport, with a route map and a panel that shows how each answer was made. Built for the ILMUcode: Jom Bina hackathon by YTL AI Labs.$t$,
    array['Cloudflare Workers', 'Cloudflare D1', 'JavaScript', 'RAG', 'ILMU', 'Embeddings', 'Reranker', 'Voice', 'Vision', 'Multilingual'],
    '[{"label": "Live site", "url": "https://cuti2u.vincent16.workers.dev"}, {"label": "Code", "url": "https://github.com/VincentTeo1116/cuti2u"}]'::jsonb,
    true,
    target,
    'hidden',
    'Team lead and full-stack developer',
    'Halal and allergy rules are enforced in the database query, not left to the AI. 1,080 automated tests, with 280 attractions and 325 restaurants across every Malaysian state.',
    'cuti2u: a Malaysia Trip Planner That Keeps Halal and Allergy Rules',
    'A Malaysia trip and food assistant that plans your days and finds places to eat, with halal and allergy rules enforced in the database, not by the AI.',
    jsonb_build_object(
      'problem', $t$cuti2u is for visitors and locals planning a trip in Malaysia, especially people who need halal food or have a food allergy.

General AI chatbots can forget a restriction halfway through an answer, or invent a restaurant that does not exist. For halal and allergies that is a safety problem, not only a quality problem.

Trip planning in Malaysia also depends on local facts that general tools miss. Public holidays differ by state, the weather changes plans, and many visitors travel without a car.$t$,
      'contribution', $t$cuti2u was built by a team of four for ILMUcode: Jom Bina, a hackathon by YTL AI Labs, during its build week of 1 to 8 December 2026. I was the team lead and full-stack developer.

I built the Cloudflare Worker backend and every API route, the four-step answer pipeline and the fallback for each step, the database design and the places dataset, and the halal and allergen filters. I also built Google sign-in with synced chats and trips, share links, the trip planner with weather-aware days, long weekends and car-free trips using real bus stops, the allergy card for the waiter, the photo tour guide, the abuse protection, the automated tests, the deployment and the documentation.

My teammates handled the interface design (splash screen, onboarding and layout), UI polish across the settings, trip timeline, route map and allergy card, and the speech-to-text for the voice helper.

The idea and the backend are my own work. I used an AI assistant for fallbacks, bug fixing and UI polish.$t$,
      'approach', $t$A user asks a question in English, Malay or Chinese by typing, speaking or sending a photo. They can set a profile with halal, vegetarian, allergies, budget and home state, or fill in the trip planner with states, arrival points, dates and budget.

Each question goes through the same steps.

1. Guard. A human check for guests, rate limits and input checks.

2. Understand. The AI turns the question into a structured request: place, diet, budget, days. If the AI fails, rules do this instead.

3. Search. The database applies the hard rules first (halal, allergens, region). It then scores the places that are left by meaning, using embeddings, or by keywords if the embedding service is down.

4. Rerank. A reranker model puts the best matches first.

5. Enrich. The weather forecast for the travel dates, public holidays and the nearest public transport are added.

6. Answer. The AI writes the answer and it streams to the screen. If the AI fails, a template answers.

What comes back is a day-by-day plan or a list of places as cards with photos, price, safety labels and transport, a route map, and a "how this answer was made" panel showing each step, its timing and the exact prompts. The user can save places into trips, share a read-only link, or open an allergy card to show a waiter.

It runs on Cloudflare Workers with a Cloudflare D1 database, and the front end is plain HTML, CSS and JavaScript with Leaflet for the map. All six AI models are from ILMU: one for understanding and writing, one each for embeddings, reranking, speech-to-text, text-to-speech and vision.$t$,
      'decisions', $t$Safety rules live in the database, not in the AI. At first the model was trusted to respect halal and allergy needs, which it cannot guarantee. I moved those rules into the database query, so the model only ranks and words results that have already passed the filter.

Never an empty answer. Strict filters sometimes left nothing to show. A "never empty" ladder widens the area or the budget step by step and tells the user what was widened. It never loosens a halal or allergy filter.

Every AI step has a fallback. Rules stand in for understanding, keywords for embeddings, and a template for the written answer, so one service being down does not stop the app.

A late surprise was the route map. Two days before the deadline the map tile provider started asking for an API key, and the replacement then blocked the tiles with a 403 error, because the site sends no referrer for privacy. Both were fixed and deployed the same day.$t$,
      'validation', $t$1,080 automated tests pass: 260 unit tests, 568 API checks and 252 browser tests, including accessibility checks on every dialog. A written technical assessment covers tests, performance, security and privacy, and all its findings were fixed.

At the 3 December count the data held 280 attractions and 325 restaurants across all Malaysian states and federal territories. The app works in English, Malay and Chinese.

Friends and family tried it before the submission, which turned up bugs that were fixed before the deadline. No user numbers or satisfaction scores were recorded. It was submitted on 8 December 2026 and the results have not been announced yet.$t$,
      'limitations', $t$Most halal and allergen data is unverified, and the app labels it that way. Only a few restaurants in the data are JAKIM-certified.

Restaurant coverage is thin in Kelantan, Labuan, Perlis and Terengganu. The Malay and Chinese sentences on the allergy card have not been checked by a native speaker. Long weekends cover 2027 only. It has not been tested on Firefox, Safari or with a screen reader.

Next: verify halal status against official sources, fill the gaps in the four thin states, get a native-speaker review of the allergy card, add more years of public holidays, and make saved trips available offline.$t$
    )
  );
end
$do$;
