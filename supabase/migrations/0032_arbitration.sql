-- Arbitration module.
-- An office practises expertise, arbitration, or both (chosen at sign-up: the «خبير» and «محكّم» doors).
-- An arbitration is a case (cases.kind = 'arbitration') so it shares parties, appointments, reference numbers,
-- the activity log, notes, the case team and direct e-mail with expertise cases. Its own data lives in
-- arb_cases (one row per arbitration) and arb_items (its registers: tribunal, timetable, submissions, orders,
-- notices, advances, secretary tasks, suspensions, challenges, post-award requests, tribunal experts).
-- Framework: Qatar Law No. 2 of 2017 on Arbitration in Civil and Commercial Matters (articles cited in the app).

-- 1) the office's activities and the arbitrator's details
alter table public.offices add column if not exists activities text[] not null default '{expertise}';
alter table public.offices drop constraint if exists offices_activities_check;
alter table public.offices add constraint offices_activities_check
  check (activities <@ array['expertise','arbitration']::text[] and cardinality(activities) between 1 and 2);
alter table public.offices add column if not exists arb_profession text;   -- محامٍ، مهندس، محاسب…
alter table public.offices add column if not exists arb_reg text;          -- registry of arbitrators at the Ministry (Art. 37), optional
alter table public.offices add column if not exists arb_centers text;      -- arbitration centres he is listed with, optional

-- 2) a case is an expertise mandate or an arbitration
alter table public.cases add column if not exists kind text not null default 'expertise';
alter table public.cases drop constraint if exists cases_kind_check;
alter table public.cases add constraint cases_kind_check check (kind in ('expertise','arbitration'));
create index if not exists cases_office_kind_idx on public.cases(office_id, kind);

-- parties' addresses: notices go to the address (Art. 4) and the award states them (Art. 31(3))
alter table public.parties add column if not exists address text;

-- arbitration appointments: preliminary meeting, hearing, deliberation (inspections keep «معاينة»)
alter table public.events drop constraint if exists events_type_check;
alter table public.events add constraint events_type_check
  check (type in ('جلسة','اجتماع','معاينة','اجتماع تمهيدي','جلسة استماع','مداولة'));

-- 3) one row per arbitration
create table if not exists public.arb_cases (
  case_id            uuid primary key references public.cases(id) on delete cascade,
  office_id          uuid not null references public.offices(id) on delete cascade,
  arb_type           text not null default 'adhoc' check (arb_type in ('adhoc','institutional')),
  institution        text,
  inst_case_no       text,
  rules              text,
  tribunal_size      int  not null default 1 check (tribunal_size in (1,3,5)),
  my_role            text not null default 'sole' check (my_role in ('sole','chair','co','secretary')),
  seat               text,
  language           text default 'العربية',
  law                text,
  amiable            boolean not null default false,
  agreement_text     text,
  agreement_ref      text,
  agreement_date     date,
  subject            text,
  claim_amount       numeric,
  currency           text,
  request_date       date,
  conflict_checked_at date,
  conflict_note      text,
  accepted_at        date,
  disclosure_at      date,
  disclosure_note    text,
  constituted_at     date,
  secretary_name     text,
  secretary_consent_at date,
  tor_signed_at      date,
  award_term_days    int,
  award_deadline     date,
  extension_days     int not null default 0 check (extension_days between 0 and 365),
  closed_at          date,
  award_date         date,
  award_kind         text check (award_kind in ('final','partial','consent','termination') or award_kind is null),
  award_signed_at    date,
  award_delivered_at date,
  ministry_sent_at   date,
  archived_at        date,
  checklist          jsonb not null default '{}'::jsonb,
  outcome            text,
  updated_at         timestamptz not null default now()
);
create index if not exists arb_cases_office_idx on public.arb_cases(office_id);

