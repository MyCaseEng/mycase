// The arbitration files of the office: one line each, with its stage, the award clock and what needs attention.
import Link from "next/link";
import type { Case } from "@/lib/cases";
import { MY_ROLE, arbAlerts, awardDeadline, currentStage, stages, type ArbCase, type ArbItem } from "@/lib/arb";
import { dayDiff, days, fmtD } from "@/lib/format";
import { insertSampleArb } from "./arb-actions";

export default function ArbList({ cases, arbOf, itemsOf, canWrite, ready, canSample }: { cases: Case[]; arbOf: (id: string) => ArbCase | null; itemsOf: (id: string) => ArbItem[]; canWrite: boolean; ready: boolean; canSample?: boolean }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-bold">ملفات التحكيم</h1>
        {canSample && (
          <form
            action={async () => {
              "use server";
              await insertSampleArb();
            }}
          >
            <button className="rounded-lg border border-line bg-white px-4 py-2 text-sm hover:border-brand">إدراج ملف تحكيم تجريبي</button>
          </form>
        )}
        {canWrite && ready && (
          <Link href="/cases/new" className="rounded-lg bg-ink px-4 py-2 font-semibold text-white hover:bg-ink-hover">
            + طلب تحكيم جديد
          </Link>
        )}
      </div>
      {!ready && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">وحدة التحكيم تحتاج تشغيل تحديث قاعدة البيانات 0032 مرة واحدة.</p>}
      {ready && !cases.length && (
        <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
          <p className="text-lg font-semibold">ابدأ بأول ملف تحكيم</p>
          <p className="mt-1 text-sm text-muted">سجّل طلب التحكيم وأطرافه واتفاقه، وتتولى المنصة المراحل والمواعيد والإخطارات وقائمة التحقق قبل الحكم.</p>
        </div>
      )}
      {cases.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-background text-right text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">رقم التحكيم</th>
                <th className="px-3 py-2 font-medium">الأطراف</th>
                <th className="px-3 py-2 font-medium">النوع</th>
                <th className="px-3 py-2 font-medium">صفتك</th>
                <th className="px-3 py-2 font-medium">المرحلة</th>
                <th className="px-3 py-2 font-medium">مهلة الحكم</th>
                <th className="px-3 py-2 font-medium">تنبيهات</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => {
                const a = arbOf(c.id);
                const items = itemsOf(c.id);
                const st = a ? currentStage(stages(c, a, items, [])) : null;
                const dl = a ? awardDeadline(a, items) : null;
                const al = a ? arbAlerts(c, a, items) : [];
                const red = al.filter((x) => x.level === "red").length;
                const left = dl?.date ? dayDiff(dl.date) : null;
                return (
                  <tr key={c.id} className="border-t border-line hover:bg-background/60">
                    <td className="px-3 py-3 font-semibold">
                      <Link href={`/cases/${c.id}`} className="hover:text-brand">
                        {c.case_no ?? "—"}
                      </Link>
                      {c.is_sample && <span className="mr-2 inline-block rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-normal text-violet-800">تجريبي</span>}
                    </td>
                    <td className="px-3 py-3">
                      {c.parties.filter((p) => p.side === 1).map((p) => p.name).join("، ") || "—"} <span className="text-muted">ضد</span> {c.parties.filter((p) => p.side === 2).map((p) => p.name).join("، ") || "—"}
                    </td>
                    <td className="px-3 py-3 text-muted">{a?.arb_type === "institutional" ? a.institution ?? "مؤسسي" : "حر"}</td>
                    <td className="px-3 py-3 text-muted">{a ? MY_ROLE[a.my_role] : "—"}</td>
                    <td className="px-3 py-3">{a?.archived_at ? <span className="text-muted">مؤرشف</span> : st?.label ?? "—"}</td>
                    <td className={`px-3 py-3 tabular-nums ${left != null && left <= 5 && !a?.award_date ? "font-semibold text-red-700" : ""}`}>
                      {a?.award_date ? <span className="text-emerald-700">صدر {fmtD(a.award_date)}</span> : dl?.date ? `${fmtD(dl.date)} · ${left! < 0 ? "انقضت" : "باقٍ " + days(left!)}` : "—"}
                    </td>
                    <td className="px-3 py-3">
                      {al.length ? <span className={`rounded-full px-2 py-0.5 text-xs ${red ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-800"}`}>{al.length}</span> : <span className="text-xs text-emerald-700">✓</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
