-- CaseOrder — the office's location on the map (Google Maps link), shown with its address.
-- Used in the emails of every meeting, hearing or inspection held at the office.
alter table public.offices add column if not exists map_url text;
