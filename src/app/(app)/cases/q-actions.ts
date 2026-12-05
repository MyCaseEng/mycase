"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { addressee } from "@/lib/format";
import { issueRef } from "../refs/actions";

export type QRes = { ok: boolean; text: string } | null;

const addDays = (d: string, n: number) => {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

async function done(caseId: string, action: string, detail?: Record<string, unknown>) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("activity").insert({ office_id: ctx.officeId, action, case_id: caseId, detail: detail ?? null });
  revalidatePath(`/cases/${caseId}`);
  revalidatePath("/");
}

const REF_CAT: Record<string, string> = { questions: "أسئلة واستفسارات", start: "إخطار بدء المأمورية" };
const NEED_0035 = "يلزم تشغيل تحديث قاعدة البيانات 0035 أولاً لهذا النوع من المراسلات.";

// «مراسلة جديدة»: one letter per selected party, of the chosen kind, same text, date and reply period.
export async function createLetters(caseId: string, _: QRes, f: FormData): Promise<QRes> {
  const ctx = await getCtx();
  const supabase = await createClient();
  const kind = String(f.get("kind") || "questions");
  const title = String(f.get("title") || "").trim();
  const body = String(f.get("body") || "").trim();
  const partyIds = f.getAll("party").map(String);
  const date = String(f.get("letter_date") || "");
  const needs = kind === "minutes" ? false : f.has("needs_reply_box") ? f.get("needs_reply") === "on" : true;
  const days = Number(f.get("days") || 5);
  const questions = String(f.get("questions") || "").split("\n").map((q) => q.trim()).filter(Boolean);
  const withRef = f.get("with_ref") === "on";
  const label = kind === "other" ? title : String(f.get("kind_label") || "");
  if (kind === "other" && !title) return { ok: false, text: "اكتب نوع المراسلة." };
  if (!partyIds.length) return { ok: false, text: "اختر طرفاً واحداً على الأقل." };
  if (!date) return { ok: false, text: "اختر تاريخ الخطاب." };
  if (kind === "questions" && !questions.length) return { ok: false, text: "أضف سؤالاً واحداً على الأقل." };
  if ((kind === "docs_request" || kind === "clarify") && !questions.length) return { ok: false, text: "اكتب بنداً واحداً على الأقل." };
  if ((kind === "other" || kind === "minutes") && !body) return { ok: false, text: "اكتب نص المراسلة." };
  const { data: parties } = await supabase.from("parties").select("id, name, role").eq("case_id", caseId).in("id", partyIds);
  for (const p of parties ?? []) {
    let refId: string | null = null;
    if (withRef) {
      const { data, error: re } = await supabase.rpc("issue_ref_number", {
        p_office: ctx.officeId, p_category: REF_CAT[kind] ?? "كتاب", p_case: caseId, p_event: null, p_title: `${label || "مراسلة"} — ${p.name}`,
      });
      if (re) return { ok: false, text: re.message.includes("NO_REG") ? "أدخل رقم قيد الخبير من «الإعدادات» أولًا، لأنه جزء من الرقم المرجعي." : re.message };
      refId = (data as { id: string } | null)?.id ?? null;
    }
    const row: Record<string, unknown> = {
      case_id: caseId, office_id: ctx.officeId, party_id: p.id, addressee: addressee(p.name),
      letter_date: date, days, due: needs ? addDays(date, days) : null, questions, ref_id: refId,
    };
    if (kind !== "questions") Object.assign(row, { kind, title: kind === "other" ? title : null, needs_reply: needs, body: body || null });
    const { error } = await supabase.from("question_letters").insert(row);
    if (error) return { ok: false, text: /kind|needs_reply|title|body/.test(error.message) ? NEED_0035 : error.message };
  }
  await done(caseId, `إعداد مراسلة: ${label || "أسئلة واستفسارات الخبير"}`, { parties: (parties ?? []).map((p) => p.name) });
  revalidatePath("/refs");
  return { ok: true, text: "أُعدّت المراسلات." };
}

// an appointment email sent from «المواعيد» is recorded in the register too (sent, no reply expected)
export async function logEventMail(caseId: string, eventId: string, title: string, to: string, files: string[]) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("question_letters").insert({
    case_id: caseId, office_id: ctx.officeId, party_id: null, addressee: to, letter_date: new Date().toISOString().slice(0, 10),
    days: 0, due: null, questions: [], kind: "event", title, needs_reply: false, event_id: eventId, sent_at: new Date().toISOString(), sent_files: files,
  });
  revalidatePath(`/cases/${caseId}`);
}

// the files that went with a letter's email
export async function setSentFiles(caseId: string, id: string, names: string[]) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("question_letters").update({ sent_files: names }).eq("id", id).eq("office_id", ctx.officeId);
  revalidatePath(`/cases/${caseId}`);
}

export async function updateLetter(caseId: string, id: string, _: QRes, f: FormData): Promise<QRes> {
  const ctx = await getCtx();
  const supabase = await createClient();
  const date = String(f.get("letter_date") || "");
  const days = Number(f.get("days") || 5);
  const questions = String(f.get("questions") || "").split("\n").map((q) => q.trim()).filter(Boolean);
  const due = String(f.get("due") || "") || addDays(date, days);
  const extra: Record<string, unknown> = {};
  if (f.has("body")) extra.body = String(f.get("body") || "").trim() || null;
  if (f.has("title")) extra.title = String(f.get("title") || "").trim() || null;
  const { error } = await supabase
    .from("question_letters")
    .update({ letter_date: date, days, due, questions, ...extra })
    .eq("id", id)
    .eq("office_id", ctx.officeId);
  if (error) return { ok: false, text: error.message };
  await done(caseId, "تعديل مراسلة");
  return { ok: true, text: "حُفظ." };
}

