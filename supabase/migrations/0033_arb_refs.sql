-- CaseOrder — separate reference numbers for arbitration.
-- Each side (expertise / arbitration) has its own pattern and its own running sequence (from 001 every year).
-- The arbitration pattern takes the arbitrator's registration number (offices.arb_reg) for {قيد}.
-- Numbers already issued keep their text.

-- 1) the arbitration pattern
alter table public.offices add column if not exists arb_ref_pattern text not null default '{نوع}/{تسلسل}/{سنة}';

-- 2) which side each number belongs to
alter table public.ref_numbers add column if not exists side text not null default 'expertise';
alter table public.ref_numbers drop constraint if exists ref_numbers_side_check;
alter table public.ref_numbers add constraint ref_numbers_side_check check (side in ('expertise','arbitration'));
update public.ref_numbers r set side = 'arbitration'
  from public.cases c where c.id = r.case_id and c.kind = 'arbitration';
update public.ref_numbers set side = 'arbitration'
 where case_id is null and category in (
   'إقرار قبول المهمة والإفصاح','إخطار الأطراف','دعوة لاجتماع تمهيدي','محضر اجتماع تمهيدي','أمر إجرائي','وثيقة المهمة',
   'إخطار بموعد جلسة','محضر جلسة تحكيم','طلب مقدم الأتعاب','قرار تعيين خبير','قرار إقفال باب المرافعة','حكم تحكيم',
   'إخطار بالحكم','قرار تصحيح أو تفسير');
alter table public.ref_numbers drop constraint if exists ref_numbers_office_id_year_seq_key;
alter table public.ref_numbers drop constraint if exists ref_numbers_office_side_year_seq_key;
alter table public.ref_numbers add constraint ref_numbers_office_side_year_seq_key unique (office_id, side, year, seq);

-- 3) one counter per office, year and side
alter table public.ref_counters add column if not exists side text not null default 'expertise';
alter table public.ref_counters drop constraint if exists ref_counters_pkey;
alter table public.ref_counters add primary key (office_id, year, side);
-- the arbitration counter continues after the arbitration numbers already issued this year (no clash)
insert into public.ref_counters(office_id, year, side, last_seq)
  select office_id, year, 'arbitration', max(seq) from public.ref_numbers where side = 'arbitration' group by office_id, year
  on conflict (office_id, year, side) do update set last_seq = greatest(ref_counters.last_seq, excluded.last_seq);

-- 4) issue a number on its side: the file's kind, else the side the user is working in, else expertise
drop function if exists public.issue_ref_number(uuid, text, uuid, uuid, text);
create or replace function public.issue_ref_number(p_office uuid, p_category text, p_case uuid default null,
                                                   p_event uuid default null, p_title text default null, p_side text default null)
returns public.ref_numbers language plpgsql security definer set search_path = public as $$
declare
  y int := extract(year from now())::int;
  n int;
  o offices;
  cno text;
  s text := coalesce(nullif(p_side, ''), 'expertise');
  pat text;
  reg text;
  r ref_numbers;
begin
  if not can_write(p_office) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_case is not null and not exists (select 1 from cases where id = p_case and office_id = p_office) then
    raise exception 'case not in office' using errcode = '42501';
  end if;
  select * into o from offices where id = p_office;
  if p_case is not null then select case_no, kind into cno, s from cases where id = p_case; end if;
  if s not in ('expertise','arbitration') then s := 'expertise'; end if;
  if s = 'arbitration' then pat := o.arb_ref_pattern; reg := o.arb_reg; else pat := o.ref_pattern; reg := o.expert_reg; end if;
  if pat like '%{قيد}%' and coalesce(trim(reg), '') = '' then
    raise exception '%', case when s = 'arbitration' then 'NO_ARB_REG' else 'NO_REG' end using errcode = 'P0001';
  end if;
  insert into ref_counters(office_id, year, side, last_seq) values (p_office, y, s, 1)
    on conflict (office_id, year, side) do update set last_seq = ref_counters.last_seq + 1
    returning last_seq into n;
  insert into ref_numbers(office_id, year, seq, category, case_id, event_id, title, issued_by, ref_text, side)
    values (p_office, y, n, p_category, p_case, p_event, p_title, auth.uid(),
            format_ref(pat, reg, p_category, n, y, cno), s)
    returning * into r;
  return r;
end $$;
revoke all on function public.issue_ref_number(uuid, text, uuid, uuid, text, text) from anon;
grant execute on function public.issue_ref_number(uuid, text, uuid, uuid, text, text) to authenticated;
