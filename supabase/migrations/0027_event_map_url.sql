-- The geographic location link of a meeting or inspection, separate from the place's name.
alter table public.events add column if not exists map_url text;

-- Old events whose place was only a link: move the link to the new column.
update public.events set map_url = trim(place), place = null
where map_url is null and place ~* '^\s*https?://';
