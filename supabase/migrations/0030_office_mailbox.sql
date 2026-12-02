-- One sending mailbox per office (connected by the expert); the whole team sends from it.
-- Replaces the per-person mailboxes of update 0029. The access is kept encrypted and read only by the server.
create table if not exists public.office_mailbox (
  office_id uuid primary key references public.offices(id) on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  email text not null,
  token_enc text not null,
  connected_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.office_mailbox enable row level security;
revoke all on public.office_mailbox from anon, authenticated;
drop table if exists public.mail_accounts;
notify pgrst, 'reload schema';
