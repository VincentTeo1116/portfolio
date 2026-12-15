-- Repo renamed from "PersonalChatbot" to "portfolio": updates stored links, since GitHub's redirect may not last.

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
