-- «مدير المكتب»: a staff member the expert trusts to run the office's case work for him.
-- He works on cases like any staff member and also assigns each case's administration and communication team.
-- Adding or stopping staff, the office mailbox, settings, deleting cases and the subscription stay with the expert (admin).
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (role in ('admin','manager','member','viewer'));
alter table public.invitations drop constraint if exists invitations_role_check;
alter table public.invitations add constraint invitations_role_check check (role in ('admin','manager','member','viewer'));

create or replace function public.can_write(p_office uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members m join offices o on o.id = m.office_id
                 where m.office_id = p_office and m.user_id = auth.uid() and m.is_active and o.is_active
                   and m.role in ('admin','manager','member'))
     and not public.sub_locked(p_office);
$$;

-- the expert is never a member of a case's administration and communication team: remove him where older cases had him
delete from public.case_team ct
 using public.members m
 where m.office_id = ct.office_id and m.user_id = ct.user_id and m.role = 'admin';
