// The arbitration forms (public/forms/arb_*.docx) and the data that fills them, from the file and the office.
// Same mechanism as the expertise forms: every field can still be edited in the preview before the Word file is made.
import type { Case, Ev, Party } from "@/lib/cases";
import { arTime, dayName, OFFICE_PLACE, partyAddr, sideLine, type OfficeInfo } from "@/lib/docs";
import { DOTS } from "@/lib/docx";
import { fmtD, todayStr } from "@/lib/format";
import { countryName, currencyOf } from "@/lib/countries";
import { showRef } from "@/lib/refs";
import { APPOINTED_BY, MEMBER_ROLE, MY_ROLE, SIDE, awardDeadline, hearingsOf, itemsOf, type ArbCase, type ArbItem } from "@/lib/arb";
import type { Filled } from "@/lib/forms";
import { pRole } from "@/lib/parties";

export const ARB_FORM_KINDS: [kind: string, label: string][] = [
  ["arb_accept", "إقرار قبول المهمة والإفصاح"],
  ["arb_notice", "إخطار الأطراف"],
  ["arb_invite", "دعوة لاجتماع تمهيدي"],
  ["arb_prelim", "محضر الاجتماع التمهيدي"],
  ["arb_order", "أمر إجرائي"],
  ["arb_tor", "وثيقة المهمة"],
  ["arb_hearing", "إخطار بموعد جلسة"],
  ["arb_minutes", "محضر جلسة تحكيم"],
  ["arb_advance", "طلب مقدم الأتعاب"],
  ["arb_expert", "قرار تعيين خبير"],
  ["arb_close", "قرار إقفال باب المرافعة"],
  ["arb_award", "حكم تحكيم"],
  ["arb_award_notice", "إخطار بالحكم"],
  ["arb_correction", "قرار تصحيح أو تفسير"],
];

