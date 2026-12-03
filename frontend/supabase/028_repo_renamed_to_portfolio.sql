-- The GitHub repository was renamed from "PersonalChatbot" to "portfolio" (https://github.com/VincentTeo1116/portfolio).
-- This points the "Code" links of the two forecasting projects at the new address. GitHub still redirects the old one,
-- but only until another repository takes the old name, so the stored links are updated rather than left to the redirect.
-- Run once in the Supabase SQL Editor. Safe to rerun: it only changes rows that still hold the old address.
-- AFTER RUNNING: press "Refresh site" on the /admin dashboard, then Sync in /admin > Chatbot.

begin;

update public.projects
set links = replace(links::text, 'github.com/VincentTeo1116/PersonalChatbot', 'github.com/VincentTeo1116/portfolio')::jsonb,
    updated_at = now()
where links::text like '%github.com/VincentTeo1116/PersonalChatbot%';

-- Free text that mentions the old address, if any was typed in by hand.
update public.projects
set description = replace(description, 'github.com/VincentTeo1116/PersonalChatbot', 'github.com/VincentTeo1116/portfolio'),
    case_study = replace(case_study::text, 'github.com/VincentTeo1116/PersonalChatbot', 'github.com/VincentTeo1116/portfolio')::jsonb,
    updated_at = now()
where description like '%github.com/VincentTeo1116/PersonalChatbot%'
   or case_study::text like '%github.com/VincentTeo1116/PersonalChatbot%';

commit;
