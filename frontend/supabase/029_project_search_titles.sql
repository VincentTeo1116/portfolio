-- Gives five short project pages a search title that says what the project does. Until now their title in search results was only
-- the project name (for example "Care AI"), which tells a search engine nothing about the page. The search title is also the
-- large heading on the project's own page; the short name stays on the homepage card and in the projects list.
--
-- Also removes a sentence that appeared twice on two pages: the highlighted box already says where the project was built, and the
-- description opened with the same words.
--
-- Further down it adds a case study to each of the five pages (they had only a two-sentence description, too little for a search
-- engine to index), and corrects Snoopy Treasury's highlighted line and tags.
--
-- Safe to run twice: a title is only set where none has been entered yet, so a title you typed in /admin is never overwritten, and
-- the repeated sentence is only removed if the description still starts with it.
--
-- After running this, press "Refresh site" on the /admin home page and "Sync chatbot now" on /admin/chatbot.

update public.projects as p
set seo_title = t.title
from (values
  ('care-ai',              'Care AI: Medical Reports Explained in Plain Language'),
  ('foodloop',             'FoodLoop: AI Matching of Food Donations to NGOs'),
  ('abang-karipap',        'ABANG KARIPAP: AI Fake News Detector for Text and Images'),
  ('automated-onboarding', 'ModelXGit: Repo Onboarding Pipeline with IBM Bob 2.0'),
  ('snoopy-treasury',      'Snoopy Treasury: Cross-Border Payment Reconciliation for SMEs')
) as t(slug, title)
where p.slug = t.slug and coalesce(btrim(p.seo_title), '') = '';

update public.projects
set description = regexp_replace(description, '^Built at the AWS CendekiAwan Hackathon\.\s*', '')
where slug = 'care-ai' and description like 'Built at the AWS CendekiAwan Hackathon.%';

update public.projects
set description = regexp_replace(description, '^Built at UM Hackathon\.\s*', '')
where slug = 'foodloop' and description like 'Built at UM Hackathon.%';

-- Case studies for the short project pages, written from the owner's own notes. A section is only added where the project has none
-- yet (text already entered in /admin wins), so this is also safe to run twice.

update public.projects
set case_study = jsonb_build_object(
  'problem',
  'A medical report is written for doctors. It is full of terms, short forms and numbers with ranges beside them, and most patients cannot tell which lines matter. Appointments are short, so the results are often not explained in detail. People then search each term online and end up more worried or misled. The same thing happens when someone is trying to understand a parent''s or relative''s report.',
  'contribution',
  'We were a team of six at the AWS CendekiAwan Hackathon. I took part in brainstorming the idea and researched the pain points above. I built the app on AWS PartyRock, wrote the prompts together with my teammates, tested it with medical reports and fixed what it got wrong, and presented the project to the judges.',
  'approach',
  'A user uploads a report as a PDF or a photo, or pastes the text. Care AI reads it and explains what was tested and what each result means in plain language, points out values outside the normal range, and gives general health suggestions. The user can then ask follow-up questions about the report in a chat box.',
  'decisions',
  'Three problems shaped the prompts. The model sometimes explained a value wrongly or made something up, so the prompts were tightened to keep it to what is written on the report. It must explain and not diagnose, so it describes what a result means without telling the user which illness they have. And reports from different labs are laid out differently, so the prompts could not depend on one layout.',
  'limitations',
  'Care AI shows a clear warning that it is not medical advice and that results should be discussed with a doctor. It was built as a hackathon prototype and has not been measured for accuracy.'
) || coalesce(case_study, '{}'::jsonb)
where slug = 'care-ai';

