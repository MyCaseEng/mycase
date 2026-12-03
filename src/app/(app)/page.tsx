import Link from "next/link";
import { getCtx } from "@/lib/office";
import { loadBoard, loadStartFacts, loadLastActivity, caseLabel, sideOf, isDelivered, type Case } from "@/lib/cases";
import { homeAlerts } from "@/lib/home-alerts";
import StartHere, { type StartStep } from "./start-here";
import { fmtD, todayStr, normCaseNo } from "@/lib/format";

const WEEKDAY = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const wd = (d: string) => WEEKDAY[new Date(d + "T00:00:00Z").getUTCDay()];
const TYPE_TONE: Record<string, string> = {
  اجتماع: "bg-gold-soft text-gold",
  معاينة: "bg-emerald-50 text-emerald-800",
};

// Home: the office in three numbers (active + delivered = total), then today's work:
// the meetings and inspections scheduled for today, in time order.
export default async function Home() {
  const ctx = await getCtx();
  const [{ cases, lettersOf }, facts, lastAct] = await Promise.all([loadBoard(ctx.officeId), loadStartFacts(ctx.officeId), loadLastActivity(ctx.officeId)]);
  const t = todayStr();
  const real = cases.filter((c) => !c.is_sample);
  const counted = real.length ? real : cases; // a new office only has the sample case
  const delivered = counted.filter(isDelivered).length;
  const activeN = counted.length - delivered;
  const label = (c: Case) => caseLabel({ ...c, case_no: c.case_no ? normCaseNo(c.case_no) : null });
  const who = (c: Case) => sideOf(c, 1)[0]?.name ?? "";

  // today's work: meetings and inspections scheduled for today, in time order (untimed ones last)
  const notes = cases
    .flatMap((c) => c.events.filter((e) => e.date === t && (e.type === "اجتماع" || e.type === "معاينة")).map((e) => ({ key: e.id, c, type: e.type, time: e.time, place: e.place ?? null })))
    .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));

  // important alerts: overdue (red) first, then coming (amber)
  const alerts = cases
    .flatMap((c) => homeAlerts(c, lettersOf(c.id), lastAct.get(c.id)).map((a) => ({ ...a, c })))
    .sort((a, b) => (a.level === b.level ? 0 : a.level === "red" ? -1 : 1));

  const sample = cases.find((c) => c.is_sample);
  const start: StartStep[] = [
    { key: "office", label: "أنشئ مكتبك", href: "/settings", guide: "create-office", done: true },
    { key: "sample", label: "افتح الدعوى النموذجية وتجوّل فيها", href: sample ? `/cases/${sample.id}` : "/cases", guide: "sample-case", done: sample ? "local" : true },
    { key: "case", label: "أضف أول دعوى حقيقية", href: "/cases/new", guide: "new-case", done: real.length > 0 },
    ...(ctx.realRole === "admin" ? [{ key: "team", label: "أضف فريقك", href: "/settings?tab=team", guide: "add-member", done: facts.members > 1 } as StartStep] : []),
    { key: "ref", label: "أصدر أول رقم مرجعي", href: "/refs", guide: "refs", done: facts.refs > 0 },
    { key: "doc", label: "ولّد أول محضر أو خطاب Word", href: sample ? `/cases/${sample.id}` : "/cases", guide: "documents", done: "local" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">مرحباً {ctx.displayName}</h1>
        <p className="text-muted">
          {wd(t)} {fmtD(t)} · {ctx.officeName}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="الدعاوى النشطة" value={activeN} accent />
        <Stat label="الدعاوى المسلّمة" value={delivered} />
        <Stat label="إجمالي الدعاوى" value={counted.length} />
      </div>

      <section className="rounded-2xl border border-line bg-white p-4">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          جدول أعمال اليوم
          {notes.length > 0 && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand">{notes.length}</span>}
        </h2>
        {!notes.length && <p className="py-1 text-sm text-muted">لا اجتماعات ولا معاينات مبرمجة اليوم.</p>}
        <div className="divide-y divide-line">
          {notes.map((n) => (
            <Link key={n.key} href={`/cases/${n.c.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-1 py-2.5 text-sm hover:bg-background">
              <span className={`w-16 shrink-0 rounded-md px-1.5 py-0.5 text-center text-xs ${TYPE_TONE[n.type] ?? "bg-slate-100 text-slate-700"}`}>{n.type}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{label(n.c)}</span>
                <span className="block truncate text-xs text-muted">
                  {who(n.c)}
                  {n.place ? ` · ${n.place}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-muted">{n.time ? n.time.slice(0, 5) : "بلا ساعة"}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-4">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          تنبيهات مهمة
          {alerts.length > 0 && <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-800">{alerts.length}</span>}
        </h2>
        {!alerts.length && <p className="py-1 text-sm text-muted">لا تنبيهات. كل الدعاوى تسير في موعدها.</p>}
        <div className="divide-y divide-line">
          {alerts.map((a) => (
            <Link key={`${a.c.id}|${a.key}`} href={`/cases/${a.c.id}${a.anchor ? `#${a.anchor}` : ""}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-1 py-2.5 text-sm hover:bg-background">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${a.level === "red" ? "bg-red-600" : "bg-amber-500"}`} />
              <span className={`w-24 shrink-0 rounded-md px-1.5 py-0.5 text-center text-xs ${a.level === "red" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-800"}`}>{a.kind}</span>
              <span className="w-56 shrink-0 truncate font-semibold">{label(a.c)}</span>
              <span className={`min-w-48 flex-1 ${a.level === "red" ? "text-red-800" : ""}`}>{a.text}</span>
            </Link>
          ))}
        </div>
      </section>

      {ctx.officeAgeDays < 30 && <StartHere steps={start} />}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <Link href="/cases" className="rounded-2xl border border-line bg-white p-4 transition hover:border-brand">
      <div className="text-sm text-muted">{label}</div>
      <div className={`mt-1 text-3xl font-bold tabular-nums ${accent ? "text-brand" : ""}`}>{value}</div>
    </Link>
  );
}