export async function markSent(caseId: string, id: string, sent: boolean) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("question_letters").update({ sent_at: sent ? new Date().toISOString() : null }).eq("id", id).eq("office_id", ctx.officeId);
  await done(caseId, sent ? "إرسال مراسلة إلى طرف" : "إلغاء علامة الإرسال");
}

export async function setReply(caseId: string, id: string, type: "partial" | "full" | null, date: string | null, note: string | null = null) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase
    .from("question_letters")
    .update({ reply_type: type, reply_date: type ? date : null, reply_note: note })
    .eq("id", id)
    .eq("office_id", ctx.officeId);
  await done(caseId, type === "full" ? "اكتمال رد الطرف" : type === "partial" ? "رد جزئي من الطرف" : "إلغاء تسجيل الرد");
}

export async function extendLetter(caseId: string, id: string, due: string) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("question_letters").update({ due }).eq("id", id).eq("office_id", ctx.officeId);
  await done(caseId, "تمديد مهلة الرد", { due });
}

export async function deleteLetter(caseId: string, id: string) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("question_letters").delete().eq("id", id).eq("office_id", ctx.officeId);
  await done(caseId, "حذف مراسلة");
}

export async function issueLetterRef(caseId: string, id: string, partyName: string, kind = "questions", label = "أسئلة واستفسارات") {
  const r = await issueRef(caseId, REF_CAT[kind] ?? "كتاب", `${label} — ${partyName}`);
  if (!r?.ok || !r.id) return r;
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("question_letters").update({ ref_id: r.id }).eq("id", id).eq("office_id", ctx.officeId);
  revalidatePath(`/cases/${caseId}`);
  return r;
}

// «المراسلات الإجرائية»: a letter sent to one party (by email from the platform, or recorded after sending it otherwise).
// The letter itself is prepared, numbered and signed in «مستندات ونماذج الخبير»; here only its sending is kept.
export async function recordSent(
  caseId: string,
  m: { kind: string; title: string | null; partyId: string; letterDate: string; needsReply: boolean; days: number; sendTo: "party" | "lawyer"; files: string[] }
): Promise<QRes> {
  const ctx = await getCtx();
  if (ctx.role === "viewer") return { ok: false, text: "حسابك للمشاهدة فقط." };
  const supabase = await createClient();
  const { data: p } = await supabase.from("parties").select("name").eq("id", m.partyId).eq("case_id", caseId).maybeSingle();
  const base = {
    case_id: caseId, office_id: ctx.officeId, party_id: m.partyId, addressee: p ? addressee(p.name) : null,
    letter_date: m.letterDate, days: m.days, due: m.needsReply ? addDays(m.letterDate, m.days) : null, questions: [],
    sent_at: new Date().toISOString(), send_to: m.sendTo,
  };
  let { error } = await supabase.from("question_letters").insert({ ...base, kind: m.kind, title: m.kind === "other" ? m.title : null, needs_reply: m.needsReply, sent_files: m.files });
  // before update 0035 only the questions letters can be kept
  if (error && /kind|needs_reply|title|sent_files/.test(error.message)) {
    if (m.kind !== "questions") return { ok: false, text: NEED_0035 };
    ({ error } = await supabase.from("question_letters").insert(base));
  }
  if (error) return { ok: false, text: error.message };
  await done(caseId, `إرسال مراسلة: ${m.title ?? "مراسلة"}`, { name: p?.name });
  return { ok: true, text: "سُجّلت المراسلة." };
}

// A written reminder for a letter whose reply time has passed: kept under that letter, with a last time to reply;
// the letter's own reply time moves to it, so the alerts follow the new date.
export async function recordReminder(caseId: string, m: { letterId: string; days: number; sendTo: "party" | "lawyer"; files: string[] }): Promise<QRes> {
  const ctx = await getCtx();
  if (ctx.role === "viewer") return { ok: false, text: "حسابك للمشاهدة فقط." };
  const supabase = await createClient();
  const { data: orig } = await supabase.from("question_letters").select("id, party_id, addressee").eq("id", m.letterId).eq("case_id", caseId).eq("office_id", ctx.officeId).maybeSingle();
  if (!orig) return { ok: false, text: "لم يُعثر على المراسلة الأصلية." };
  const today = new Date().toISOString().slice(0, 10);
  const due = addDays(today, m.days);
  const { error } = await supabase.from("question_letters").insert({
    case_id: caseId, office_id: ctx.officeId, party_id: orig.party_id, addressee: orig.addressee, letter_date: today, days: m.days, due, questions: [],
    sent_at: new Date().toISOString(), send_to: m.sendTo, kind: "reminder", title: "تذكير", needs_reply: false, body: `ref:${orig.id}`, sent_files: m.files,
  });
  if (error) return { ok: false, text: /kind|body|needs_reply/.test(error.message) ? NEED_0035 : error.message };
  await supabase.from("question_letters").update({ due, days: m.days }).eq("id", orig.id).eq("office_id", ctx.officeId);
  await done(caseId, "إرسال تذكير بالرد", { name: orig.addressee });
  return { ok: true, text: "سُجّل التذكير." };
}