update public.projects
set case_study = jsonb_build_object(
  'problem',
  'Restaurants, shops and events throw away surplus food that is still safe to eat. A donor who wants to give it away has no easy way to find an NGO that wants that type of food. Arranging it through calls and messages is slow, and cooked food spoils before anyone collects it. On the other side, NGOs are offered food they cannot use, or food that is too far away to pick up.',
  'contribution',
  'FoodLoop was built at UM Hackathon. I worked on the backend. I designed the tools the AI can call, connected them to the orchestration that decides which step comes next, and built the matching that ranks NGOs by food type and distance.',
  'approach',
  'A donor either types a free message or fills in a form. The AI, running on Z.AI GLM, pulls out the food type, quantity, location and pickup deadline. If a detail is missing it asks for it. It then calls a tool that scores NGOs by how well the food type fits and how far away they are, using the straight-line distance between coordinates. Once an NGO is chosen, the donation is recorded and its status is tracked until pickup is confirmed. Each conversation''s state is kept in PostgreSQL, and the app is packaged with Docker.',
  'decisions',
  'Two things took the most work. Donor messages are messy, so the AI''s only job in the first step is to turn free text into clean details, asking a follow-up question when something is missing. And the model had to follow the steps in order and call the right tool at the right time, not answer freely. The matching itself is ordinary code that the AI calls as a tool, so the ranking is the same every time for the same donation.',
  'limitations',
  'FoodLoop is a hackathon prototype built under time pressure. The NGO list is sample data made for the demo, not real organisations. Distance is straight-line, not travel distance, so it ignores roads and traffic. It has not been tried with real donors or NGOs.'
) || coalesce(case_study, '{}'::jsonb)
where slug = 'foodloop';

update public.projects
set case_study = jsonb_build_object(
  'problem',
  'Fake news in Malaysia spreads mostly through chat groups, where a forwarded message is believed without checking. Much of it arrives as a screenshot, which cannot be pasted into a search. The people most at risk are the elderly and children, who often cannot tell what is real from what is fake. And a fact-checker that only says "true" or "false" does not help much, because without a reason people do not trust it.',
  'contribution',
  'ABANG KARIPAP was built at KitaHack. I was the backend developer. I built the FastAPI endpoints the React app calls, wrote the Gemini prompts that produce the verdict, the confidence score and the explanation, connected the Google Vision API to read text out of images, and set up the optional Firebase sign-in and history.',
  'approach',
  'A user pastes a message or uploads an image. For an image, the Google Vision API reads the text in it first. The app then searches the web for the claim and gives the results to Google Gemini, which compares the claim against them. Gemini returns a verdict, a confidence score and a short explanation in plain English. Signing in is optional; signed-in users can go back to their past checks, which are saved in Firebase.',
  'decisions',
  'Three things took the most work. Reading text from images, because screenshots are often blurry or use unusual fonts. Making the confidence score mean something, so it reflects how sure the check is and is not just always high. And keeping the explanation short and simple enough for the people the app is meant for, the elderly and children.',
  'limitations',
  'Accuracy has never been measured against a labelled set of real and fake news, so the confidence score should be read as a guide, not a guarantee. The app reads the text inside an image but does not check whether the image itself was edited.'
) || coalesce(case_study, '{}'::jsonb)
where slug = 'abang-karipap';

update public.projects
set case_study = jsonb_build_object(
  'problem',
  'A new developer can lose days on a repository they have never seen: getting it to run, working out how it is organised, and finding which parts matter. The documentation that should help is often missing or out of date. And nobody checks whether old keys or passwords are still sitting in the repository''s history when a new person is given access.',
  'contribution',
  'ModelXGit was built by Model X, a team of six, for the IBM Bob 2.0 Hackathon. I was the project leader and product strategist. I chose the idea and its scope, including which skills the product would have, led the team through the build, and prepared the demo and the submission.',
  'approach',
  'A developer pastes a GitHub or GitLab link and confirms. The backend, written in Python with FastAPI, clones the repository and runs eight IBM Bob skills on it. Five run automatically, in parallel where they can: a setup plan, tech-stack detection, an architecture diagram, an audit of the whole git history for leaked secrets, and a scan of the current files for secrets. Two more run on request: questions and answers about the code with file and line references, and a generated README. Every result is saved in an onboarding folder and shown on a dashboard, and the repository can then be opened in Bob IDE with the same skills installed.',
  'decisions',
  'The AI is kept on a short lead. During the pipeline it cannot run commands, and it may only write to the onboarding folder and the README; after every run the backend undoes any other change. Secret files are hidden from it, the secret scanners run locally so only masked results reach the AI, and everything it writes is scanned again before it is shown. Getting consistent output was one of the hardest parts, so every file the AI writes is checked against a fixed format and flagged if something is wrong. The other was the short hackathon and a limited allowance for running Bob, which is why each skill has limits on turns, cost and time.',
  'validation',
  'In a real IBM Bob run of the full pipeline on ModelXGit''s own repository, the automatic part (the clone and five skills) took 4 minutes 38 seconds. All eight skills completed, producing 15 files that all passed the format check, using 8 Bob runs and 122 tool calls. Nothing outside the onboarding folder, the README and the hand-off files was changed. The "times faster than manual" figure is only shown when a team enters its own measured manual time, so no such claim is made here.',
  'limitations',
  'These results are from one run on one repository, not a benchmark across many. It was built in a hackathon, and how much onboarding time it saves a real team has not been measured.'
) || coalesce(case_study, '{}'::jsonb)
where slug = 'automated-onboarding';

