-- CaseOrder — «المراسلات الإجرائية»: the expert's letters to the parties, of every kind, in one register.
-- The questions letters become one kind among others; the letters already made stay as they are (kind 'questions').
alter table public.question_letters add column if not exists kind        text    not null default 'questions';
alter table public.question_letters add column if not exists title       text;            -- the kind written by hand («أخرى»), or the appointment
alter table public.question_letters add column if not exists needs_reply boolean not null default true;
alter table public.question_letters add column if not exists body        text;            -- the letter's own text (kinds without a list of items)
alter table public.question_letters add column if not exists event_id    uuid references public.events(id) on delete set null;
alter table public.question_letters add column if not exists sent_files  text[]  not null default '{}'; -- names of the files sent with it
alter table public.question_letters drop constraint if exists question_letters_kind_check;
alter table public.question_letters add constraint question_letters_kind_check
  check (kind in ('questions','start','docs_request','clarify','minutes','event','other'));
