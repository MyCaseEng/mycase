import "server-only";
// A sample case added to every new office, so the expert can explore the platform with data that looks real.
// Everything in it is invented. No reference numbers are issued for it (the office register stays clean).
import type { SupabaseClient } from "@supabase/supabase-js";

const day = (n: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export async function createSampleCase(supabase: SupabaseClient, officeId: string, userId: string) {
  const year = new Date().getUTCFullYear();
  const { data: c, error } = await supabase
    .from("cases")
    .insert({
      office_id: officeId,
      created_by: userId,
      is_sample: true,
      case_no: `100 - ${year}`,
      case_type: "ابتدائي مدني كلي",
      authority: "المحكمة الابتدائية",
      mission:
        "الاطلاع على أوراق الدعوى ومستنداتها والانتقال إلى موقع المشروع ومعاينته، وبيان الأعمال المنفّذة ونسبة إنجازها ومطابقتها للعقد والمخططات، وتحديد سبب التأخير والمسؤول عنه، وتصفية الحساب بين الطرفين.",
      received: day(-20),
      prelim_date: day(-24),
      deadline: day(40),
      deposit_ordered: 15000,
      claim_value: 1250000,
      project_value: 4800000,
    })
    .select("id")
    .single();
  if (error || !c) return; // the sample is a convenience: never block the office creation
  const id = c.id as string;
  const { data: ps } = await supabase
    .from("parties")
    .insert([
      { case_id: id, office_id: officeId, side: 1, role: "المدعية", name: "شركة النموذج للمقاولات (بيانات تجريبية)", lawyer: "مكتب المحامي سالم (تجريبي)", sort: 1 },
      { case_id: id, office_id: officeId, side: 2, role: "المدعى عليها", name: "شركة المثال للتطوير العقاري (بيانات تجريبية)", sort: 2 },
    ])
    .select("id, side");
  const p1 = ps?.find((p) => p.side === 1)?.id ?? null;
  const p2 = ps?.find((p) => p.side === 2)?.id ?? null;
  await Promise.all([
    supabase.from("events").insert([
      { case_id: id, office_id: officeId, type: "جلسة", date: day(25) },
      { case_id: id, office_id: officeId, type: "اجتماع", date: day(2), time: "10:00", place: "مقر المكتب" },
      { case_id: id, office_id: officeId, type: "معاينة", date: day(6), time: "09:00", place: "موقع المشروع" },
    ]),
    supabase.from("question_letters").insert([
      {
        case_id: id, office_id: officeId, party_id: p1, letter_date: day(-15), days: 7, due: day(-8),
        questions: ["تقديم نسخة من العقد وملاحقه", "تقديم المستخلصات المعتمدة", "بيان الأعمال المتبقية"],
        sent_at: new Date(Date.now() - 15 * 86400000).toISOString(), reply_type: "full", reply_date: day(-9),
      },
      {
        case_id: id, office_id: officeId, party_id: p2, letter_date: day(-15), days: 7, due: day(-8),
        questions: ["تقديم المراسلات الخاصة بالتأخير", "تقديم الإنذارات الموجهة للمقاول"],
        sent_at: new Date(Date.now() - 15 * 86400000).toISOString(),
      },
    ]),
    supabase.from("case_payments").insert({ case_id: id, office_id: officeId, kind: "deposit", payer_name: "المدعية", amount: 15000, paid_on: day(-18), note: "بيانات تجريبية" }),
    supabase.from("notes").insert({ case_id: id, office_id: officeId, body: "هذه دعوى نموذجية لتتعرّف على المنصة: جرّب فتح الأسئلة وتسجيل الرد، وتوليد المحاضر والخطابات. يمكنك حذفها متى شئت من «إجراءات الدعوى»." }),
  ]);
}

// A sample arbitration file: an ad hoc three-member tribunal chaired by the office's arbitrator, half-way through
// the written phase, so every panel (tribunal, timetable, orders, notices, advances, hearings, award clock) has something in it.
// Everything in it is invented. Returns the new file's id, or null.
export async function createSampleArb(supabase: SupabaseClient, officeId: string, userId: string, arbitrator: string): Promise<string | null> {
  const year = new Date().getUTCFullYear();
  const { data: c, error } = await supabase
    .from("cases")
    .insert({
      office_id: officeId,
      created_by: userId,
      is_sample: true,
      kind: "arbitration",
      case_no: `900 - ${year}`,
      case_type: "تحكيم حر",
      category: "تحكيم",
      authority: "هيئة التحكيم",
      mission: "مستحقات عقد مقاولة من الباطن لأعمال الواجهات الزجاجية (بيانات تجريبية)",
      received: day(-40),
      claim_value: 2400000,
      status: "قيد التحكيم",
    })
    .select("id")
    .single();
  if (error || !c) return null;
  const id = c.id as string;
  const base = { case_id: id, office_id: officeId };
  const { error: ae } = await supabase.from("arb_cases").insert({
    ...base,
    arb_type: "adhoc", tribunal_size: 3, my_role: "chair",
    seat: "الدوحة، دولة قطر", language: "العربية", law: "القانون القطري",
    subject: "مستحقات عقد مقاولة من الباطن لأعمال الواجهات الزجاجية (بيانات تجريبية)",
    claim_amount: 2400000, currency: "ر.ق",
    agreement_ref: "البند 25 من عقد المقاولة من الباطن (تجريبي)",
    agreement_text: "كل نزاع ينشأ عن هذا العقد أو يتعلق به يُحال إلى التحكيم وفقاً لقانون التحكيم القطري، أمام هيئة من ثلاثة محكّمين، ويكون مقر التحكيم الدوحة ولغته العربية.",
    request_date: day(-40), conflict_checked_at: day(-38), accepted_at: day(-31), disclosure_at: day(-31),
    constituted_at: day(-30), award_term_days: 180, extension_days: 0, checklist: {},
  });
  if (ae) {
    await supabase.from("cases").delete().eq("id", id);
    return null;
  }
  await supabase.from("parties").insert([
    { ...base, side: 1, role: "المحتكم", kind: "شركة", name: "شركة الواجهات الحديثة (بيانات تجريبية)", lawyer: "مكتب المحامي فهد (تجريبي)", sort: 0 },
    { ...base, side: 2, role: "المحتكم ضده", kind: "شركة", name: "شركة البرج للمقاولات العامة (بيانات تجريبية)", lawyer: "مكتب المحامية نورة (تجريبي)", sort: 1 },
  ]);
  const { data: evs } = await supabase
    .from("events")
    .insert([
      { ...base, type: "اجتماع تمهيدي", date: day(-20), time: "10:00", place: "مقر المكتب" },
      { ...base, type: "جلسة استماع", date: day(9), time: "10:00", place: "مقر المكتب" },
    ])
    .select("id, type");
  const prelim = evs?.find((e) => e.type === "اجتماع تمهيدي")?.id;
  const { data: ord } = await supabase
    .from("arb_items")
    .insert({ ...base, kind: "order", title: "الجدول الزمني وقواعد الإجراءات", d1: day(-18), data: { no: "1", body: "تعتمد الهيئة الجدول الزمني المرفق.\nتكون المراسلات بالبريد الإلكتروني على العناوين المعتمدة.\nتُعقد الجلسات في مقر الهيئة ما لم يُتفق على غير ذلك." } })
    .select("id")
    .single();
  const mail = "البريد الإلكتروني";
  await Promise.all([
    supabase.from("arb_items").insert([
      { ...base, kind: "member", title: arbitrator || "المحكّم", party: "chair", d1: day(-30), data: { appointed_by: "coarbs", is_me: true } },
      { ...base, kind: "member", title: "أ. خالد المحكّم (تجريبي)", party: "co", d1: day(-36), data: { appointed_by: "claimant", profession: "محامٍ", accepted_at: day(-35), disclosed_at: day(-35) } },
      { ...base, kind: "member", title: "م. يوسف المحكّم (تجريبي)", party: "co", d1: day(-33), data: { appointed_by: "respondent", profession: "مهندس مدني" } },
      { ...base, kind: "notice", title: "تشكيل هيئة التحكيم", party: "both", d1: day(-29), data: { about: "constitution", method: mail } },
      ...(prelim ? [{ ...base, kind: "notice", title: "دعوة للاجتماع التمهيدي", party: "both", d1: day(-27), data: { about: "ev:" + prelim, method: mail } }] : []),
      ...(ord ? [{ ...base, kind: "notice", title: "الأمر الإجرائي رقم 1", party: "both", d1: day(-18), data: { about: "order:" + ord.id, method: mail } }] : []),
      { ...base, kind: "step", title: "تقديم بيان الدعوى ومستنداته", party: "claimant", d1: day(-10), done_at: day(-11), data: { brief: true } },
      { ...base, kind: "step", title: "تقديم مذكرة الدفاع ومستنداتها", party: "respondent", d1: day(1), data: { brief: true } },
      { ...base, kind: "step", title: "مذكرة رد المحتكم", party: "claimant", d1: day(15), data: { brief: true } },
      { ...base, kind: "submission", title: "بيان الدعوى ومستنداته", party: "claimant", d1: day(-11), d2: day(1), data: { copied: true, pages: "42 مستنداً" } },
      { ...base, kind: "advance", party: "claimant", d1: day(-17), d2: day(-7), done_at: day(-9), data: { amount: "60000", paid: "60000", how: "تحويل بنكي" } },
      { ...base, kind: "advance", party: "respondent", d1: day(-17), d2: day(-7), data: { amount: "60000", how: "تحويل بنكي" } },
    ]),
    supabase.from("notes").insert({ ...base, body: "هذا ملف تحكيم تجريبي لتتعرّف على جهة التحكيم: الهيئة والجدول الزمني والأوامر الإجرائية والإخطارات ومقدّم الأتعاب ومهلة الحكم والنماذج. يمكنك حذفه متى شئت من «إجراءات الملف»." }),
  ]);
  return id;
}
