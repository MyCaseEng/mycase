"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { CONTACT_CATS } from "@/lib/contacts";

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
  const { error } = id
    ? await supabase.from("contacts").update(row).eq("id", id).eq("office_id", ctx.officeId)
    : await supabase.from("contacts").insert({ ...row, office_id: ctx.officeId });
  if (error) return { ok: false, text: /contacts/.test(error.message) && /exist|relation|schema/i.test(error.message) ? NEED : /duplicate|unique/i.test(error.message) ? "هذه الجهة موجودة في الدليل بالاسم نفسه." : error.message };
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: id ? "تعديل جهة في دليل التواصل" : "إضافة جهة إلى دليل التواصل", detail: { name, side: ctx.mode } });
  revalidatePath("/contacts");
  return { ok: true, text: "حُفظ." };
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
