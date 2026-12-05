// "Important alerts" on the home page: one short line per issue, red (overdue) before amber (coming).
// Each alert goes away by itself once the work is done. Pure function: same input → same alerts.
import type { Case, QLetter } from "@/lib/cases";
import { dayDiff, days, fmtD, todayStr, money, isPostponed } from "@/lib/format";

export const HOME_RULES = { REPORT_DAYS: 4, DEPOSIT_DAYS: 7, STALE_DAYS: 5, NEW_WINDOW: 60 };

export type HomeAlert = { key: string; level: "red" | "amber"; kind: string; text: string; anchor?: string };

const delivered = (c: Case) => !!c.report_date || c.status === "تم التسليم";
const open = (l: QLetter) => !l.reply_date || l.reply_type === "partial";

export function homeAlerts(c: Case, letters: QLetter[], lastActivity?: string): HomeAlert[] {
  if (delivered(c)) return [];
  const t = todayStr();
  const out: HomeAlert[] = [];
  const pname = (id: string | null) => c.parties.find((p) => p.id === id)?.name ?? "الطرف";
  const hearings = c.events.filter((e) => e.type === "جلسة").sort((a, b) => a.date.localeCompare(b.date));
  const latest = hearings.filter((h) => !isPostponed(h)).at(-1);
  const next = latest && latest.date >= t ? latest : undefined;
  const visits = c.events.filter((e) => e.type !== "جلسة");

  // 1 + 7. report due: from 4 days before the next hearing (or the report deadline when no hearing is set)
  const target = next?.date ?? (c.deadline && c.deadline >= t ? c.deadline : null);
  if (target) {
    const dd = dayDiff(target);
    const what = next ? `الجلسة ${fmtD(next.date)}` : `موعد إيداع التقرير ${fmtD(target)}`;
    if (dd <= 1) out.push({ key: "report", level: "red", kind: "موعد التقرير", text: `${dd === 0 ? "اليوم" : "غداً"} ${what}: أودِع التقرير أو أرسل كتاب طلب التأجيل` });
    else if (dd <= HOME_RULES.REPORT_DAYS) out.push({ key: "report", level: "amber", kind: "موعد التقرير", text: `بعد ${days(dd)} ${what}: أودِع التقرير أو أرسل كتاب طلب التأجيل` });
  }

  // 2. report overdue: the last hearing (or the deadline) passed, no report and no later hearing recorded
  if (!next) {
    const last = hearings.at(-1)?.date;
    const cands = [
      last && last < t ? { d: last, what: `مضت جلسة ${fmtD(last)}` } : null,
      c.deadline && c.deadline < t ? { d: c.deadline, what: `مضى موعد إيداع التقرير ${fmtD(c.deadline)}` } : null,
    ].filter((x): x is { d: string; what: string } => !!x).sort((a, b) => a.d.localeCompare(b.d));
    const passed = cands.at(-1);
    if (passed) out.push({ key: "late", level: "red", kind: "تقرير متأخر", text: `${passed.what} منذ ${days(dayDiff(passed.d))} ولم يُسلَّم التقرير ولم تُسجَّل جلسة تأجيل` });
  }

  // 3. replies that did not come within the period given in the expert's questions letter
  letters
    .filter((l) => l.sent_at && open(l) && l.due && l.due < t)
    .forEach((l) =>
      out.push({ key: `reply|${l.id}`, level: "red", kind: "رد متأخر", anchor: "questions", text: `${pname(l.party_id)} ${l.reply_type === "partial" ? "رد جزئياً و" : ""}انتهت مهلة رده منذ ${days(dayDiff(l.due!))}` })
    );

  // 4. deposit not paid while the hearing comes near
  const due = Number(c.deposit_ordered ?? 0);
  const paid = (c.pays ?? []).filter((p) => p.kind === "deposit").reduce((s, p) => s + Number(p.amount), 0);
  if (c.pays && due > 0 && paid < due && next && dayDiff(next.date) <= HOME_RULES.DEPOSIT_DAYS)
    out.push({ key: "deposit", level: "amber", kind: "أمانة معلّقة", text: `${paid > 0 ? `سُدّد ${money(paid)} من الأمانة والباقي ${money(due - paid)}` : `الأمانة (${money(due)}) لم تُودع`} والجلسة بعد ${days(dayDiff(next.date))}` });

  // 5. new case: nothing sent to the parties and nothing scheduled yet (disappears at the first step)
  const fresh = -dayDiff(c.created_at.slice(0, 10)) <= HOME_RULES.NEW_WINDOW;
  const isNew = fresh && !letters.length && !visits.length;
  if (isNew) out.push({ key: "new", level: "amber", kind: "دعوى جديدة", anchor: "questions", text: "دعوى جديدة: لم يُرسل أي خطاب للأطراف بعد" });

  // 6. stalled: no minutes, letter or appointment for 5 days, nothing scheduled ahead, and no other alert on the case
  if (!out.length && !visits.some((e) => e.date >= t)) {
    const touches = [
      c.created_at.slice(0, 10),
      lastActivity,
      ...visits.map((e) => e.date),
      ...letters.flatMap((l) => [l.letter_date, l.sent_at?.slice(0, 10), l.reply_date]),
    ].filter((d): d is string => !!d && d <= t);
    const lastTouch = touches.sort().at(-1)!;
    const idle = -dayDiff(lastTouch);
    if (idle >= HOME_RULES.STALE_DAYS) out.push({ key: "stale", level: "amber", kind: "دعوى غير نشطة", text: `لا نشاط منذ ${days(idle)} (آخر نشاط ${fmtD(lastTouch)})` });
  }
  return out;
}