-- 4) the registers of an arbitration, one table, typed by kind
create table if not exists public.arb_items (
  id         uuid primary key default gen_random_uuid(),
  case_id    uuid not null references public.cases(id) on delete cascade,
  office_id  uuid not null references public.offices(id) on delete cascade,
  kind       text not null check (kind in ('member','step','submission','order','notice','advance','task','suspension','challenge','post','expert')),
  title      text,
  party      text,
  d1         date,
  d2         date,
  done_at    date,
  data       jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists arb_items_case_idx on public.arb_items(case_id, kind);
create index if not exists arb_items_office_idx on public.arb_items(office_id);

alter table public.arb_cases enable row level security;
alter table public.arb_items enable row level security;
drop policy if exists arb_cases_read on public.arb_cases;
drop policy if exists arb_cases_write on public.arb_cases;
drop policy if exists arb_cases_upd on public.arb_cases;
drop policy if exists arb_cases_del on public.arb_cases;
create policy arb_cases_read  on public.arb_cases for select using (is_member(office_id));
create policy arb_cases_write on public.arb_cases for insert with check (can_write(office_id) and exists (select 1 from public.cases c where c.id = case_id and c.office_id = arb_cases.office_id));
create policy arb_cases_upd   on public.arb_cases for update using (can_write(office_id)) with check (can_write(office_id));
create policy arb_cases_del   on public.arb_cases for delete using (is_office_admin(office_id));
drop policy if exists arb_items_read on public.arb_items;
drop policy if exists arb_items_write on public.arb_items;
drop policy if exists arb_items_upd on public.arb_items;
drop policy if exists arb_items_del on public.arb_items;
create policy arb_items_read  on public.arb_items for select using (is_member(office_id));
create policy arb_items_write on public.arb_items for insert with check (can_write(office_id) and exists (select 1 from public.cases c where c.id = case_id and c.office_id = arb_items.office_id));
create policy arb_items_upd   on public.arb_items for update using (can_write(office_id)) with check (can_write(office_id));
create policy arb_items_del   on public.arb_items for delete using (can_write(office_id));
revoke all on public.arb_cases, public.arb_items from anon;

-- 5) reference-number codes for the arbitration documents (same short-code rule for anything else)
create or replace function public.ref_code(p_cat text) returns text language sql immutable as $$
  select case trim(coalesce(p_cat, ''))
    when 'إخطار بدء المأمورية' then 'إخ'
    when 'إشعار بمباشرة المأمورية' then 'إخ'
    when 'أسئلة واستفسارات' then 'أس'
    when 'طلب توضيحات' then 'أس'
    when 'محضر اجتماع' then 'اج'
    when 'محضر معاينة' then 'مع'
    when 'طلب تأجيل' then 'تأ'
    when 'طلب إعادة تقدير الأمانة' then 'أم'
    when 'طلب زيادة أمانة' then 'أم'
    when 'طلب تأجيل وإعادة تقدير الأمانة' then 'تأم'
    when 'محضر استلام مستندات' then 'اس'
    when 'محضر تسليم مستندات' then 'تس'
    when 'تقرير خبرة' then 'تق'
    when 'تقرير محكمة' then 'تق'
    when 'تقرير تكميلي' then 'تك'
    when 'كتاب' then 'كت'
    when 'أخرى' then 'أخ'
    when 'إقرار قبول المهمة والإفصاح' then 'قم'
    when 'إخطار الأطراف' then 'خط'
    when 'دعوة لاجتماع تمهيدي' then 'دت'
    when 'إخطار بموعد جلسة' then 'إج'
    when 'أمر إجرائي' then 'أج'
    when 'وثيقة المهمة' then 'وم'
    when 'محضر اجتماع تمهيدي' then 'مت'
    when 'محضر جلسة تحكيم' then 'مج'
    when 'طلب مقدم الأتعاب' then 'مق'
    when 'قرار تعيين خبير' then 'تخ'
    when 'قرار إقفال باب المرافعة' then 'إق'
    when 'حكم تحكيم' then 'حك'
    when 'قرار تصحيح أو تفسير' then 'تص'
    when 'إخطار بالحكم' then 'خح'
    when '' then ''
    else (select string_agg(left(w, 1), '' order by i)
            from unnest((regexp_split_to_array(trim(p_cat), '\s+'))[1:2]) with ordinality as t(w, i))
  end
$$;

-- 6) the arbitration documents also open with the office's letterhead: nothing else to change.
--    Offices without an expert registration number get a reference pattern that does not need one.
update public.offices set ref_pattern = '{نوع}/{تسلسل}/{سنة}'
 where coalesce(trim(expert_reg), '') = '' and ref_pattern like '%{قيد}%' and 'arbitration' = any(activities) and not ('expertise' = any(activities));
