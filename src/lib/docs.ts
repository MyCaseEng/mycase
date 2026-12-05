// Documents, letters and mission procedures, ported from the prototype. Pure functions (no I/O).
import type { Case, Ev, Party, QLetter } from "@/lib/cases";
import type { Ref } from "@/lib/refs";
import { caseRef, fmtD, isOrg, normCaseNo, normRole, roleSide, todayStr } from "@/lib/format";
import { signLine } from "@/lib/specialties";
import { groupOf, groupsOf, pRole, rolesOf } from "@/lib/parties";
import { normName } from "@/lib/contacts";

export const AR_DAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export const dayName = (d: string) => AR_DAYS[new Date(d + "T00:00:00Z").getUTCDay()];
export const OFFICE_PLACE = "مقر مكتب الخبير";
export const ARB_OFFICE_PLACE = "مقر المكتب"; // the tribunal meets at the arbitrator's office
const Q_DAYS: Record<number, string> = { 1: "يوم واحد", 2: "يومين", 3: "ثلاثة أيام", 4: "أربعة أيام", 5: "خمسة أيام", 6: "ستة أيام", 7: "سبعة أيام", 8: "ثمانية أيام", 9: "تسعة أيام", 10: "عشرة أيام", 14: "أربعة عشر يوماً", 15: "خمسة عشر يوماً" };
export const qDaysTxt = (n: number) => Q_DAYS[n] || `${n} يومًا`;

