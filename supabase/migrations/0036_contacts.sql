-- CaseOrder — «دليل التواصل»: the office's directory of the bodies it deals with (law offices, contractors,
-- consultants, government and private bodies, laboratories…), shared by the expertise and arbitration sides.
-- Everyone in the office can add and edit; the expert and the office manager can delete.
create table if not exists public.contacts (
  id           uuid primary key default gen_random_uuid(),
  office_id    uuid not null references public.offices(id) on delete cascade,
  name         text not null,
  category     text not null default 'أخرى',
  address      text,
  phone        text,
  email        text,
  person       text,          -- the person to talk to
  person_phone text,
  note         text,
  created_by   uuid references auth.users(id) default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists contacts_office_name_uniq on public.contacts (office_id, lower(trim(name)));
alter table public.contacts enable row level security;
drop policy if exists contacts_read on public.contacts;
drop policy if exists contacts_write on public.contacts;
drop policy if exists contacts_upd on public.contacts;
drop policy if exists contacts_del on public.contacts;
create policy contacts_read  on public.contacts for select using (is_member(office_id));
create policy contacts_write on public.contacts for insert with check (can_write(office_id));
create policy contacts_upd   on public.contacts for update using (can_write(office_id)) with check (can_write(office_id));
create policy contacts_del   on public.contacts for delete using (exists (select 1 from public.members m where m.office_id = contacts.office_id and m.user_id = auth.uid() and m.is_active and m.role in ('admin','manager')));
revoke all on public.contacts from anon;
