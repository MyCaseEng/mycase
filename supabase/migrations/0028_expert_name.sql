-- The expert's name signs every document. Offices created before it was asked for take their manager's name.
update public.offices o
set expert_name = m.display_name
from (
  select distinct on (office_id) office_id, display_name
  from public.members
  where role = 'admin' and coalesce(trim(display_name), '') <> ''
  order by office_id, created_at
) m
where m.office_id = o.id and coalesce(trim(o.expert_name), '') = '';
