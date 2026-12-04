import { getCtx } from "@/lib/office";
import { listRefs, listMembers, listCases, kindOf } from "@/lib/cases";
import { getSettings } from "@/lib/settings";
import { refText, REG_CATS } from "@/lib/refs";
import { ARB_CATS } from "@/lib/arb";
import { normCaseNo } from "@/lib/format";
import RefsView, { type RefRow } from "./view";

export default async function RefsPage() {
  const ctx = await getCtx();
  const [refs, members, cases, settings] = await Promise.all([
    listRefs(ctx.officeId),
    listMembers(ctx.officeId),
    listCases(ctx.officeId),
    getSettings(ctx.officeId),
  ]);
  const caseLabel = new Map(
    cases.map((c) => [c.id, c.case_no ? `${normCaseNo(c.case_no)} ${c.case_type ?? ""}`.trim() : c.parties.map((p) => p.name).slice(0, 2).join(" ضد ")])
  );
  const nm = new Map(members.map((m) => [m.user_id, m.display_name]));
  const rows: RefRow[] = refs.map((r) => ({
    id: r.id,
    ref: refText(r, settings.refPrefix),
    year: r.year,
    seq: r.seq,
    category: r.category,
    title: r.title ?? "",
    caseId: r.case_id,
    caseLabel: r.case_id ? caseLabel.get(r.case_id) ?? "دعوى محذوفة" : "",
    date: r.issued_at,
    by: nm.get(r.issued_by ?? "") ?? "",
    cancelled: r.status === "ملغى",
  }));
  // each side shows its own numbers: those of its files, and those without a file whose document type is its own
  // (from update 0033 each side has its own pattern and its own counter)
  const arb = ctx.mode === "arbitration";
  const mine = (id: string | null, category: string) => {
    if (id) return kindOf(cases.find((c) => c.id === id) ?? {}) === ctx.mode;
    const own = (arb ? ARB_CATS : REG_CATS).some(([k]) => k === category);
    const other = (arb ? REG_CATS : ARB_CATS).some(([k]) => k === category);
    return own || !other;
  };
  // after update 0033 every number carries its side; before it, guess from the file or the document type
  const sideOf = new Map(refs.map((r) => [r.id, r.side]));
  const sideRows = rows.filter((r) => (sideOf.get(r.id) ? sideOf.get(r.id) === ctx.mode : mine(r.caseId, r.category)));
  const caseOptions = cases.filter((c) => kindOf(c) === ctx.mode).map((c) => ({ id: c.id, label: caseLabel.get(c.id) ?? "" }));
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">سجل الأرقام المرجعية</h1>
      <RefsView rows={sideRows} cases={caseOptions} canWrite={ctx.role !== "viewer"} cats={arb ? ARB_CATS : REG_CATS} arb={arb} />
    </div>
  );
}
