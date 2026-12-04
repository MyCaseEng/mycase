// Arbitration: the data, the stages, the legal time limits and the checks that keep an award safe from being set aside.
// Pure functions (same input → same output, on the server or in the browser).
// Framework: Qatar Law No. 2 of 2017 on Arbitration in Civil and Commercial Matters. Every rule that
// comes from the law cites its article; anything the parties agree (or the centre's rules say) is entered
// by the office and wins over the default. The platform reminds and checks; the legal decision is the tribunal's.
import type { Case, Ev } from "@/lib/cases";
import { dayDiff, days, fmtD, todayStr } from "@/lib/format";

export type ArbCase = {
  case_id: string;
  arb_type: "adhoc" | "institutional";
  institution: string | null;
  inst_case_no: string | null;
  rules: string | null;
  tribunal_size: 1 | 3 | 5;
  my_role: "sole" | "chair" | "co" | "secretary";
  seat: string | null;
  language: string | null;
  law: string | null;
  amiable: boolean;
  agreement_text: string | null;
  agreement_ref: string | null;
  agreement_date: string | null;
  subject: string | null;
  claim_amount: number | null;
  currency: string | null;
  request_date: string | null;
  conflict_checked_at: string | null;
  conflict_note: string | null;
  accepted_at: string | null;
  disclosure_at: string | null;
  disclosure_note: string | null;
  constituted_at: string | null;
  secretary_name: string | null;
  secretary_consent_at: string | null;
  tor_signed_at: string | null;
  award_term_days: number | null;
  award_deadline: string | null;
  extension_days: number;
  closed_at: string | null;
  award_date: string | null;
  award_kind: "final" | "partial" | "consent" | "termination" | null;
  award_signed_at: string | null;
  award_delivered_at: string | null;
  ministry_sent_at: string | null;
  archived_at: string | null;
  checklist: Record<string, boolean>;
  outcome: string | null;
};

export type ItemKind = "member" | "step" | "submission" | "order" | "notice" | "advance" | "task" | "suspension" | "challenge" | "post" | "expert";
export type ArbItem = {
  id: string;
  case_id: string;
  kind: ItemKind;
  title: string | null;
  party: string | null;
  d1: string | null;
  d2: string | null;
  done_at: string | null;
  data: Record<string, unknown>;
  created_at: string;
};

export const ARB_DEFAULT: Omit<ArbCase, "case_id"> = {
  arb_type: "adhoc", institution: null, inst_case_no: null, rules: null, tribunal_size: 1, my_role: "sole", seat: null, language: "العربية", law: null,
  amiable: false, agreement_text: null, agreement_ref: null, agreement_date: null, subject: null, claim_amount: null, currency: null, request_date: null,
  conflict_checked_at: null, conflict_note: null, accepted_at: null, disclosure_at: null, disclosure_note: null, constituted_at: null, secretary_name: null,
  secretary_consent_at: null, tor_signed_at: null, award_term_days: null, award_deadline: null, extension_days: 0, closed_at: null, award_date: null,
  award_kind: null, award_signed_at: null, award_delivered_at: null, ministry_sent_at: null, archived_at: null, checklist: {}, outcome: null,
};

/* ---------------- labels ---------------- */
export const MY_ROLE: Record<ArbCase["my_role"], string> = { sole: "محكّم منفرد", chair: "رئيس هيئة التحكيم", co: "عضو هيئة التحكيم", secretary: "أمين سر هيئة التحكيم" };
export const MEMBER_ROLE: Record<string, string> = { sole: "محكّم منفرد", chair: "رئيس الهيئة", co: "عضو" };
export const APPOINTED_BY: Record<string, string> = {
  parties: "اتفاق الطرفين", claimant: "المحتكم", respondent: "المحتكم ضده", coarbs: "المحكّمان العضوان", institution: "مركز التحكيم", court: "المحكمة المختصة",
};
export const SIDE: Record<string, string> = { claimant: "المحتكم", respondent: "المحتكم ضده", both: "الطرفان", tribunal: "هيئة التحكيم" };
export const AWARD_KIND: Record<string, string> = { final: "حكم نهائي منهٍ للخصومة", partial: "حكم جزئي", consent: "حكم بالاتفاق (صلح) — المادة 30", termination: "قرار بإنهاء الإجراءات — المادة 31(9)" };
export const NOTICE_METHOD = ["البريد الإلكتروني", "التسليم باليد", "البريد المسجّل", "شركة توصيل", "الفاكس", "منصة المركز"];
export const POST_KIND: Record<string, string> = {
  correction: "طلب تصحيح خطأ مادي — المادة 32(1)",
  interpretation: "طلب تفسير — المادة 32(1)",
  additional: "طلب حكم إضافي فيما أُغفل — المادة 32(3)",
  annulment: "دعوى بطلان أمام المحكمة المختصة — المادة 33",
  enforcement: "طلب تنفيذ الحكم — المادة 34",
};
export const ARB_EVENT_TYPES = ["اجتماع تمهيدي", "جلسة استماع", "معاينة", "مداولة"] as const;

