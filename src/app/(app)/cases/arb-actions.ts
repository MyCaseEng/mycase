"use server";
// Arbitration: create a file, edit its data and its registers. Every change is written to the activity log.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { listCases } from "@/lib/cases";
import { findConflicts, type ArbCase, type ArbItem, type ConflictHit, type ItemKind } from "@/lib/arb";
import { normRole, roleSide, todayStr } from "@/lib/format";
import { createSampleArb } from "@/lib/sample";
import { addToDirectory } from "@/lib/directory";

export type Res = { ok: boolean; text: string } | null;
const AR: Record<string, string> = { "42501": "لا تملك صلاحية هذا الإجراء.", "42P01": "يلزم تشغيل تحديث قاعدة البيانات 0032 أولاً.", PGRST205: "يلزم تشغيل تحديث قاعدة البيانات 0032 أولاً." };
const err = (e: { code?: string; message: string }): Res => ({ ok: false, text: AR[e.code ?? ""] || (/arb_|kind|activities/.test(e.message) ? "يلزم تشغيل تحديث قاعدة البيانات 0032 أولاً." : e.message) });
const s = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};

async function log(action: string, caseId: string | null, detail?: Record<string, unknown>) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("activity").insert({ office_id: ctx.officeId, action, case_id: caseId, detail: detail ?? null });
}
const fresh = (caseId: string) => {
  revalidatePath(`/cases/${caseId}`);
  revalidatePath("/cases");
  revalidatePath("/");
};

// the conflict check, before the file is created and from the file itself
export async function conflictCheck(names: string[], selfId?: string): Promise<ConflictHit[]> {
  const ctx = await getCtx();
  const cases = await listCases(ctx.officeId);
  return findConflicts(names.filter(Boolean), cases, selfId);
}

// the next internal number of the year: «003 - 2026»
export async function nextArbNo(): Promise<string> {
  const ctx = await getCtx();
  const y = new Date().getFullYear();
  const cases = await listCases(ctx.officeId, "arbitration");
  const n = cases.filter((c) => (c.case_no ?? "").includes(String(y))).length + 1;
  return `${String(n).padStart(3, "0")} - ${y}`;
}

