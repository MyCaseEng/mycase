-- CaseOrder — a sample arbitration file (invented data) for one office.
-- Run once in Supabase → SQL Editor, as it is. It goes into the office that practises arbitration;
-- if there are several such offices it stops and lists their names: then write the right name on the line below.

do $$
declare
  office_name text := '';   -- ← leave empty, or write the office name if asked
  o offices;
  n int;
  owner uuid;
  cid uuid;
  ev_prelim uuid;
  ord uuid;
  d date := (now() at time zone 'Asia/Qatar')::date;
  y int := extract(year from now())::int;
begin
  if trim(office_name) = '' then
    -- no name given: the one office that practises arbitration
    select count(*) into n from offices where 'arbitration' = any(activities);
    if n = 0 then raise exception 'لا يوجد مكتب فعّل التحكيم. فعّله من الإعدادات ← بيانات المكتب ← نشاط المكتب.'; end if;
    if n > 1 then
      raise exception 'يوجد أكثر من مكتب فيه التحكيم: %. اكتب اسم مكتبك في السطر office_name ثم أعد التشغيل.',
        (select string_agg('«' || name || '»', '، ') from offices where 'arbitration' = any(activities));
    end if;
    select * into o from offices where 'arbitration' = any(activities);
  else
    select count(*) into n from offices where trim(name) = trim(office_name);
    if n = 0 then raise exception 'لا يوجد مكتب بهذا الاسم: %', office_name; end if;
    if n > 1 then raise exception 'يوجد أكثر من مكتب بهذا الاسم: %', office_name; end if;
    select * into o from offices where trim(name) = trim(office_name);
  end if;
  select user_id into owner from members where office_id = o.id and role = 'admin' and is_active order by created_at limit 1;

  insert into cases (office_id, created_by, is_sample, kind, case_no, case_type, category, authority, mission, received, claim_value, status)
  values (o.id, owner, true, 'arbitration', '900 - ' || y, 'تحكيم حر', 'تحكيم', 'هيئة التحكيم',
          'مستحقات عقد مقاولة من الباطن لأعمال الواجهات الزجاجية (بيانات تجريبية)', d - 40, 2400000, 'قيد التحكيم')
  returning id into cid;

  insert into arb_cases (case_id, office_id, arb_type, tribunal_size, my_role, seat, language, law, subject, claim_amount, currency,
                         agreement_ref, agreement_text, request_date, conflict_checked_at, accepted_at, disclosure_at, constituted_at,
                         award_term_days, extension_days, checklist)
  values (cid, o.id, 'adhoc', 3, 'chair', 'الدوحة، دولة قطر', 'العربية', 'القانون القطري',
          'مستحقات عقد مقاولة من الباطن لأعمال الواجهات الزجاجية (بيانات تجريبية)', 2400000, 'ر.ق',
          'البند 25 من عقد المقاولة من الباطن (تجريبي)',
          'كل نزاع ينشأ عن هذا العقد أو يتعلق به يُحال إلى التحكيم وفقاً لقانون التحكيم القطري، أمام هيئة من ثلاثة محكّمين، ويكون مقر التحكيم الدوحة ولغته العربية.',
          d - 40, d - 38, d - 31, d - 31, d - 30, 180, 0, '{}'::jsonb);

  insert into parties (case_id, office_id, side, role, kind, name, lawyer, sort) values
    (cid, o.id, 1, 'المحتكم', 'شركة', 'شركة الواجهات الحديثة (بيانات تجريبية)', 'مكتب المحامي فهد (تجريبي)', 0),
    (cid, o.id, 2, 'المحتكم ضده', 'شركة', 'شركة البرج للمقاولات العامة (بيانات تجريبية)', 'مكتب المحامية نورة (تجريبي)', 1);

  insert into events (case_id, office_id, type, date, time, place) values (cid, o.id, 'اجتماع تمهيدي', d - 20, '10:00', 'مقر المكتب') returning id into ev_prelim;
  insert into events (case_id, office_id, type, date, time, place) values (cid, o.id, 'جلسة استماع', d + 9, '10:00', 'مقر المكتب');

  insert into arb_items (case_id, office_id, kind, title, d1, data)
  values (cid, o.id, 'order', 'الجدول الزمني وقواعد الإجراءات', d - 18,
          jsonb_build_object('no', '1', 'body', E'تعتمد الهيئة الجدول الزمني المرفق.\nتكون المراسلات بالبريد الإلكتروني على العناوين المعتمدة.\nتُعقد الجلسات في مقر الهيئة ما لم يُتفق على غير ذلك.'))
  returning id into ord;

  insert into arb_items (case_id, office_id, kind, title, party, d1, d2, done_at, data) values
    (cid, o.id, 'member', coalesce(nullif(trim(o.expert_name), ''), 'المحكّم'), 'chair', d - 30, null, null, '{"appointed_by":"coarbs","is_me":true}'),
    (cid, o.id, 'member', 'أ. خالد المحكّم (تجريبي)', 'co', d - 36, null, null, jsonb_build_object('appointed_by', 'claimant', 'profession', 'محامٍ', 'accepted_at', d - 35, 'disclosed_at', d - 35)),
    (cid, o.id, 'member', 'م. يوسف المحكّم (تجريبي)', 'co', d - 33, null, null, '{"appointed_by":"respondent","profession":"مهندس مدني"}'),
    (cid, o.id, 'notice', 'تشكيل هيئة التحكيم', 'both', d - 29, null, null, '{"about":"constitution","method":"البريد الإلكتروني"}'),
    (cid, o.id, 'notice', 'دعوة للاجتماع التمهيدي', 'both', d - 27, null, null, jsonb_build_object('about', 'ev:' || ev_prelim, 'method', 'البريد الإلكتروني')),
    (cid, o.id, 'notice', 'الأمر الإجرائي رقم 1', 'both', d - 18, null, null, jsonb_build_object('about', 'order:' || ord, 'method', 'البريد الإلكتروني')),
    (cid, o.id, 'step', 'تقديم بيان الدعوى ومستنداته', 'claimant', d - 10, null, d - 11, '{"brief":true}'),
    (cid, o.id, 'step', 'تقديم مذكرة الدفاع ومستنداتها', 'respondent', d + 1, null, null, '{"brief":true}'),
    (cid, o.id, 'step', 'مذكرة رد المحتكم', 'claimant', d + 15, null, null, '{"brief":true}'),
    (cid, o.id, 'submission', 'بيان الدعوى ومستنداته', 'claimant', d - 11, d + 1, null, '{"copied":true,"pages":"42 مستنداً"}'),
    (cid, o.id, 'advance', null, 'claimant', d - 17, d - 7, d - 9, '{"amount":"60000","paid":"60000","how":"تحويل بنكي"}'),
    (cid, o.id, 'advance', null, 'respondent', d - 17, d - 7, null, '{"amount":"60000","how":"تحويل بنكي"}');

  insert into notes (case_id, office_id, author, body)
  values (cid, o.id, owner, 'هذا ملف تحكيم تجريبي لتتعرّف على جهة التحكيم: الهيئة والجدول الزمني والأوامر الإجرائية والإخطارات ومقدّم الأتعاب ومهلة الحكم والنماذج. يمكنك حذفه متى شئت من «إجراءات الملف».');

  raise notice 'أُنشئ ملف التحكيم التجريبي 900 - % في مكتب %', y, o.name;
end $$;
