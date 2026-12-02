-- Sending emails straight from the expert's own Gmail or Outlook: one connected mailbox per account.
-- The access is kept encrypted; only the server reads it. Each user sees only their own row.
create table if not exists public.mail_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  email text not null,
  token_enc text not null,
  updated_at timestamptz not null default now()
);
alter table public.mail_accounts enable row level security;
drop policy if exists "own mailbox" on public.mail_accounts;
create policy "own mailbox" on public.mail_accounts for select using (user_id = auth.uid());
revoke all on public.mail_accounts from anon;