// a new arbitration: the case, its parties (claimants / respondents with their lawyers) and its arbitration data
export async function createArb(_: Res, f: FormData): Promise<Res> {
  const ctx = await getCtx();
  if (ctx.role === "viewer") return { ok: false, text: "لا تملك صلاحية هذا الإجراء." };
  const supabase = await createClient();
  const type = s(f, "arb_type") === "institutional" ? "institutional" : "adhoc";
  const institution = s(f, "institution");
  if (type === "institutional" && !institution) return { ok: false, text: "اكتب اسم مركز التحكيم." };
  const lines = (k: string) =>
    String(f.get(k) ?? "")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
  const claimants = lines("claimants"), respondents = lines("respondents");
  if (!claimants.length || !respondents.length) return { ok: false, text: "اكتب اسم المحتكم واسم المحتكم ضده على الأقل." };
  const caseNo = s(f, "case_no") ?? (await nextArbNo());
  const { data: c, error } = await supabase
    .from("cases")
    .insert({
      office_id: ctx.officeId,
      created_by: ctx.userId,
      kind: "arbitration",
      case_no: caseNo,
      case_type: type === "institutional" ? "تحكيم مؤسسي" : "تحكيم حر",
      category: "تحكيم",
      authority: type === "institutional" ? institution : "هيئة التحكيم",
      mission: s(f, "subject"),
      received: s(f, "request_date"),
      claim_value: s(f, "claim_amount") ? Number(String(f.get("claim_amount")).replace(/[^\d.]/g, "")) : null,
      status: "قيد التحكيم",
      source_file: s(f, "source_file"),
    })
    .select("id")
    .single();
  if (error) return err(error);
  const law1 = s(f, "claimant_lawyer"), law2 = s(f, "respondent_lawyer");
  // a request read from a PDF brings each party's contacts (kept only for the names still in the form)
  type Imported = { name: string; role: string; kind?: string; address?: string; phone?: string; email?: string; lawyer?: string; lawyer_phone?: string; lawyer_email?: string };
  let imported: Imported[] = [];
  try {
    imported = JSON.parse(String(f.get("parties_json") || "[]"));
  } catch {}
  const contact = (name: string, role: string) => imported.find((p) => p.name === name && p.role === role);
  const parties = [
    ...claimants.map((name, i) => ({ role: "المحتكم", name, lawyer: i === 0 ? law1 : contact(name, "المحتكم")?.lawyer || null })),
    ...respondents.map((name, i) => ({ role: "المحتكم ضده", name, lawyer: i === 0 ? law2 : contact(name, "المحتكم ضده")?.lawyer || null })),
  ].map((p) => {
    const m = contact(p.name, p.role);
    return {
      ...p,
      kind: m?.kind || "شركة",
      phone: m?.phone || null,
      email: m?.email || null,
      lawyer_phone: m?.lawyer_phone || null,
      lawyer_email: m?.lawyer_email || null,
      ...(m?.address ? { address: m.address } : {}),
    };
  });
  await supabase.from("parties").insert(parties.map((p, i) => ({ ...p, role: normRole(p.role), side: roleSide(p.role), case_id: c.id, office_id: ctx.officeId, sort: i })));
  await addToDirectory(supabase, ctx.officeId, parties);
  const conflict = f.get("conflict_reviewed") === "on";
  const row: Partial<ArbCase> & { case_id: string; office_id: string } = {
    case_id: c.id,
    office_id: ctx.officeId,
    arb_type: type,
    institution,
    inst_case_no: s(f, "inst_case_no"),
    rules: s(f, "rules"),
    tribunal_size: (Number(s(f, "tribunal_size")) || 1) as 1 | 3 | 5,
    my_role: (s(f, "my_role") ?? "sole") as ArbCase["my_role"],
    seat: s(f, "seat"),
    language: s(f, "language") ?? "العربية",
    law: s(f, "law"),
    agreement_text: s(f, "agreement_text"),
    agreement_ref: s(f, "agreement_ref"),
    agreement_date: s(f, "agreement_date"),
    subject: s(f, "subject"),
    claim_amount: s(f, "claim_amount") ? Number(String(f.get("claim_amount")).replace(/[^\d.]/g, "")) : null,
    currency: s(f, "currency"),
    request_date: s(f, "request_date"),
    award_term_days: Number(s(f, "award_term_days")) || null,
    conflict_checked_at: conflict ? todayStr() : null,
    conflict_note: s(f, "conflict_note"),
  };
  const { error: ae } = await supabase.from("arb_cases").insert(row);
  if (ae) {
    // without the arbitration tables the case would be half made: remove it and say what is missing
    await supabase.from("cases").delete().eq("id", c.id);
    return err(ae);
  }
  await log("قيد طلب تحكيم", c.id, { name: caseNo });
  revalidatePath("/cases");
  revalidatePath("/");
  redirect(`/cases/${c.id}`);
}

const ARB_KEYS: (keyof ArbCase)[] = [
  "arb_type", "institution", "inst_case_no", "rules", "tribunal_size", "my_role", "seat", "language", "law", "amiable", "agreement_text", "agreement_ref", "agreement_date",
  "subject", "claim_amount", "currency", "request_date", "conflict_checked_at", "conflict_note", "accepted_at", "disclosure_at", "disclosure_note", "constituted_at",
  "secretary_name", "secretary_consent_at", "tor_signed_at", "award_term_days", "award_deadline", "extension_days", "closed_at", "award_date", "award_kind",
  "award_signed_at", "award_delivered_at", "ministry_sent_at", "archived_at", "checklist", "outcome",
];
const NUM: (keyof ArbCase)[] = ["tribunal_size", "award_term_days", "extension_days", "claim_amount"];

