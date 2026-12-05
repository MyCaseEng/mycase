"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { CONTACT_CATS, normName } from "@/lib/contacts";

export type CRes = { ok: boolean; text: string } | null;
const NEED = "يلزم تشغيل تحديث قاعدة البيانات 0036 أولاً لتفعيل دليل التواصل.";
const t = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;

export async function saveContact(id: string | null, _: CRes, f: FormData): Promise<CRes> {
  const ctx = await getCtx();
  if (ctx.role === "viewer") return { ok: false, text: "حسابك للمشاهدة فقط." };
  const name = t(f, "name");
  if (!name) return { ok: false, text: "اكتب اسم الجهة." };
  const email = t(f, "email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, text: "البريد الإلكتروني غير صحيح." };
  const cat = t(f, "category");
  const row = {
    name, category: cat && CONTACT_CATS.includes(cat) ? cat : "أخرى", address: t(f, "address"), phone: t(f, "phone"), email,
    person: t(f, "person"), person_phone: t(f, "person_phone"), note: t(f, "note"), updated_at: new Date().toISOString(),
  };
  const supabase = await createClient();
  const { data: before } = id ? await supabase.from("contacts").select("name, phone, email").eq("id", id).eq("office_id", ctx.officeId).maybeSingle() : { data: null };
  const { error } = id
    ? await supabase.from("contacts").update(row).eq("id", id).eq("office_id", ctx.officeId)
    : await supabase.from("contacts").insert({ ...row, office_id: ctx.officeId });
  if (error) return { ok: false, text: /contacts/.test(error.message) && /exist|relation|schema/i.test(error.message) ? NEED : /duplicate|unique/i.test(error.message) ? "هذه الجهة موجودة في الدليل بالاسم نفسه." : error.message };
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: id ? "تعديل جهة في دليل التواصل" : "إضافة جهة إلى دليل التواصل", detail: { name, side: ctx.mode } });
  const n = before ? await updateCases(supabase, ctx.officeId, before, { name, phone: row.phone, email }) : 0;
  revalidatePath("/contacts");
  if (n) revalidatePath("/cases", "layout");
  return { ok: true, text: n ? `حُفظ، وتحدّث في ${n} ${n === 1 ? "دعوى" : n === 2 ? "دعويين" : n <= 10 ? "دعاوى" : "دعوى"}.` : "حُفظ." };
}

export async function deleteContact(id: string): Promise<CRes> {
  const ctx = await getCtx();
  if (ctx.role !== "admin" && ctx.role !== "manager") return { ok: false, text: "الحذف للخبير ومدير المكتب." };
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").delete().eq("id", id).eq("office_id", ctx.officeId);
  if (error) return { ok: false, text: error.message };
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: "حذف جهة من دليل التواصل", detail: { side: ctx.mode } });
  revalidatePath("/contacts");
  return { ok: true, text: "حُذف." };
}

// the parties and lawyers of the office's files that are not yet in the directory, added in one go
export async function importFromCases(rows: { name: string; category: string; address: string | null; phone: string | null; email: string | null }[]): Promise<CRes> {
  const ctx = await getCtx();
  if (ctx.role === "viewer") return { ok: false, text: "حسابك للمشاهدة فقط." };
  if (!rows.length) return { ok: true, text: "لا جديد." };
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").insert(rows.map((r) => ({ ...r, office_id: ctx.officeId })));
  if (error) {
    if (/does not exist|schema cache/i.test(error.message)) return { ok: false, text: NEED };
    // a name already there (same name, other spelling of case) stops the whole batch: add one by one, skipping those
    for (const r of rows) await supabase.from("contacts").insert({ ...r, office_id: ctx.officeId });
  }
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: "إضافة جهات الدعاوى إلى دليل التواصل", detail: { name: `${rows.length} جهة`, side: ctx.mode } });
  revalidatePath("/contacts");
  return { ok: true, text: `أُضيفت ${rows.length} جهة.` };
}

// the directory for the party form's suggestions (name → its phone, email, address)
export async function contactOptions(): Promise<{ name: string; category: string; phone: string | null; email: string | null; address: string | null }[]> {
  const ctx = await getCtx();
  const supabase = await createClient();
  const { data } = await supabase.from("contacts").select("name, category, phone, email, address").eq("office_id", ctx.officeId).order("name");
  return data ?? [];
}

// A change in the directory reaches the files: in each file not yet delivered, the party or lawyer with this
// name gets the new name, phone and email — each one only where it still matches the directory's old value
// (or is empty), so a different value typed in a file on purpose stays as it is.
type Card = { name: string; phone: string | null; email: string | null };
async function updateCases(supabase: Awaited<ReturnType<typeof createClient>>, officeId: string, old: Card, now: Card) {
  if (old.name === now.name && old.phone === now.phone && old.email === now.email) return 0;
  const key = normName(old.name);
  const { data: ps } = await supabase.from("parties").select("id, case_id, name, phone, email, lawyer, lawyer_phone, lawyer_email").eq("office_id", officeId);
  const hits = (ps ?? []).filter((p) => normName(p.name ?? "") === key || normName(p.lawyer ?? "") === key);
  if (!hits.length) return 0;
  const { data: cs } = await supabase.from("cases").select("id, report_date, status, deleted_at").in("id", [...new Set(hits.map((p) => p.case_id))]);
  const open = new Set((cs ?? []).filter((c) => !c.deleted_at && !c.report_date && c.status !== "تم التسليم").map((c) => c.id));
  const take = (cur: string | null, was: string | null, to: string | null) => (cur === to ? undefined : !cur || cur === was ? to : undefined);
  const touched = new Set<string>();
  for (const p of hits) {
    if (!open.has(p.case_id)) continue;
    const ch: Record<string, string | null> = {};
    const put = (k: string, v: string | null | undefined) => { if (v !== undefined) ch[k] = v; };
    if (normName(p.name ?? "") === key) {
      if (now.name !== old.name) put("name", take(p.name, old.name, now.name));
      put("phone", take(p.phone, old.phone, now.phone));
      put("email", take(p.email, old.email, now.email));
    }
    if (normName(p.lawyer ?? "") === key) {
      if (now.name !== old.name) put("lawyer", take(p.lawyer, old.name, now.name));
      put("lawyer_phone", take(p.lawyer_phone, old.phone, now.phone));
      put("lawyer_email", take(p.lawyer_email, old.email, now.email));
    }
    // a value removed from the directory is not removed from the files
    Object.keys(ch).forEach((k) => { if (ch[k] === null) delete ch[k]; });
    if (!Object.keys(ch).length) continue;
    const { error } = await supabase.from("parties").update(ch).eq("id", p.id).eq("office_id", officeId);
    if (error) continue;
    touched.add(p.case_id);
    await supabase.from("activity").insert({ office_id: officeId, case_id: p.case_id, action: "تحديث من دليل التواصل", detail: { name: now.name } });
  }
  return touched.size;
}
