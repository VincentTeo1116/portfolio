-- Notes on the ManaDuit project that it used to be VinExpenses, so the old name still finds it. Safe to rerun.

update public.projects
set description = description || ' Formerly called VinExpenses; it was renamed ManaDuit when it was published at manaduit.com.'
where slug = 'manaduit' and description not ilike '%VinExpenses%';

update public.projects
set case_study = case_study || jsonb_build_object(
  'problem',
  'ManaDuit was built under the name VinExpenses and took its current name when it was published at manaduit.com. It is the same app.'
    || E'\n\n' || (case_study->>'problem')
)
where slug = 'manaduit' and case_study ? 'problem' and case_study->>'problem' not ilike '%VinExpenses%';