// save some of the arbitration's data (from a form or a direct change)
export async function saveArb(caseId: string, patch: Partial<ArbCase>, what = "تعديل بيانات التحكيم"): Promise<Res> {
  const ctx = await getCtx();
  const supabase = await createClient();
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const k of ARB_KEYS)
    if (k in patch) {
      let v = patch[k] as unknown;
      if (typeof v === "string") v = v.trim() === "" ? null : v.trim();
      if (NUM.includes(k) && v != null) v = Number(v);
      if (k === "extension_days" && (v == null || Number.isNaN(v))) v = 0;
      row[k] = v;
    }
  // Art. 31(5): the tribunal alone may extend by up to one month; more needs the parties' agreement
  const { error } = await supabase.from("arb_cases").update(row).eq("case_id", caseId).eq("office_id", ctx.officeId);
  if (error) return err(error);
  // the case list shows the award: an awarded file is «delivered»
  if ("award_date" in patch) await supabase.from("cases").update({ report_date: patch.award_date || null, status: patch.award_date ? "صدر الحكم" : "قيد التحكيم" }).eq("id", caseId).eq("office_id", ctx.officeId);
  if ("subject" in patch) await supabase.from("cases").update({ mission: patch.subject || null }).eq("id", caseId).eq("office_id", ctx.officeId);
  if ("request_date" in patch) await supabase.from("cases").update({ received: patch.request_date || null }).eq("id", caseId).eq("office_id", ctx.officeId);
  await log(what, caseId, { fields: Object.keys(row).filter((k) => k !== "updated_at") });
  fresh(caseId);
  return { ok: true, text: "حُفظ." };
}

export async function saveArbForm(caseId: string, _: Res, f: FormData): Promise<Res> {
  const patch: Record<string, unknown> = {};
  for (const [k, v] of f.entries()) if ((ARB_KEYS as string[]).includes(k)) patch[k] = String(v);
  if (f.has("amiable_box")) patch.amiable = f.get("amiable") === "on";
  return saveArb(caseId, patch as Partial<ArbCase>);
}

const ITEM_LABEL: Record<ItemKind, string> = {
  member: "عضو هيئة التحكيم", step: "موعد في الجدول الزمني", submission: "مذكرة", order: "أمر إجرائي", notice: "إخطار", advance: "مقدّم أتعاب",
  task: "مهمة أمانة السر", suspension: "وقف الإجراءات", challenge: "طلب رد محكّم", post: "طلب بعد الحكم", expert: "خبير الهيئة",
};

// add or change one line of a register
export async function saveItem(caseId: string, it: Partial<ArbItem> & { kind: ItemKind }): Promise<Res> {
  const ctx = await getCtx();
  const supabase = await createClient();
  const clean = (v: unknown) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim()) : v ?? null);
  const row = { kind: it.kind, title: clean(it.title), party: clean(it.party), d1: clean(it.d1), d2: clean(it.d2), done_at: clean(it.done_at), data: it.data ?? {} };
  const q = it.id
    ? supabase.from("arb_items").update(row).eq("id", it.id).eq("office_id", ctx.officeId)
    : supabase.from("arb_items").insert({ ...row, case_id: caseId, office_id: ctx.officeId });
  const { error } = await q;
  if (error) return err(error);
  await log(`${it.id ? "تعديل" : "إضافة"} ${ITEM_LABEL[it.kind]}`, caseId, { name: row.title ?? undefined });
  fresh(caseId);
  return { ok: true, text: "حُفظ." };
}

export async function deleteItem(caseId: string, id: string, kind: ItemKind): Promise<Res> {
  const ctx = await getCtx();
  const supabase = await createClient();
  const { error } = await supabase.from("arb_items").delete().eq("id", id).eq("office_id", ctx.officeId);
  if (error) return err(error);
  await log(`حذف ${ITEM_LABEL[kind]}`, caseId);
  fresh(caseId);
  return { ok: true, text: "حُذف." };
}

// a sample arbitration file (invented data), to explore the arbitration side
export async function insertSampleArb(): Promise<Res> {
  const ctx = await getCtx();
  if (ctx.role !== "admin" && ctx.role !== "manager") return { ok: false, text: "للخبير ومدير المكتب فقط." };
  const supabase = await createClient();
  const { data: o } = await supabase.from("offices").select("expert_name").eq("id", ctx.officeId).single();
  const id = await createSampleArb(supabase, ctx.officeId, ctx.userId, o?.expert_name || ctx.displayName);
  if (!id) return { ok: false, text: "تعذّر إدراج الملف التجريبي. تأكد من تشغيل تحديث قاعدة البيانات 0032." };
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: "إدراج ملف تحكيم تجريبي", case_id: id, detail: { side: "arbitration" } });
  revalidatePath("/cases");
  redirect(`/cases/${id}`);
}