update public.projects
set case_study = jsonb_build_object(
  'problem',
  'A Malaysian SME invoices a customer overseas, and less money arrives than was invoiced. The bank''s exchange-rate markup and transfer fee took a cut that nobody predicted. Afterwards someone has to match each line of the bank statement to the open invoices by hand, and it gets worse when a customer pays only part of an invoice or pays too much. Tools that solve this are priced for large companies, not small ones.',
  'contribution',
  'Snoopy Treasury was built for the AIC Hackathon run by AI Club @ APU. I worked on the backend and the prompts. I built the agent workflow that takes a document from upload to result, the matching that pairs a bank payment with the right invoice, and the document reading with its prompts.',
  'approach',
  'There are three functions. Before invoicing, the user enters or uploads an invoice and picks the receiving bank; the app fetches the live exchange rate, adds that bank''s transfer fee and a predicted exchange-rate markup, and shows how much ringgit will arrive. Second, invoices are saved to a cloud database. Third, the user uploads a bank statement; the app reads it with Google Vision, finds the invoice it belongs to, and marks it as paid in full, partly paid or overpaid. An agent built with LangGraph runs these steps: it checks what was read from the document, asks the user for anything missing, works out which function is wanted, then processes, saves and offers a PDF or CSV report.',
  'decisions',
  'Matching is done with a points score, not by asking the AI to guess. A matching company name is worth the most, then an amount within 1%, 5% or 10% of the invoice, then how close the dates are, then the currency. The total is shown as high, medium or low confidence, so a weak match is visible. Partial and over-payments update the invoice''s remaining balance instead of being rejected. The app also keeps working when a service is down: it uses saved exchange rates if the live rate cannot be fetched, a built-in table if the markup model is missing, and a local file if the database is not connected.',
  'limitations',
  'It covers five Malaysian banks, and the fees and markups in it are estimates that can go out of date. How much reconciliation time it saves has not been measured. It was built as a hackathon prototype and has not been tried with a real company''s invoices and statements.'
) || coalesce(case_study, '{}'::jsonb)
where slug = 'snoopy-treasury';

-- Snoopy Treasury: the highlighted line claimed "up to 80%" of reconciliation time saved, which was an estimate and never measured,
-- so it now says what the app does. The tags are corrected too: the app runs on Streamlit, not Flask, and its agent is built with
-- LangGraph. Each change is skipped if it has already been made or if the text was edited in /admin since.
update public.projects
set impact = 'Predicts hidden bank fees before invoicing and matches bank statement payments to invoices for Malaysian SMEs.'
where slug = 'snoopy-treasury' and impact like '%80%';

update public.projects
set tags = array_replace(tags, 'Flask', 'Streamlit')
where slug = 'snoopy-treasury' and 'Flask' = any(tags) and not ('Streamlit' = any(tags));

update public.projects
set tags = tags || array['LangGraph']
where slug = 'snoopy-treasury' and not ('LangGraph' = any(tags));