export function arTime(t?: string | null) {
  if (!t || !/^\d{1,2}:\d{2}/.test(t)) return "";
  const [h, m] = t.split(":").map(Number);
  const per = h < 12 ? "صباحاً" : h < 14 ? "ظهراً" : h < 17 ? "عصراً" : "مساءً";
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${per}`;
}
const lilRole = (r: string) => {
  r = normRole(r);
  return r.startsWith("ال") ? "لل" + r.slice(2) : "لـ" + r;
};
const joinAr = (a: string[]) => (a.length <= 1 ? a[0] ?? "" : a.slice(0, -1).join("، ") + " و" + a.at(-1));
const isFem = (r: string) => /ة$|ة\s/.test(normRole(r)) || /^(المدعية|المستأنفة|الطاعنة|المحتكمة)/.test(normRole(r));

export const sideOfCase = (c: Case, s: 1 | 2 | 3) => c.parties.filter((p) => p.side === s).sort((a, b) => a.sort - b.sort);
export const sideLabel = (c: Case, s: 1 | 2) => {
  const p = sideOfCase(c, s)[0];
  return p ? pRole(p) : s === 1 ? "الطرف الأول" : "الطرف الثاني";
};
export function sideLine(c: Case, s: 1 | 2) {
  const g = new Map<string, string[]>();
  sideOfCase(c, s).forEach((p) => g.set(pRole(p), [...(g.get(pRole(p)) ?? []), p.name]));
  return [...g.entries()].map(([r, ns]) => `${r} : ${ns.join(" ، ")}`).join(" / ");
}
export const invitedOf = (c: Case, e: Ev) =>
  e.invited === "1" || e.invited === "2" ? c.parties.filter((p) => String(p.side) === e.invited) : c.parties;

// Addressing: «السادة / ... المحترمين» for companies, law offices and authorities.
// lines: the whole greeting when several are addressed together (one per line)
export type Addr = { title: string; name: string; honor: string; agent: string; lines?: string };
// The name wins over the saved type: a party called "... للتجارة والمقاولات" is a company even if saved as a person.
function kindOf(p: { name: string; kind?: string | null }) {
  if (isOrg(p.name) || p.kind === "شركة" || p.kind === "جهة حكومية") return "شركة";
  return p.kind === "امرأة" ? "امرأة" : "رجل";
}
const T: Record<string, [string, string, string]> = { شركة: ["السادة", "المحترمين", "وكلاء"], امرأة: ["السيدة", "المحترمة", "وكيلة"], رجل: ["السيد", "المحترم", "وكيل"] };
export function partyAddr(p: Party, toLawyer: boolean): Addr {
  if (toLawyer && p.lawyer) {
    const t = T[kindOf({ name: p.lawyer })];
    return { title: t[0], name: p.lawyer, honor: t[1], agent: `${t[2]} ${pRole(p)} ${p.name}` };
  }
  const t = T[kindOf(p)];
  return { title: t[0], name: p.name, honor: t[1], agent: "" };
}
// Parties addressed together (one lawyer for several, or one party acting for others): one email, greeting each.
// how: per party — "party" (the party itself), "lawyer" (its agent only), "both".
export type Reach = "party" | "lawyer" | "both";
export function groupAddr(ps: Party[], how: (p: Party) => Reach | null = () => "both"): Addr {
  const on = ps.filter((p) => how(p));
  if (!on.length) return { title: "السادة", name: "الأطراف", honor: "المحترمين", agent: "" };
  const lines: string[] = [];
  // the parties themselves; one acting for others says so
  on.filter((p) => how(p) !== "lawyer" || !p.lawyer).forEach((p) => {
    const t = T[kindOf(p)];
    const repFor = ps.filter((x) => x.rep_by === p.id);
    const as = kindOf(p) === "رجل" ? "بصفته" : "بصفتها";
    lines.push(`${t[0]} / ${p.name} ${t[1]}` + (repFor.length ? `
${as} عن نفسه${kindOf(p) === "رجل" ? "" : "ا"} وبالوكالة عن ${rolesOf(repFor)}` : ""));
  });
  // the lawyers: one line each, naming every party it acts for
  const byLawyer = new Map<string, Party[]>();
  on.filter((p) => how(p) !== "party" && p.lawyer).forEach((p) => {
    const k = normName(p.lawyer!);
    byLawyer.set(k, [...(byLawyer.get(k) ?? []), p]);
  });
  byLawyer.forEach((g) => {
    const t = T[kindOf({ name: g[0].lawyer! })];
    lines.push(`${t[0]} / ${g[0].lawyer} ${t[1]}
${t[2]} ${rolesOf(g)}`);
  });
  // the main addressee, for a letter's single «إلى» line: the shared lawyer, else the one acting for the others
  const lawyers = [...byLawyer.values()];
  const rep = ps.find((p) => ps.some((x) => x.rep_by === p.id));
  let main: Addr;
  if (lawyers.length === 1 && lawyers[0].length === ps.length && ps.length > 1) {
    const g = lawyers[0];
    const t = T[kindOf({ name: g[0].lawyer! })];
    main = { title: t[0], name: g[0].lawyer!, honor: t[1], agent: `${t[2]} ${rolesOf(g)}` };
  } else if (rep) {
    const t = T[kindOf(rep)];
    main = { title: t[0], name: rep.name, honor: t[1], agent: `${kindOf(rep) === "رجل" ? "بصفته عن نفسه" : "بصفتها عن نفسها"} وبالوكالة عن ${rolesOf(ps.filter((x) => x.rep_by === rep.id))}` };
  } else main = partyAddr(on[0], how(on[0]) === "lawyer");
  return { ...main, lines: lines.join("\n") };
}
export function courtAddr(c: Case): Addr {
  return {
    title: "السادة",
    name: c.authority || "المحكمة",
    honor: "المحترمين",
    agent: [c.circuit ? `عناية: ${c.circuit}` : "", c.judge ? `القاضي: ${c.judge}` : ""].filter(Boolean).join(" — "),
  };
}

/* ---------------- mission procedures ---------------- */
export type ProcRow = { id: string; auto_key: string | null; date: string | null; body: string | null; hidden: boolean; att: string | null };
export type ProcLine = { key: string; id?: string; date: string; ord: number; text: string; att?: string; grp?: string; side?: number; auto: boolean; edited?: boolean; man?: boolean; n?: number };

export function procAuto(c: Case, letters: QLetter[]): ProcLine[] {
  const t = todayStr();
  const L: ProcLine[] = [];
  const party = (id: string | null) => c.parties.find((p) => p.id === id);
  const role = (p?: Party) => (p ? pRole(p) : "");
  const assign = c.prelim_date || c.received;
  if (assign)
    L.push({ key: "assign", date: assign, ord: 0, auto: true, grp: "0", att: "الحكم",
      text: "تم تكليفنا بالمأمورية من المحكمة الموقرة، وتم الاطلاع على الحكم التمهيدي وملف وأوراق الدعوى وما قدم فيها من مستندات" });
  const sentBy = new Map<string, Party[]>();
  // the letters to the parties (appointment emails and reminders have their own lines)
  letters.filter((l) => l.kind !== "event" && l.kind !== "reminder").forEach((l) => {
    const d = (l.sent_at ?? "").slice(0, 10) || l.letter_date;
    const p = party(l.party_id);
    if (d && p) sentBy.set(d, [...(sentBy.get(d) ?? []), p]);
  });
  // a written reminder after the reply time passed, and — when its last time passed too — that no reply came
  letters.filter((l) => l.kind === "reminder" && l.body?.startsWith("ref:")).forEach((rm) => {
    const orig = letters.find((x) => x.id === rm.body!.slice(4));
    const p = party(rm.party_id);
    const r = role(p);
    const d = (rm.sent_at ?? "").slice(0, 10) || rm.letter_date;
    if (!orig || !p) return;
    const od = fmtD((orig.sent_at ?? "").slice(0, 10) || orig.letter_date);
    L.push({ key: `remind|${rm.id}`, date: d, ord: 3, auto: true,
      text: `قام الخبير بتذكير ${r} كتابياً بالرد على خطابه المؤرخ ${od}، ومنحه مهلة أخيرة${rm.due ? " حتى " + fmtD(rm.due) : ""}` });
    if (rm.due && rm.due < t && !orig.reply_date)
      L.push({ key: `noreply|${rm.id}`, date: rm.due, ord: 3, auto: true,
        text: `انقضت المهلة الأخيرة دون أن ${isFem(r) ? "تزودنا" : "يزودنا"} ${r} بالرد على خطاب الخبير المؤرخ ${od} رغم تذكيره، وعليه باشر الخبير أعماله بناءً على المستندات المتوفرة` });
  });
  sentBy.forEach((ps, d) =>
    L.push({ key: `qsent|${d}`, date: d, ord: 1, auto: true,
      text: `قام الخبير بالتواصل مع ${joinAr([...new Set(ps.map(role))])} وتم إرسال الاستفسارات الخاصة بموضوع النزاع وتم طلب المستندات المؤيدة` })
  );
  // the day an appointment was set (its creation date) → "تم تحديد موعد …"
  const schBy = new Map<string, Ev[]>();
  c.events.filter((e) => e.type !== "جلسة").forEach((e) => {
    const d = ((e as Ev & { created_at?: string }).created_at ?? "").slice(0, 10);
    if (d) schBy.set(d, [...(schBy.get(d) ?? []), e]);
  });
  schBy.forEach((es, d) => {
    const parts = es.map((e) => {
      if (e.type === "معاينة") return `تم تحديد موعد المعاينة في تاريخ ${fmtD(e.date)}`;
      const rs = [...new Set(invitedOf(c, e).map(role).filter(Boolean))];
      return `تم تحديد موعد الاجتماع${e.invited !== "all" && rs.length ? " مع " + joinAr(rs) : ""} في تاريخ ${fmtD(e.date)}`;
    });
    L.push({ key: `sched|${d}`, date: d, ord: 2, auto: true, text: "قام الخبير بالتواصل مع طرفي الدعوى، و" + parts.join(" و") });
  });
  letters.forEach((l) => {
    if (!l.reply_date) return;
    const p = party(l.party_id);
    const r = role(p);
    const part = l.reply_type === "partial";
    L.push({ key: `reply|${l.id}`, date: l.reply_date, ord: 3, auto: true,
      text: `${isFem(r) ? "قامت" : "قام"} ${r} بتزويدنا ${part ? "بمذكرة رد جزئي" : "بمذكرة الرد"} على استفسارات الخبير مرفقة بالمستندات`,
      att: `مذكرة رد ${r}`, grp: `${p ? roleSide(p.role) : 3}.1.${r}`, side: p ? roleSide(p.role) : 3 });
  });
  c.events
    .filter((e) => e.type !== "جلسة" && e.date <= t)
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((e) => {
      if (e.type === "معاينة") {
        L.push({ key: `insp|${e.id}`, date: e.date, ord: 5, auto: true, text: "قام الخبير بإجراء المعاينة بحضور الطرفين", att: "محضر المعاينة", grp: "8" });
        return;
      }
      if (e.invited === "1" || e.invited === "2")
        invitedOf(c, e).forEach((p) => {
          const r = role(p);
          L.push({ key: `meet|${e.id}|${p.id}`, date: e.date, ord: 4, auto: true, text: `قام الخبير بالاجتماع مع ${r}`, att: `محضر الاجتماع مع ${r}`, grp: `${p.side}.2.${r}`, side: p.side });
        });
      else L.push({ key: `meet|${e.id}`, date: e.date, ord: 4, auto: true, text: "قام الخبير بالاجتماع مع الأطراف", att: "محضر الاجتماع", grp: "7" });
    });
  return L;
}

// nums: document numbers from the bundle index (حافظة المستندات), when the case has one
export function procList(c: Case & { proc_num?: string }, letters: QLetter[], rows: ProcRow[], nums?: Map<string, number>) {
  const over = new Map(rows.filter((r) => r.auto_key).map((r) => [r.auto_key!, r]));
  const auto = procAuto(c, letters).map((x) => {
    const o = over.get(x.key);
    return { ...x, text: o?.body ?? x.text, edited: o?.body != null, hidden: !!o?.hidden };
  });
  const man = rows
    .filter((r) => !r.auto_key)
    .map((r) => ({ key: `man|${r.id}`, id: r.id, date: r.date ?? "", ord: 6, text: r.body ?? "", att: r.att ?? "", grp: "9", auto: false, man: true, hidden: r.hidden }));
  const all = [...auto, ...man].sort((a, b) => a.date.localeCompare(b.date) || a.ord - b.ord);
  const vis = all.filter((x) => !x.hidden);
  const hid = all.filter((x) => x.hidden);
  const withAtt = vis.filter((x) => x.att);
  const order = (c.proc_num ?? "party") === "party"
    ? withAtt.slice().sort((a, b) => (a.grp ?? "9").localeCompare(b.grp ?? "9") || a.date.localeCompare(b.date))
    : withAtt;
  order.forEach((x, i) => ((x as ProcLine).n = i + 1));
  if (nums?.size) withAtt.forEach((x) => ((x as ProcLine).n = nums.get(x.key)));
  return { vis: vis as ProcLine[], hid: hid as ProcLine[] };
}
export const procLine = (x: ProcLine) => `في تاريخ ${fmtD(x.date)} ${x.text}${x.att ? `، مرفق ${x.att}${x.n ? ` - مستند رقم ${x.n}` : ""}` : ""}.`;
export function procAttsBySide(vis: ProcLine[]) {
  const s1: string[] = [], s2: string[] = [];
  vis.filter((x) => x.att && x.side).forEach((x) => (x.side === 1 ? s1 : s2).push(`${x.att}${x.n ? ` - مستند رقم ${x.n}` : ""}`));
  return { s1, s2 };
}

/* ---------------- letters to the court ---------------- */
export type LetterKey = "start" | "postpone" | "deposit" | "both";
// court letters: the wording lives in the standard forms (src/lib/forms.ts); here only the name and the register category
export const LETTERS: Record<LetterKey, { label: string; cat: string }> = {
  start: { label: "إخطار الأطراف ببدء المأمورية", cat: "إخطار بدء المأمورية" },
  postpone: { label: "طلب تأجيل موعد إيداع تقرير الخبرة", cat: "طلب تأجيل" },
  deposit: { label: "طلب إعادة تقدير الأمانة", cat: "طلب إعادة تقدير الأمانة" },
  both: { label: "طلب تأجيل الإيداع وإعادة تقدير الأمانة", cat: "طلب تأجيل وإعادة تقدير الأمانة" },
};

/* ---------------- the "مستندات ونماذج الخبير" list ---------------- */
export type DocItem = {
  key: string;
  kind: "letter" | "start" | "q" | "qsetup" | "meet" | "insp" | "receipt" | "handover" | "report";
  label: string;
  sub: string;
  letter?: LetterKey;
  qLetter?: QLetter;
  party?: Party;
  parties?: Party[];
  ev?: Ev;
  stub?: boolean;
  ref?: Ref;
  category?: string;
};

export function caseDocs(c: Case, letters: QLetter[], refs: Ref[]): DocItem[] {
  const L: DocItem[] = [];
  const live = refs.filter((r) => r.status !== "ملغى");
  const latest = (cat: string) => live.filter((r) => r.category === cat).sort((a, b) => b.issued_at.localeCompare(a.issued_at))[0];
  const lt = (k: LetterKey) => {
    const x = LETTERS[k];
    const r = latest(x.cat);
    L.push({ key: `letter-${k}`, kind: "letter", letter: k, label: x.label, sub: r ? `آخر كتاب ${fmtD(r.issued_at)}` : "كتاب للمحكمة", ref: r, category: x.cat });
  };
  const main = [...sideOfCase(c, 1), ...sideOfCase(c, 2)];
  // 01: one notice per addressee that the mission has started (parties addressed together get one)
  const heads = groupsOf(main, [1, 2]);
  heads.forEach((g) => {
    const p = g[0];
    const who = g.length > 1 ? rolesOf(g) : pRole(p);
    const names = g.map((x) => x.name).join("، ");
    L.push({ key: `start-${p.id}`, kind: "start", party: p, label: `إخطار ${lilRole(who)} ببدء المأمورية`, sub: names, ref: live.find((r) => r.category === "إخطار بدء المأمورية" && (r.title ?? "").includes(p.name)), category: "إخطار بدء المأمورية" });
  });
  // 02: one questions letter per addressee, prepared here (template questions, or those of its last letter);
  // it is sent from «المراسلات الإجرائية»
  heads.forEach((g) => {
    const p = g[0];
    const who = g.length > 1 ? rolesOf(g) : pRole(p);
    const last = letters.filter((l) => l.party_id === p.id && (!l.kind || l.kind === "questions")).slice(-1)[0];
    const r = live.filter((x) => x.category === "أسئلة واستفسارات" && (x.title ?? "").includes(p.name)).sort((a, b) => b.issued_at.localeCompare(a.issued_at))[0];
    L.push({ key: `q-${p.id}`, kind: "q", qLetter: last, party: p, label: `أسئلة واستفسارات الخبير ${lilRole(who)}`, sub: r ? `${fmtD(r.issued_at)} · ${g.map((x) => x.name).join("، ")}` : g.map((x) => x.name).join("، "), ref: r, category: "أسئلة واستفسارات" });
  });
  const evs = c.events.filter((e) => e.type !== "جلسة").sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  const metWith = new Set<string>();
  const refFor = (cat: string, evId: string | null, partyName?: string) =>
    live.find((r) => r.category === cat && (evId ? r.event_id === evId : !r.event_id) && (!partyName || (r.title ?? "").includes(partyName)));
  evs.filter((e) => e.type === "اجتماع").forEach((e) => {
    const inv = invitedOf(c, e);
    if (e.invited === "1" || e.invited === "2")
      inv.forEach((p) => {
        metWith.add(p.id);
        L.push({ key: `meet-${e.id}-${p.id}`, kind: "meet", ev: e, party: p, label: `محضر الاجتماع مع ${pRole(p)}`, sub: `${fmtD(e.date)} · ${p.name}`, ref: refFor("محضر اجتماع", e.id, p.name), category: "محضر اجتماع" });
      });
    else {
      inv.forEach((p) => metWith.add(p.id));
      L.push({ key: `meet-${e.id}`, kind: "meet", ev: e, parties: inv, label: "محضر الاجتماع مع الأطراف", sub: fmtD(e.date), ref: refFor("محضر اجتماع", e.id), category: "محضر اجتماع" });
    }
  });
  main.filter((p) => !metWith.has(p.id)).forEach((p) =>
    L.push({ key: `stub-m-${p.id}`, kind: "meet", party: p, stub: true, label: `محضر الاجتماع مع ${pRole(p)}`, sub: `لم يُحدَّد موعد · ${p.name}`, ref: refFor("محضر اجتماع", null, p.name), category: "محضر اجتماع" })
  );
  const insps = evs.filter((e) => e.type === "معاينة");
  insps.forEach((e) => L.push({ key: `insp-${e.id}`, kind: "insp", ev: e, label: "محضر المعاينة", sub: fmtD(e.date) + (e.place ? ` · ${e.place}` : ""), ref: refFor("محضر معاينة", e.id), category: "محضر معاينة" }));
  if (!insps.length) L.push({ key: "stub-i", kind: "insp", stub: true, label: "محضر المعاينة", sub: "لم يُحدَّد موعد", ref: refFor("محضر معاينة", null), category: "محضر معاينة" });
  L.push({ key: "receipt", kind: "receipt", label: "محضر استلام مستندات", sub: "من أحد الأطراف", category: "محضر استلام مستندات" });
  L.push({ key: "handover", kind: "handover", label: "محضر تسليم مستندات", sub: "إعادة الأصول أو تسليم مستندات", category: "محضر تسليم مستندات" });
  const repCat = c.supplementary ? "تقرير تكميلي" : "تقرير خبرة";
  L.push({ key: "report", kind: "report", label: "تقرير الخبرة", sub: c.report_date ? `سُلّم ${fmtD(c.report_date)}` : "للمحكمة", ref: latest(repCat), category: repCat });
  lt("postpone");
  lt("deposit");
  lt("both");
  return L;
}

/* ---------------- template variables for each document ---------------- */
// the office as printed on documents (letterhead, signature, currency)
export type OfficeInfo = { expertName: string; address: string; mapUrl?: string; name?: string; country?: string; specialty?: string; reg?: string; phone?: string; email?: string; arbReg?: string; profession?: string; activities?: string[] };

export function qLetterVars(c: Case, l: QLetter, ref: string, office: OfficeInfo) {
  const p = c.parties.find((x) => x.id === l.party_id);
  const g = p ? groupOf(c.parties, p) : [];
  const a = p ? (g.length > 1 ? groupAddr(g) : partyAddr(p, l.send_to === "lawyer")) : { title: "السادة", name: l.addressee ?? "", honor: "المحترمين", agent: "" };
  return {
    vars: { DATE: fmtD(l.letter_date), REF: ref || "……………", TITLE: a.title, NAME: a.name, HONOR: a.honor, AGENT: a.agent, CASE_NO: caseRef(c), DAYS: qDaysTxt(l.days), EXPERT: office.expertName },
    lists: { Q: l.questions },
    addr: a,
  };
}

// The email that goes with a letter to a party: a short covering text, one per kind of letter — the questions,
// items or text themselves are in the attached letter, never repeated in the email — then the attachments list.
export function corrMailText(c: Case, l: QLetter, label: string, office: OfficeInfo, addr: Addr, attLines: string[], orig?: QLetter) {
  const from = c.authority ? ` من ${c.authority}` : "";
  const period = `خلال ${qDaysTxt(l.days)} من تاريخه${l.due ? ` (أي في موعد أقصاه ${dayName(l.due)} ${fmtD(l.due)})` : ""}`;
  const reply = l.needs_reply !== false;
  const kind = l.kind ?? "questions";
  const lead =
    kind === "reminder" && orig
      ? `إلحاقاً بخطابنا (${orig.kind === "other" ? orig.title || "مراسلة" : orig.kind === "start" ? "إخطار بدء المأمورية" : orig.kind === "docs_request" ? "طلب مستندات إضافية" : orig.kind === "clarify" ? "طلب توضيحات" : "أسئلة واستفسارات الخبير"}) المرسل إليكم بتاريخ ${fmtD((orig.sent_at ?? "").slice(0, 10) || orig.letter_date)}، والذي انتهت مهلة الرد عليه${orig.due ? ` في ${fmtD(orig.due)}` : ""} دون أن يردنا ردكم حتى تاريخه، نذكّركم بضرورة موافاتنا بالرد ${period}.\n\nوفي حال انقضاء هذه المهلة دون رد، سيباشر الخبير أعماله بناءً على المستندات المتوفرة لديه، ويُثبت ذلك في تقريره.`
      : kind === "questions"
      ? `في إطار المأمورية المسندة إلينا${from} في الدعوى المذكورة أعلاه، نرجو منكم تزويدنا بالرد على الأسئلة والاستفسارات المرفقة ${period}، مع إرفاق المستندات اللازمة.`
      : kind === "start"
        ? `نفيدكم بأنه ورد إلينا تكليف${from} بمباشرة أعمال الخبرة في الدعوى المذكورة أعلاه، ونرفق لكم خطاب الإخطار ببدء المأمورية، ونرجو موافاتنا بما ورد فيه ${period}.`
        : kind === "docs_request"
          ? `في إطار المأمورية المسندة إلينا${from} في الدعوى المذكورة أعلاه، نرجو منكم تزويدنا بالمستندات المبينة في الخطاب المرفق ${period}.`
          : kind === "clarify"
            ? `في إطار المأمورية المسندة إلينا${from} في الدعوى المذكورة أعلاه، نرجو منكم موافاتنا بالتوضيحات المبينة في الخطاب المرفق ${period}.`
            : kind === "minutes"
              ? `نرفق لكم طيه نسخة من المحضر في الدعوى المذكورة أعلاه، للاطلاع والعلم.`
              : `نرفق لكم طيه ${label} في الدعوى المذكورة أعلاه${reply ? `، ونرجو الرد ${period}` : ""}.`;
  return [
    ...(addr.lines ? [addr.lines] : [`${addr.title} / ${addr.name}          ${addr.honor}`, addr.agent]),
    "",
    "تحية طيبة وبعد،",
    "",
    `الموضوع: ${label} في الدعوى ${caseRef(c)}`,
    "",
    lead,
    "",
    ...attLines,
    "",
    "وتفضلوا بقبول فائق التقدير والاحترام،",
    signLine(office.specialty, office.expertName),
  ]
    .join("\n")
    .replace(/\n\n\n+/g, "\n\n");
}

// one line per attachment, in the office's wording: «مرفق: خطاب … رقم …», «مرفق نسخة من الحكم التمهيدي».
export function attachmentLines(files: { key: string; name: string; on: boolean }[], label: string, ref: string) {
  const out: string[] = [];
  const letter = files.some((f) => f.on && (f.key === "word" || f.key === "signed"));
  if (letter) out.push(`مرفق: خطاب ${label}${ref ? " رقم " + ref : ""}.`);
  for (const f of files) {
    if (!f.on || f.key === "word" || f.key === "signed") continue;
    out.push(f.key === "judgment" ? "مرفق نسخة من الحكم التمهيدي." : `مرفق نسخة من ${f.name.replace(/\.pdf$/i, "")}.`);
  }
  return out;
}

export const TEMPLATE_KINDS: [string, string][] = [
  ["questions", "خطاب أسئلة واستفسارات الخبير"],
  ["letter", "كتاب إلى المحكمة (إشعار مباشرة، تأجيل، أمانة)"],
  ["meeting", "محضر اجتماع"],
  ["inspection", "محضر معاينة"],
  ["report", "تقرير الخبرة"],
];

/* ---------------- appointment emails (meetings and inspections) ---------------- */
// Neutral wording for every office. {المخاطب} becomes «السادة / ... المحترمين» lines for the invited parties.
export const EV_TPL: Record<"اجتماع" | "معاينة", { subject: string; body: string }> = {
  اجتماع: {
    subject: "موعد الإجتماع في الدعوى رقم {رقم_الدعوى} {نوع_الدعوى}",
    body: "{المخاطب}\nتحية طيبة وبعد،\n\nالموضوع: موعد الإجتماع في الدعوى رقم {رقم_الدعوى} {نوع_الدعوى}\n\nبناءً على الحكم الصادر بندبنا خبيراً في الدعوى {رقم_الدعوى} {نوع_الدعوى} المقامة بين :\n\n{أطراف_الدعوى}\n\nنود أن نعلمكم أنه تم تحديد موعد الإجتماع معكم يوم {اليوم} الموافق لـ {التاريخ} على الساعة {الساعة}، وسيكون الإجتماع في {المكان}، ونطلب منكم حضوركم أو من تفوضونه للحضور نيابة عنكم مع تزويدنا بكتاب التفويض.\n{رابط_الموقع}\n{ملاحظة}\n\nوتفضلوا بقبول فائق الاحترام والتقدير،\n{اسم_الخبير}",
  },
  معاينة: {
    subject: "موعد المعاينة في الدعوى رقم {رقم_الدعوى} {نوع_الدعوى}",
    body: "{المخاطب}\nتحية طيبة وبعد،\n\nالموضوع: موعد المعاينة في الدعوى رقم {رقم_الدعوى} {نوع_الدعوى}\n\nبناءً على الحكم الصادر بندبنا خبيراً في الدعوى {رقم_الدعوى} {نوع_الدعوى} المقامة بين :\n\n{أطراف_الدعوى}\n\nنود أن نعلمكم أنه تم تحديد موعد المعاينة يوم {اليوم} الموافق لـ {التاريخ} على الساعة {الساعة}، وستكون المعاينة في {المكان}، ونطلب منكم حضوركم أو من تفوضونه للحضور نيابة عنكم مع تزويدنا بكتاب التفويض، وتسهيل دخولنا إلى الموقع.\n{رابط_الموقع}\n{ملاحظة}\n\nوتفضلوا بقبول فائق الاحترام والتقدير،\n{اسم_الخبير}",
  },
};
// Arbitration: the tribunal invites or notifies the parties (Art. 24: sufficient notice of every hearing and meeting).
const ARB_TAIL = "\n{رابط_الموقع}\n{ملاحظة}\n\nوتفضلوا بقبول فائق الاحترام والتقدير،\n{اسم_الخبير}";
const ARB_HEAD = (what: string) => `{المخاطب}\nتحية طيبة وبعد،\n\nالموضوع: ${what} في التحكيم رقم {رقم_الدعوى}\n\nبالإشارة إلى التحكيم القائم بين:\n\n{أطراف_الدعوى}\n\n`;
export const ARB_EV_TPL: Record<string, { subject: string; body: string }> = {
  "اجتماع تمهيدي": {
    subject: "دعوة إلى الاجتماع التمهيدي في التحكيم رقم {رقم_الدعوى}",
    body: ARB_HEAD("دعوة إلى الاجتماع التمهيدي") + "تدعوكم هيئة التحكيم إلى الاجتماع التمهيدي يوم {اليوم} الموافق {التاريخ} على الساعة {الساعة}، وسيكون الاجتماع في {المكان}، للتشاور في الجدول الزمني للإجراءات وقواعد سير التحكيم. ونرجو حضوركم أو حضور من يمثلكم بموجب تفويض أو وكالة." + ARB_TAIL,
  },
  "جلسة استماع": {
    subject: "إخطار بموعد جلسة استماع في التحكيم رقم {رقم_الدعوى}",
    body: ARB_HEAD("إخطار بموعد جلسة استماع") + "تُخطركم هيئة التحكيم بأنها حددت جلسة استماع يوم {اليوم} الموافق {التاريخ} على الساعة {الساعة}، وتُعقد في {المكان}. ونرجو حضوركم أو حضور من يمثلكم بموجب تفويض أو وكالة." + ARB_TAIL,
  },
  معاينة: {
    subject: "إخطار بموعد معاينة في التحكيم رقم {رقم_الدعوى}",
    body: ARB_HEAD("إخطار بموعد معاينة") + "تُخطركم هيئة التحكيم بأنها قررت إجراء معاينة يوم {اليوم} الموافق {التاريخ} على الساعة {الساعة}، في {المكان}. ونرجو حضوركم أو حضور من يمثلكم، وتسهيل الدخول إلى الموقع." + ARB_TAIL,
  },
};
export const fillTpl = (t: string, v: Record<string, string>) =>
  t.replace(/\{([^{}]+)\}/g, (m, k) => (v[k] != null ? v[k] : m)).replace(/\n{3,}/g, "\n\n").trim();
const isUrl = (s: string) => /^https?:\/\//i.test(s.trim());
export function evMailVars(c: Case, e: Ev, office: OfficeInfo, addressees: Party[], how: (p: Party) => Reach | null) {
  const raw = (e.place ?? "").trim();
  const atOffice = raw === OFFICE_PLACE || raw === ARB_OFFICE_PLACE;
  // at the office: its own map link from the settings
  const link = (e.map_url ?? "").trim() || (isUrl(raw) ? raw : "") || (atOffice ? (office.mapUrl ?? "").trim() : "");
  const place = isUrl(raw) ? "" : raw;
  const online = /zoom|teams|meet\.google|أونلاين|عن بعد|عن بُعد/i.test(place + " " + link);
  const where = atOffice
    ? office.address ? `مقر مكتبنا الكائن في ${office.address}` : "مقر مكتبنا"
    : place
      ? place
      : link
        ? online ? "عن بُعد عبر الرابط أدناه" : "الموقع المحدد في الرابط أدناه"
        : "—";
  // each side's parties together: the parties, the one acting for others, the lawyers with whom they act for
  const greet = [1, 2, 3].map((s) => addressees.filter((p) => p.side === s && how(p))).filter((g) => g.length).map((g) => groupAddr(g, how).lines);
  return {
    المخاطب: greet.join("\n") || "السادة / الأطراف المحترمين",
    رقم_الدعوى: normCaseNo(c.case_no) || "—",
    نوع_الدعوى: c.case_type ?? "",
    أطراف_الدعوى: [sideLine(c, 1), "ضد", sideLine(c, 2)].filter(Boolean).join("\n"),
    اليوم: e.date ? dayName(e.date) : "",
    التاريخ: fmtD(e.date),
    الساعة: e.time ? arTime(e.time) : "—",
    المكان: where,
    رابط_الموقع: link ? (online ? "رابط الاجتماع: " : "رابط الموقع على الخريطة: ") + link : "",
    ملاحظة: e.note ? `ملاحظة: ${e.note}` : "",
    اسم_الخبير: signLine(office.specialty, office.expertName),
  };
}