const D = DOTS.slice(0, 18);
const or = (v: string | null | undefined) => (v && String(v).trim() ? String(v) : D);
const lines = (xs: string[]) => (xs.length ? xs : [D]);
const arbNo = (c: Case) => (c.case_no ? `التحكيم رقم ${c.case_no}` : "التحكيم");
const where = (e: Ev | undefined, office: OfficeInfo) => {
  const p = (e?.place ?? "").trim();
  if (!p) return D;
  if (p === OFFICE_PLACE) return office.address ? `مقر هيئة التحكيم الكائن في ${office.address}` : "مقر هيئة التحكيم";
  if (/^https?:\/\//i.test(p) || /zoom|teams|meet\.google|عن بعد|عن بُعد/i.test(p)) return "اجتماع عن بُعد عبر الرابط المرسل للأطراف";
  return p;
};
// the profession alone: a name (or the word «المحكّم») typed into it is dropped, so the letterhead never repeats the name
export const professionOf = (office: { expertName?: string; profession?: string }) => {
  let t = (office.profession ?? "").trim();
  const name = (office.expertName ?? "").trim();
  if (name) t = t.split(name).join(" ");
  t = t.replace(/^\s*(ال)?محك[ّ]?م\s*(\/|:|-|—)?\s*/, "").replace(/\s{2,}/g, " ").replace(/^[\s—\-/:]+|[\s—\-/:]+$/g, "").trim();
  return t;
};
export const arbSignRole = (a: ArbCase) => (a.my_role === "chair" ? "رئيس هيئة التحكيم" : a.my_role === "co" ? "عضو هيئة التحكيم" : a.my_role === "secretary" ? "أمين سر هيئة التحكيم" : "المحكّم");

// the members of the tribunal, as the award must state them (Art. 31(3))
function tribunalLines(a: ArbCase, items: ArbItem[], office: OfficeInfo) {
  const ms = itemsOf(items, "member");
  if (!ms.length) return [`${arbSignRole(a)}: ${office.expertName || D}${professionOf(office) ? " — " + professionOf(office) : ""}`];
  return ms.map((m) => {
    const d = m.data as Record<string, string | undefined>;
    return [
      `${MEMBER_ROLE[m.party ?? ""] ?? "محكّم"}: ${m.title ?? D}`,
      d.nationality ? `الجنسية: ${d.nationality}` : "",
      d.profession ? `الصفة: ${d.profession}` : "",
      d.address ? `العنوان: ${d.address}` : "",
      d.appointed_by ? `عُيّن من: ${APPOINTED_BY[d.appointed_by] ?? d.appointed_by}` : "",
    ].filter(Boolean).join(" — ");
  });
}
const tribunalShort = (a: ArbCase, items: ArbItem[], office: OfficeInfo) => {
  const ms = itemsOf(items, "member");
  if (a.tribunal_size === 1 || !ms.length) return `المحكّم ${office.expertName || D}`;
  const chair = ms.find((m) => m.party === "chair");
  return `هيئة التحكيم${chair ? " برئاسة " + chair.title : ""}`;
};
function partiesFull(c: Case) {
  return c.parties
    .filter((p) => p.side !== 3)
    .sort((a, b) => a.side - b.side || a.sort - b.sort)
    .map((p) => `${pRole(p)}: ${p.name}${p.address ? "، وعنوانه: " + p.address : "، وعنوانه: " + D}${p.lawyer ? "، ويمثله: " + p.lawyer : ""}`);
}

export function arbCommon(c: Case, a: ArbCase, items: ArbItem[], office: OfficeInfo, ref = "", date = todayStr()) {
  const cur = a.currency || currencyOf(office.country)[0];
  const dl = awardDeadline(a, items);
  return {
    LH_OFFICE: office.name || "",
    LH_LINE2: [office.expertName, professionOf(office), office.arbReg ? `رقم القيد في جدول المحكّمين: ${office.arbReg}` : office.reg ? `رقم القيد: ${office.reg}` : ""].filter(Boolean).join(" — "),
    LH_LINE3: [office.address, countryName(office.country), office.phone, office.email].filter(Boolean).join(" — "),
    SIGN: `${arbSignRole(a)} / ${office.expertName || D}`,
    SIGN_ROLE: arbSignRole(a),
    SIGN_NAME: office.expertName || D,
    DATE: fmtD(date),
    REF: ref ? showRef(ref) : "……………",
    ARB_NO: arbNo(c),
    INST: a.arb_type === "institutional" ? `${a.institution ?? "مركز التحكيم"}${a.inst_case_no ? " — رقم القضية لدى المركز: " + a.inst_case_no : ""}` : "تحكيم حر",
    P1: sideLine(c, 1) || D,
    P2: sideLine(c, 2) || D,
    MY_ROLE: MY_ROLE[a.my_role],
    TRIBUNAL: tribunalShort(a, items, office),
    SEAT: or(a.seat),
    LANG: or(a.language),
    LAW: or(a.law),
    RULES: or(a.rules || (a.arb_type === "institutional" ? `قواعد ${a.institution ?? "المركز"}` : "ما يتفق عليه الطرفان، وإلا ما تراه الهيئة مناسباً (المادة 19)")),
    AGREEMENT: or(a.agreement_text),
    AGREEMENT_REF: or(a.agreement_ref),
    SUBJECT: or(a.subject),
    CLAIM: a.claim_amount != null ? `${Number(a.claim_amount).toLocaleString("en-US")} ${cur}` : D,
    AMIABLE: a.amiable ? " وقد فوّض الطرفان الهيئة بالصلح (المادة 28(3))." : "",
    AWARD_TERM: a.award_deadline ? `حتى ${fmtD(a.award_deadline)} كما اتفق الطرفان` : a.award_term_days ? `${a.award_term_days} يوماً من بدء الإجراءات كما اتفق الطرفان` : "خلال شهر من إقفال باب المرافعة، قابل للتمديد شهراً (المادة 31(5))",
    AWARD_DUE: dl.date ? fmtD(dl.date) : D,
    AWARD_DATE: a.award_date ? fmtD(a.award_date) : D,
    CLOSED: a.closed_at ? fmtD(a.closed_at) : D,
    FEES_BASIS: a.arb_type === "institutional" ? `جدول أتعاب ${a.institution ?? "المركز"}` : "ما يُتفق عليه مع الطرفين",
  };
}
const toParty = (p: Party | null, toLawyer = true) => {
  if (!p) return { TO_LINE: "السادة / أطراف التحكيم المحترمين", TO_SUB: "" };
  const x = partyAddr(p, toLawyer && !!p.lawyer);
  return { TO_LINE: `${x.title} / ${x.name} ${x.honor}`, TO_SUB: x.agent || `${pRole(p)} في التحكيم` };
};

type Ctx = { c: Case; a: ArbCase; items: ArbItem[]; office: OfficeInfo };
export type ArbDocOpts = {
  party?: Party | null; // the addressee (null = all parties / the institution)
  ev?: Ev;
  order?: ArbItem;
  advance?: ArbItem;
  expert?: ArbItem;
  post?: ArbItem;
  subject?: string;
  body?: string[];
  disclosure?: string[];
};

export function arbForm(kind: string, x: Ctx, ref: string, o: ArbDocOpts = {}): Filled {
  const { c, a, items, office } = x;
  const base = { ...arbCommon(c, a, items, office, ref), ...toParty(o.party ?? null) };
  const evVars = (e?: Ev) => ({
    DAY: e?.date ? dayName(e.date) : D,
    EV_DATE: e?.date ? fmtD(e.date) : D,
    TIME: or(arTime(e?.time)),
    PLACE: where(e, office),
    EV_TYPE: e?.type ?? "جلسة الاستماع",
  });
  switch (kind) {
    case "arb_accept":
      return { kind, vars: base, lists: { DISCLOSURE: o.disclosure?.length ? o.disclosure : [a.disclosure_note?.trim() || "لا توجد لديّ أي علاقة أو مصلحة أو ظرف يتعلق بالأطراف أو وكلائهم أو بموضوع النزاع يمكن أن يثير شكوكاً حول استقلالي أو حيادي."] } };
    case "arb_notice":
      return { kind, vars: { ...base, SUBJECT: o.subject || "إخطار" }, lists: { BODY: lines(o.body ?? []) } };
    case "arb_invite":
      return {
        kind,
        vars: { ...base, ...evVars(o.ev) },
        lists: {
          AGENDA: [
            "اتفاق التحكيم واختصاص الهيئة، وأي دفع بعدم الاختصاص (المادة 16(2)).",
            "مقر التحكيم ولغته والقانون الواجب التطبيق والقواعد الإجرائية.",
            "طريقة الإخطارات والمراسلات وعناوين الأطراف ووكلائهم المعتمدة.",
            "الجدول الزمني لتقديم بيان الدعوى والدفاع والردود والجلسات.",
            "الشهود والخبراء والمستندات، والحاجة إلى معاينة أو خبير تعيّنه الهيئة.",
            "مقدّم الأتعاب والمصاريف وطريقة سداده.",
            "وثيقة المهمة، ومهلة إصدار الحكم.",
          ],
        },
      };
    case "arb_prelim":
      return { kind, vars: { ...base, ...evVars(o.ev) }, lists: {} };
    case "arb_order": {
      const ord = o.order;
      const steps = itemsOf(items, "step").filter((s) => s.d1).sort((p, q) => p.d1!.localeCompare(q.d1!));
      const prior = itemsOf(items, "order").filter((x) => ord && x.created_at < ord.created_at).length;
      return {
        kind,
        vars: { ...base, PO_NO: String((ord?.data.no as string | number | undefined) ?? prior + 1), AFTER: prior ? "، وعلى الأوامر الإجرائية السابقة" : "، وعلى ما دار في الاجتماع التمهيدي" },
        lists: {
          ORDERS: lines(String(ord?.data.body ?? "").split("\n").map((l) => l.trim()).filter(Boolean)),
          TIMETABLE: lines(steps.map((s) => `${fmtD(s.d1!)} — ${s.title ?? ""}${s.party ? " (" + (SIDE[s.party] ?? s.party) + ")" : ""}`)),
        },
      };
    }
    case "arb_tor":
      return { kind, vars: base, lists: { PARTIES_FULL: lines(partiesFull(c)), TRIBUNAL_FULL: tribunalLines(a, items, office) } };
    case "arb_hearing":
      return { kind, vars: { ...base, ...evVars(o.ev), PURPOSE: or(o.ev?.note || (o.ev?.type === "معاينة" ? "إجراء المعاينة" : "سماع أقوال الطرفين ومرافعتهما ومناقشة الأدلة")) }, lists: {} };
    case "arb_minutes": {
      const same = hearingsOf(c).filter((e) => e.type === o.ev?.type).sort((p, q) => (p.date + (p.time ?? "")).localeCompare(q.date + (q.time ?? "")));
      const n = o.ev ? same.findIndex((e) => e.id === o.ev!.id) + 1 : 0;
      const ns = itemsOf(items, "notice").filter((x) => o.ev && x.data.about === `ev:${o.ev.id}`).map((x) => x.d1!).filter(Boolean).sort();
      return { kind, vars: { ...base, ...evVars(o.ev), MEET_NO: n > 0 ? String(n) : D, NOTIFIED: ns.length ? fmtD(ns[0]) : D }, lists: {} };
    }
    case "arb_advance": {
      const ad = o.advance;
      const cur = a.currency || currencyOf(office.country)[0];
      const p = ad?.party === "claimant" ? c.parties.find((q) => q.side === 1) : ad?.party === "respondent" ? c.parties.find((q) => q.side === 2) : null;
      return {
        kind,
        vars: { ...base, ...toParty(p ?? null), PAYER: ad?.party ? SIDE[ad.party] ?? D : "كل طرف", AMOUNT: ad?.data.amount ? `${Number(ad.data.amount).toLocaleString("en-US")} ${cur}` : D, DUE: ad?.d2 ? fmtD(ad.d2) : D, PAY_HOW: or(ad?.data.how as string) },
        lists: {},
      };
    }
    case "arb_expert": {
      const ex = o.expert;
      return { kind, vars: { ...base, EXPERT: or(ex?.title), DUE: ex?.d2 ? fmtD(ex.d2) : D, EXPERT_FEES: or(ex?.data.fees as string) }, lists: { MANDATE: lines(String(ex?.data.mandate ?? "").split("\n").map((l) => l.trim()).filter(Boolean)) } };
    }
    case "arb_close":
      return { kind, vars: base, lists: {} };
    case "arb_award": {
      const proc: string[] = [];
      if (a.request_date) proc.push(`بدأت إجراءات التحكيم بتسلّم المحتكم ضده طلب التحكيم بتاريخ ${fmtD(a.request_date)} (المادة 21).`);
      if (a.constituted_at) proc.push(`شُكّلت هيئة التحكيم بتاريخ ${fmtD(a.constituted_at)}.`);
      hearingsOf(c).filter((e) => e.type !== "مداولة").sort((p, q) => p.date.localeCompare(q.date)).forEach((e) => proc.push(`${e.type} بتاريخ ${fmtD(e.date)}، بعد إخطار الطرفين.`));
      itemsOf(items, "order").forEach((x) => proc.push(`صدر الأمر الإجرائي رقم ${x.data.no ?? ""}${x.d1 ? " بتاريخ " + fmtD(x.d1) : ""}${x.title ? ": " + x.title : ""}.`));
      itemsOf(items, "submission").sort((p, q) => (p.d1 ?? "").localeCompare(q.d1 ?? "")).forEach((x) => proc.push(`قدّم ${SIDE[x.party ?? ""] ?? "طرف"} ${x.title ?? "مذكرة"}${x.d1 ? " بتاريخ " + fmtD(x.d1) : ""}.`));
      itemsOf(items, "expert").forEach((x) => proc.push(`عيّنت الهيئة الخبير ${x.title ?? ""}${x.done_at ? "، وأودع تقريره بتاريخ " + fmtD(x.done_at) : ""}.`));
      if (a.closed_at) proc.push(`أُقفل باب المرافعة بتاريخ ${fmtD(a.closed_at)}.`);
      return { kind, vars: { ...base, DATE: a.award_date ? fmtD(a.award_date) : fmtD(todayStr()) }, lists: { PARTIES_FULL: lines(partiesFull(c)), TRIBUNAL_FULL: tribunalLines(a, items, office), PROC: lines(proc) } };
    }
    case "arb_award_notice":
      return { kind, vars: base, lists: {} };
    case "arb_correction": {
      const p = o.post;
      const title = p?.title === "interpretation" ? "قرار تفسير حكم التحكيم" : p?.title === "additional" ? "حكم تحكيم إضافي" : "قرار تصحيح حكم التحكيم";
      return { kind, vars: { ...base, DECISION_TITLE: title, REQUEST_LINE: p ? `الطلب المقدّم من ${SIDE[p.party ?? ""] ?? "أحد الطرفين"}${p.d1 ? " بتاريخ " + fmtD(p.d1) : ""}` : "ما لاحظته الهيئة من تلقاء نفسها" }, lists: {} };
    }
  }
  return { kind, vars: base, lists: {} };
}
