-- CaseOrder — notifications between the expert / arbitrator and the team: e.g. a staff member assigned to a case
-- (or as the tribunal's secretary) is told so, and the case team hears of a new note on the case.
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  office_id  uuid not null references public.offices(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,   -- who receives it
  actor_id   uuid references auth.users(id) on delete set null default auth.uid(),
  case_id    uuid references public.cases(id) on delete cascade,
  text       text not null,
  link       text,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists notif_read on public.notifications;
drop policy if exists notif_write on public.notifications;
drop policy if exists notif_upd on public.notifications;
drop policy if exists notif_del on public.notifications;
-- each one sees and marks only his own; anyone in the office may notify a member of the same office
create policy notif_read  on public.notifications for select using (user_id = auth.uid());
create policy notif_upd   on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_del   on public.notifications for delete using (user_id = auth.uid());
create policy notif_write on public.notifications for insert with check (
  is_member(office_id) and exists (select 1 from public.members m where m.office_id = notifications.office_id and m.user_id = notifications.user_id)
);
revoke all on public.notifications from anon;