// reference-number categories for arbitration documents (codes match the database's ref_code())
export const ARB_CATS: [string, string][] = [
  ["إقرار قبول المهمة والإفصاح", "قم"],
  ["إخطار الأطراف", "خط"],
  ["دعوة لاجتماع تمهيدي", "دت"],
  ["محضر اجتماع تمهيدي", "مت"],
  ["أمر إجرائي", "أج"],
  ["وثيقة المهمة", "وم"],
  ["إخطار بموعد جلسة", "إج"],
  ["محضر جلسة تحكيم", "مج"],
  ["طلب مقدم الأتعاب", "مق"],
  ["قرار تعيين خبير", "تخ"],
  ["قرار إقفال باب المرافعة", "إق"],
  ["حكم تحكيم", "حك"],
  ["إخطار بالحكم", "خح"],
  ["قرار تصحيح أو تفسير", "تص"],
  ["كتاب", "كت"],
  ["أخرى", "أخ"],
];

/* ---------------- dates ---------------- */
export const addDays = (d: string, n: number) => {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
export const addMonths = (d: string, n: number) => {
  const t = new Date(d + "T00:00:00Z");
  const day = t.getUTCDate();
  t.setUTCMonth(t.getUTCMonth() + n);
  if (t.getUTCDate() < day) t.setUTCDate(0); // 31 Jan + 1 month = end of February
  return t.toISOString().slice(0, 10);
};
// periods start the day after receipt (Art. 4(1)(e)); the platform shows the last day
const periodEnd = (from: string, n: number, unit: "d" | "m") => (unit === "d" ? addDays(from, n) : addMonths(from, n));

export const itemsOf = (items: ArbItem[], kind: ItemKind) => items.filter((i) => i.kind === kind);
export const hearingsOf = (c: Case) => c.events.filter((e) => e.type !== "جلسة");
const evLabel = (e: Pick<Ev, "type" | "date" | "time">) => `${e.type} ${fmtD(e.date)}${e.time ? " " + e.time.slice(0, 5) : ""}`;

// suspended days stop the award clock (Art. 27(1), Art. 31(7)); an open suspension runs to today
export function suspendedDays(items: ArbItem[], until = todayStr()) {
  return itemsOf(items, "suspension").reduce((n, s) => {
    if (!s.d1) return n;
    const end = s.d2 && s.d2 < until ? s.d2 : until;
    return n + Math.max(0, -dayDiff(s.d1) - -dayDiff(end));
  }, 0);
}
export const openSuspension = (items: ArbItem[]) => itemsOf(items, "suspension").find((s) => s.d1 && !s.d2) ?? null;
export const pendingChallenge = (items: ArbItem[]) => itemsOf(items, "challenge").find((x) => !x.done_at) ?? null;

// The award deadline (Art. 31(5)): the agreed time limit if there is one; otherwise one month after the
// proceedings close. The tribunal may extend it by up to one month (more only if the parties agree).
// Suspensions add their days back.
export function awardDeadline(a: ArbCase, items: ArbItem[]): { date: string | null; basis: string } {
  const sus = suspendedDays(items);
  const ext = a.extension_days || 0;
  if (a.award_deadline) return { date: addDays(a.award_deadline, ext + sus), basis: `المهلة المتفق عليها${ext ? ` + تمديد ${days(ext)}` : ""}${sus ? ` + ${days(sus)} وقف` : ""}` };
  if (a.award_term_days && a.request_date) return { date: addDays(addDays(a.request_date, a.award_term_days), ext + sus), basis: `المدة المتفق عليها (${days(a.award_term_days)}) من بدء الإجراءات${ext ? ` + تمديد ${days(ext)}` : ""}` };
  if (a.closed_at) return { date: addDays(periodEnd(a.closed_at, 1, "m"), ext + sus), basis: `شهر من إقفال باب المرافعة (المادة 31(5))${ext ? ` + تمديد ${days(ext)}` : ""}${sus ? ` + ${days(sus)} وقف` : ""}` };
  return { date: null, basis: "تُحسب من إقفال باب المرافعة، أو من المدة التي يتفق عليها الأطراف" };
}

// the award reached the parties: from then run the 7-day requests (Art. 32) and the one-month annulment window (Art. 33(4))
export const awardReceived = (a: ArbCase) => a.award_delivered_at;
export const annulmentEnd = (a: ArbCase) => (a.award_delivered_at ? periodEnd(a.award_delivered_at, 1, "m") : null);

/* ---------------- stages ---------------- */
export type Stage = { key: string; label: string; law?: string; done: boolean };
export function stages(c: Case, a: ArbCase, items: ArbItem[], refCats: string[]): Stage[] {
  const t = todayStr();
  const evs = hearingsOf(c);
  const prelimDone = evs.some((e) => e.type === "اجتماع تمهيدي" && e.date <= t) || refCats.includes("محضر اجتماع تمهيدي");
  const hearingsDone = evs.some((e) => e.type === "جلسة استماع" && e.date <= t);
  return [
    { key: "request", label: "قيد طلب التحكيم", law: "المادة 21", done: !!a.request_date && !!a.agreement_text },
    { key: "accept", label: "فحص التعارض والقبول والإفصاح", law: "المادة 11(3)", done: !!a.conflict_checked_at && !!a.accepted_at && !!a.disclosure_at },
    { key: "tribunal", label: "تشكيل هيئة التحكيم", law: "المادتان 10 و11", done: !!a.constituted_at },
    { key: "prelim", label: "الاجتماع التمهيدي", done: prelimDone },
    { key: "po1", label: "الأمر الإجرائي الأول والجدول الزمني", law: "المادة 19", done: itemsOf(items, "order").length > 0 && itemsOf(items, "step").length > 0 },
    { key: "tor", label: "وثيقة المهمة", done: !!a.tor_signed_at },
    { key: "briefs", label: "تبادل المذكرات", law: "المادة 23", done: itemsOf(items, "submission").length > 0 && itemsOf(items, "step").filter((s) => s.data.brief).every((s) => !!s.done_at) },
    { key: "hearings", label: "الجلسات", law: "المادة 24", done: hearingsDone || !!a.closed_at },
    { key: "close", label: "إقفال باب المرافعة", done: !!a.closed_at },
    { key: "award", label: "إصدار الحكم", law: "المادة 31", done: !!a.award_date },
    { key: "deliver", label: "تسليم الحكم للأطراف وإيداع نسخته", law: "المادة 31(8) و(11)", done: !!a.award_delivered_at && !!a.ministry_sent_at },
    { key: "post", label: "ما بعد الحكم: التصحيح والتفسير والبطلان", law: "المادتان 32 و33", done: !!a.archived_at },
  ];
}
export const currentStage = (st: Stage[]) => st.find((s) => !s.done) ?? st[st.length - 1];

/* ---------------- notices coverage (the heart of «each party was duly notified», Art. 33(2)(b)) ---------------- */
// a correspondence prepared but not yet sent (data.sent === false) does not count as a notice
export const sentNotices = (items: ArbItem[]) => itemsOf(items, "notice").filter((n) => n.data.sent !== false);
export const noticeFor = (items: ArbItem[], ref: string) => sentNotices(items).filter((n) => n.data.about === ref);
// a notice reached every party when it went to «all», or when each side has its own notice
export const coversAll = (ns: ArbItem[]) => ns.some((n) => n.party === "both") || (ns.some((n) => n.party === "claimant") && ns.some((n) => n.party === "respondent"));

/* ---------------- alerts ---------------- */
export type ArbAlert = { key: string; level: "red" | "amber"; kind: string; text: string; anchor?: string };

export function arbAlerts(c: Case, a: ArbCase | null | undefined, items: ArbItem[], refCats: string[] = []): ArbAlert[] {
  if (!a || a.archived_at) return [];
  const t = todayStr();
  const out: ArbAlert[] = [];
  const add = (key: string, level: ArbAlert["level"], kind: string, text: string, anchor?: string) => out.push({ key, level, kind, text, anchor });
  const awarded = !!a.award_date;

  // before anything: conflicts and disclosure (Art. 11(3))
  if (!a.conflict_checked_at) add("conflict", "red", "فحص التعارض", "لم يُوثَّق فحص التعارض مع أطراف هذا التحكيم ومحاميهم", "accept");
  if (!a.disclosure_at) add("disclose", "red", "الإفصاح", "لم يُرسَل الإفصاح المكتوب عن الاستقلال والحياد (المادة 11(3))", "accept");
  if (!a.request_date) add("request", "amber", "بدء الإجراءات", "سجّل تاريخ تسلّم المحتكم ضده طلب التحكيم، فمنه تبدأ الإجراءات (المادة 21)", "data");
  if (!a.agreement_text) add("agreement", "amber", "اتفاق التحكيم", "احفظ نص اتفاق التحكيم: يُرفق بالحكم (المادة 31(3)) ويُطلب عند التنفيذ (المادة 34(2))", "data");
  // «المراسلات الإجرائية»: a letter that waits for a reply, sent, whose period ran out
  itemsOf(items, "notice")
    .filter((n) => n.data.needs_reply && n.data.sent !== false && !n.done_at && n.d2 && n.d2 < t)
    .forEach((n) => add(`corr|${n.id}`, "red", "رد متأخر", `«${n.title || "مراسلة"}»: انتهت مهلة الرد ${fmtD(n.d2)}${n.data.reply === "partial" ? " (رد جزئياً)" : ""}`, "notices"));

  // the tribunal
  const members = itemsOf(items, "member");
  if (a.tribunal_size > 1 && members.length < a.tribunal_size && !awarded)
    add("members", "amber", "تشكيل الهيئة", `الهيئة من ${a.tribunal_size} محكّمين، والمسجّل ${members.length}`, "tribunal");
  members.filter((m) => !m.data.disclosed_at && !m.data.is_me).forEach((m) => add(`mdisc|${m.id}`, "amber", "الإفصاح", `لم يُسجَّل إفصاح المحكّم ${m.title}`, "tribunal"));
  if (a.secretary_name && !a.secretary_consent_at) add("secretary", "amber", "أمين السر", "أخطر الأطراف بتعيين أمين السر واطلب موافقتهم", "data");

  // a pending challenge stays the proceedings (Art. 13(1)); an open suspension stops the clock
  const ch = pendingChallenge(items);
  if (ch) add(`challenge|${ch.id}`, "red", "طلب رد", `طلب رد ${ch.title ?? "محكّم"} منظور: الإجراءات موقوفة حتى الفصل فيه (المادة 13(1))`, "post");
  const sus = openSuspension(items);
  if (sus) add(`susp|${sus.id}`, "amber", "وقف الإجراءات", `الإجراءات موقوفة منذ ${fmtD(sus.d1!)}${sus.title ? ": " + sus.title : ""}، ومهلة الحكم موقوفة معها`, "award");

  if (!awarded) {
    // the timetable
    itemsOf(items, "step").filter((s) => !s.done_at && s.d1).forEach((s) => {
      const dd = dayDiff(s.d1!);
      const who = s.party ? SIDE[s.party] ?? s.party : "";
      if (dd < 0) add(`step|${s.id}`, "red", "الجدول الزمني", `انقضى موعد «${s.title}»${who ? " (" + who + ")" : ""} منذ ${days(dd)}: سجّل ما وصل أو قرار الهيئة`, "steps");
      else if (dd <= 3) add(`step|${s.id}`, "amber", "الجدول الزمني", `«${s.title}»${who ? " (" + who + ")" : ""} ${dd === 0 ? "اليوم" : "بعد " + days(dd)}`, "steps");
    });
    if (a.constituted_at && !itemsOf(items, "step").length && -dayDiff(a.constituted_at) >= 21)
      add("notimetable", "amber", "الجدول الزمني", "شُكّلت الهيئة منذ أكثر من 3 أسابيع ولم يُسجَّل جدول زمني للإجراءات", "steps");

    // each submission goes to the other party, who gets a chance to answer (Art. 18, Art. 24(5))
    itemsOf(items, "submission").forEach((s) => {
      if (!s.data.copied) add(`copy|${s.id}`, "red", "المساواة بين الطرفين", `«${s.title}» من ${SIDE[s.party ?? ""] ?? "طرف"}: لم يُسجَّل إرسال نسخة منه إلى الطرف الآخر (المادة 24(5))`, "subs");
      else if (!s.d2 && !s.data.no_reply) add(`reply|${s.id}`, "amber", "حق الرد", `«${s.title}»: حدّد مهلة رد الطرف الآخر أو قرار الهيئة بعدم الحاجة إليه (المادة 18)`, "subs");
    });

    // every meeting, hearing and inspection is notified to all parties in advance (Art. 24(3)) and minuted (Art. 24(4))
    hearingsOf(c).forEach((e) => {
      const ns = noticeFor(items, `ev:${e.id}`);
      if (!coversAll(ns) && e.type !== "مداولة") add(`evnotice|${e.id}`, e.date <= addDays(t, 3) ? "red" : "amber", "إخطار", `${evLabel(e)}: لم يُسجَّل إخطار كل الأطراف بالموعد (المادة 24(3))`, "notices");
      if (e.date < t && e.type !== "مداولة" && !e.note?.includes("محضر") && !refCats.includes(`محضر:${e.id}`))
        add(`evmin|${e.id}`, "amber", "محضر", `${evLabel(e)}: أعدّ المحضر وأرسل نسخة منه لكل طرف (المادة 24(4))`, "docs");
    });
    // procedural orders reach every party
    itemsOf(items, "order").forEach((o) => {
      if (!coversAll(noticeFor(items, `order:${o.id}`))) add(`onotice|${o.id}`, "amber", "إخطار", `الأمر الإجرائي رقم ${o.data.no ?? ""}: لم يُسجَّل إخطار كل الأطراف به`, "notices");
    });
    // tribunal experts (Art. 26)
    itemsOf(items, "expert").filter((x) => !x.done_at && x.d2).forEach((x) => {
      const dd = dayDiff(x.d2!);
      if (dd <= 3) add(`expert|${x.id}`, dd < 0 ? "red" : "amber", "خبير الهيئة", `تقرير الخبير ${x.title ?? ""} ${dd < 0 ? "متأخر " + days(dd) : dd === 0 ? "مستحق اليوم" : "مستحق بعد " + days(dd)}`, "experts");
    });
    itemsOf(items, "expert").filter((x) => x.done_at && !x.data.sent).forEach((x) =>
      add(`exsent|${x.id}`, "red", "خبير الهيئة", `تقرير الخبير ${x.title ?? ""}: أرسل نسخة منه لكل طرف ومكّنه من التعليق عليه (المادة 26(2))`, "experts")
    );
    // advances on costs
    itemsOf(items, "advance").filter((x) => !x.done_at && x.d2 && x.d2 < t).forEach((x) =>
      add(`adv|${x.id}`, "amber", "مقدّم الأتعاب", `لم يُسدِّد ${SIDE[x.party ?? ""] ?? "الطرف"} مقدّم الأتعاب المطلوب (موعده ${fmtD(x.d2!)})`, "advances")
    );
    // the award clock
    const dl = awardDeadline(a, items);
    if (dl.date && !sus && !ch) {
      const dd = dayDiff(dl.date);
      if (dd < 0) add("deadline", "red", "مهلة الحكم", `انقضت مهلة إصدار الحكم منذ ${days(dd)} (${fmtD(dl.date)}). الحكم بعدها معرّض للبطلان ما لم تُمدَّد باتفاق الأطراف`, "award");
      else if (dd <= 14) add("deadline", dd <= 5 ? "red" : "amber", "مهلة الحكم", `تنتهي مهلة إصدار الحكم ${dd === 0 ? "اليوم" : "بعد " + days(dd)} (${fmtD(dl.date)})`, "award");
    }
  } else {
    // after the award: signed copy to each party within 15 days (Art. 31(8)); e-copy to the Ministry within two weeks (Art. 31(11))
    if (!a.award_delivered_at) {
      const dd = dayDiff(addDays(a.award_date!, 15));
      add("deliver", dd <= 3 ? "red" : "amber", "تسليم الحكم", `سلّم كل طرف نسخة موقّعة من الحكم خلال 15 يوماً من صدوره (المادة 31(8)): ${dd < 0 ? "انقضى الموعد منذ " + days(dd) : "باقٍ " + days(dd)}`, "award");
    }
    if (!a.ministry_sent_at) {
      const dd = dayDiff(addDays(a.award_date!, 14));
      add("ministry", dd <= 3 ? "red" : "amber", "إيداع الحكم", `أرسل نسخة إلكترونية من الحكم إلى إدارة شؤون التحكيم بوزارة العدل خلال أسبوعين (المادة 31(11)): ${dd < 0 ? "انقضى الموعد منذ " + days(dd) : "باقٍ " + days(dd)}`, "award");
    }
    // the tribunal decides a correction / interpretation / additional-award request within 7 days (Art. 32), extendable by as much
    itemsOf(items, "post").filter((p) => ["correction", "interpretation", "additional"].includes(p.title ?? "") && !p.done_at && p.d2).forEach((p) => {
      const dd = dayDiff(p.d2!);
      add(`post|${p.id}`, dd <= 2 ? "red" : "amber", "ما بعد الحكم", `${POST_KIND[p.title!].split(" — ")[0]} من ${SIDE[p.party ?? ""] ?? "طرف"}: يُفصل فيه ${dd < 0 ? "— انقضى الموعد منذ " + days(dd) : dd === 0 ? "اليوم" : "خلال " + days(dd)} (المادة 32)`, "post");
    });
  }
  return out;
}

/* ---------------- the award checklist (Art. 31 form and content; Art. 33 grounds for setting aside) ---------------- */
export type Check = { key: string; label: string; law: string; auto?: boolean | null };
export function awardChecks(c: Case, a: ArbCase, items: ArbItem[]): Check[] {
  const evs = hearingsOf(c).filter((e) => e.type !== "مداولة");
  const notified = evs.every((e) => coversAll(noticeFor(items, `ev:${e.id}`)));
  const copied = itemsOf(items, "submission").every((s) => !!s.data.copied && (!!s.d2 || !!s.data.no_reply));
  const dl = awardDeadline(a, items);
  const addressed = c.parties.filter((p) => p.side !== 3).every((p) => !!(p as { address?: string | null }).address);
  const membersOk = a.tribunal_size === 1 ? true : itemsOf(items, "member").length >= a.tribunal_size;
  return [
    { key: "written", label: "الحكم مكتوب وموقّع من المحكّمين، أو من أغلبيتهم مع ذكر سبب عدم توقيع الأقلية", law: "المادة 31(1)" },
    { key: "reasons", label: "الحكم مسبَّب (إلا إذا اتفق الأطراف على غير ذلك، أو كان حكماً بالاتفاق)", law: "المادة 31(2)" },
    { key: "parties", label: "يذكر أسماء الأطراف وعناوينهم", law: "المادة 31(3)", auto: addressed },
    { key: "arbs", label: "يذكر أسماء المحكّمين وعناوينهم وجنسياتهم وصفاتهم", law: "المادة 31(3)" },
    { key: "agreement", label: "تُرفق به صورة من اتفاق التحكيم", law: "المادة 31(3)", auto: !!a.agreement_text },
    { key: "datePlace", label: "يذكر تاريخ صدوره ومكان التحكيم (المقر)", law: "المادة 31(3)", auto: !!a.seat },
    { key: "summary", label: "يلخّص طلبات الأطراف وأقوالهم ومستنداتهم، ويتضمن المنطوق", law: "المادة 31(3)" },
    { key: "costs", label: "يحدد مصاريف التحكيم وأتعابه، والطرف الملزم بها، وطريقة أدائها", law: "المادة 31(4)" },
    { key: "inTime", label: "يصدر خلال المهلة المتفق عليها أو القانونية (مع التمديد والوقف)", law: "المادة 31(5)", auto: dl.date ? (a.award_date ?? todayStr()) <= dl.date : null },
    { key: "notice", label: "كل طرف أُخطر إخطاراً صحيحاً بتعيين المحكّمين وبكل جلسة وإجراء", law: "المادة 33(2)(ب)", auto: notified },
    { key: "defence", label: "كل طرف تسلّم مذكرات الآخر ومُكّن من الرد عليها ومن عرض دفاعه", law: "المادتان 18 و33(2)(ب)", auto: copied },
    { key: "scope", label: "لا يفصل الحكم في مسائل خارج اتفاق التحكيم أو تجاوز حدوده، ولا يُغفل طلباً", law: "المادتان 33(2)(ج) و32(3)" },
    { key: "composition", label: "تشكيل الهيئة وتعيين المحكّمين والإجراءات وفق اتفاق الأطراف أو القانون", law: "المادة 33(2)(د)", auto: membersOk && !!a.constituted_at },
    { key: "capacity", label: "أهلية الأطراف وصحة اتفاق التحكيم المكتوب", law: "المادتان 7(3) و33(2)(أ)" },
    { key: "public", label: "النزاع مما يجوز فيه التحكيم، والحكم لا يخالف النظام العام في قطر", law: "المادة 33(3)" },
  ];
}
export const checkOk = (k: Check, a: ArbCase) => (k.auto === false ? false : !!a.checklist?.[k.key] || k.auto === true);

/* ---------------- the secretary's tasks, by stage ---------------- */
export type Task = { key: string; stage: string; label: string; auto?: boolean };
export function secretaryTasks(c: Case, a: ArbCase, items: ArbItem[], refCats: string[]): Task[] {
  const ns = sentNotices(items);
  const evs = hearingsOf(c);
  const prelim = evs.find((e) => e.type === "اجتماع تمهيدي");
  const orders = itemsOf(items, "order");
  const subs = itemsOf(items, "submission");
  return [
    { key: "t_request", stage: "request", label: "قيد طلب التحكيم وتاريخ تسلّم المحتكم ضده له", auto: !!a.request_date },
    { key: "t_agreement", stage: "request", label: "حفظ نص اتفاق التحكيم ومستنده", auto: !!a.agreement_text },
    { key: "t_parties", stage: "request", label: "استكمال بيانات الأطراف ومحاميهم وعناوينهم وبريدهم", auto: c.parties.filter((p) => p.side !== 3).length >= 2 && c.parties.filter((p) => p.side !== 3).every((p) => !!(p.email || p.lawyer_email)) },
    { key: "t_poa", stage: "request", label: "استلام سندات تفويض المحامين (المادة 24(6))" },
    { key: "t_conflict", stage: "accept", label: "فحص التعارض في دعاوى المكتب وتوثيق نتيجته", auto: !!a.conflict_checked_at },
    { key: "t_accept", stage: "accept", label: "إرسال قبول المهمة كتابةً مع الإفصاح عن الاستقلال والحياد", auto: !!a.accepted_at && !!a.disclosure_at },
    { key: "t_members", stage: "tribunal", label: "تسجيل أعضاء الهيئة وجهة تعيين كل منهم وقبوله وإفصاحه", auto: a.tribunal_size === 1 || itemsOf(items, "member").length >= a.tribunal_size },
    { key: "t_constituted", stage: "tribunal", label: "إخطار الأطراف بتشكيل الهيئة", auto: !!a.constituted_at && ns.some((n) => n.data.about === "constitution") },
    { key: "t_secretary", stage: "tribunal", label: "إخطار الأطراف بتعيين أمين السر وأخذ موافقتهم", auto: !a.secretary_name || !!a.secretary_consent_at },
    { key: "t_invite", stage: "prelim", label: "دعوة الأطراف إلى الاجتماع التمهيدي وتسجيل الإخطار", auto: !!prelim && coversAll(noticeFor(items, `ev:${prelim.id}`)) },
    { key: "t_prelimMin", stage: "prelim", label: "إعداد محضر الاجتماع التمهيدي وإرساله للأطراف", auto: refCats.includes("محضر اجتماع تمهيدي") },
    { key: "t_po1", stage: "po1", label: "إصدار الأمر الإجرائي رقم 1 وإخطار الأطراف به", auto: orders.length > 0 && coversAll(noticeFor(items, `order:${orders[0]?.id}`)) },
    { key: "t_timetable", stage: "po1", label: "إدخال الجدول الزمني للمذكرات والجلسات", auto: itemsOf(items, "step").length > 0 },
    { key: "t_advance", stage: "po1", label: "طلب مقدّم الأتعاب والمصاريف من الطرفين ومتابعة سداده", auto: itemsOf(items, "advance").length > 0 },
    { key: "t_tor", stage: "tor", label: "إعداد وثيقة المهمة وتوقيعها من الأطراف والهيئة", auto: !!a.tor_signed_at },
    { key: "t_subs", stage: "briefs", label: "تسجيل كل مذكرة وإرسال نسخة منها للطرف الآخر مع مهلة الرد", auto: subs.length > 0 && subs.every((s) => !!s.data.copied && (!!s.d2 || !!s.data.no_reply)) },
    { key: "t_hearNotice", stage: "hearings", label: "إخطار كل الأطراف بكل جلسة قبل موعدها بوقت كافٍ", auto: evs.filter((e) => e.type === "جلسة استماع").length > 0 && evs.filter((e) => e.type === "جلسة استماع").every((e) => coversAll(noticeFor(items, `ev:${e.id}`))) },
    { key: "t_minutes", stage: "hearings", label: "محضر لكل جلسة، ونسخة منه لكل طرف" },
    { key: "t_close", stage: "close", label: "قرار إقفال باب المرافعة وإخطار الأطراف به", auto: !!a.closed_at },
    { key: "t_checklist", stage: "award", label: "مراجعة قائمة التحقق قبل التوقيع على الحكم", auto: awardChecks(c, a, items).every((k) => checkOk(k, a)) },
    { key: "t_sign", stage: "award", label: "توقيع الحكم من أعضاء الهيئة", auto: !!a.award_signed_at },
    { key: "t_deliver", stage: "deliver", label: "تسليم نسخة موقّعة لكل طرف خلال 15 يوماً وتوثيق التسليم", auto: !!a.award_delivered_at },
    { key: "t_ministry", stage: "deliver", label: "إرسال نسخة إلكترونية إلى إدارة شؤون التحكيم بوزارة العدل خلال أسبوعين", auto: !!a.ministry_sent_at },
    { key: "t_archive", stage: "post", label: "أرشفة الملف بعد انقضاء مواعيد التصحيح والبطلان", auto: !!a.archived_at },
  ];
}

/* ---------------- the conflict check ---------------- */
// a loose match on names: ignores «شركة / مؤسسة / ذ.م.م» and the like, Arabic letter variants and spacing
export const normName = (s: string) =>
  s
    .replace(/[إأآا]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/\b(شركه|شركة|مؤسسه|مؤسسة|ذ\.?م\.?م|ش\.?م\.?ق|للمقاولات|للتجاره|العامه|المحدوده|ذات|مسؤوليه)\b/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
export type ConflictHit = { caseId: string; label: string; kind: string; who: string; as: string };
export function findConflicts(names: string[], cases: Case[], selfId?: string): ConflictHit[] {
  const want = names.map(normName).filter((n) => n.length >= 3);
  const hits: ConflictHit[] = [];
  cases.filter((c) => c.id !== selfId).forEach((c) =>
    c.parties.forEach((p) => {
      [[p.name, p.role], [p.lawyer, `محامي ${p.role}`]].forEach(([n, as]) => {
        if (!n) return;
        const k = normName(n);
        if (want.some((w) => k.includes(w) || w.includes(k)))
          hits.push({ caseId: c.id, label: c.case_no ? `${c.case_no} ${c.case_type ?? ""}`.trim() : "دعوى بدون رقم", kind: (c as { kind?: string }).kind === "arbitration" ? "تحكيم" : "خبرة", who: n, as: as ?? "" });
      });
    })
  );
  return hits;
}
