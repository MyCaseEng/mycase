import { getCtx } from "@/lib/office";
import { listCases, sideOf, isDelivered } from "@/lib/cases";
import { normCaseNo, isPostponed } from "@/lib/format";
import ScheduleView, { type Item } from "./view";
import { pRole } from "@/lib/parties";

// All meetings and inspections across the office's cases (hearings are listed too, as a separate filter,
// because the team prepares the report or a postponement letter before them).
export default async function SchedulePage() {
  const ctx = await getCtx();
  const cases = await listCases(ctx.officeId, ctx.mode);
  const items: Item[] = cases.flatMap((c) =>
    c.events.filter((e) => !isPostponed(e)).map((e) => {
      const p1 = sideOf(c, 1)[0], p2 = sideOf(c, 2)[0];
      const who = e.invited === "1" ? p1 : e.invited === "2" ? p2 : null;
      return {
        id: e.id,
        caseId: c.id,
        type: e.type,
        date: e.date,
        time: e.time?.slice(0, 5) ?? "",
        place: e.place ?? "",
        mapUrl: e.map_url ?? "",
        note: e.note ?? "",
        caseNo: c.case_no ? `${normCaseNo(c.case_no)} ${c.case_type ?? ""}`.trim() : "بدون رقم بعد",
        parties: [p1?.name, p2?.name].filter(Boolean).join(" ضد "),
        invited: who ? `${pRole(who)}: ${who.name}` : "كل الأطراف",
        delivered: isDelivered(c),
      };
    })
  );
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">جدول المواعيد</h1>
      <ScheduleView items={items} arb={ctx.mode === "arbitration"} />
    </div>
  );
}
