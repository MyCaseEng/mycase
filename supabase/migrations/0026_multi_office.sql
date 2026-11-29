-- 0026: one account in several offices (office switcher).
-- start_trial now takes the office the user is working in; without it, the first office where they are admin (as before).
drop function if exists public.start_trial();
create or replace function public.start_trial(p_office uuid default null)
returns date language plpgsql security definer set search_path = public as $$
declare v_office uuid; v_end date;
begin
  if p_office is not null then
    if not is_office_admin(p_office) then raise exception 'لمدير المكتب فقط' using errcode = '42501'; end if;
    v_office := p_office;
  else
    select m.office_id into v_office from members m
     where m.user_id = auth.uid() and m.is_active and m.role = 'admin' order by m.created_at limit 1;
  end if;
  if v_office is null then raise exception 'لمدير المكتب فقط' using errcode = '42501'; end if;
  update subscriptions set trial_started = current_date, trial_ends = greatest(trial_ends, current_date + 29), updated_at = now()
   where office_id = v_office and trial_started is null;
  select trial_ends into v_end from subscriptions where office_id = v_office;
  return v_end;
end $$;
revoke all on function public.start_trial(uuid) from public, anon;
grant execute on function public.start_trial(uuid) to authenticated;
