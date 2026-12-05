-- CaseOrder — a party who acts for other parties of the same side («ينوب عنه»): e.g. the first and second
-- appellees have authorised the third. The letters and emails then address them together.
alter table public.parties add column if not exists rep_by uuid references public.parties(id) on delete set null;
