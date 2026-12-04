"use server";
// The office's sending mailbox: the expert connects it once; every team member who can edit sends from it.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCtx } from "@/lib/office";
import { getSettings } from "@/lib/settings";
import { PROVIDER_NAME, sendWith, seal, unseal, type Provider } from "@/lib/mail";
import type { MailAtt } from "@/lib/docx";

export type MailBox = { provider: Provider; name: string; email: string } | null;
export type OfficeMail = { box: MailBox; cc: string[]; isAdmin: boolean };

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const split = (s: string) => [...new Set(s.split(/[,;،\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];

async function readBox(officeId: string): Promise<MailBox> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.from("office_mailbox").select("provider, email").eq("office_id", officeId).maybeSingle();
  if (error || !data) return null;
  return { provider: data.provider as Provider, name: PROVIDER_NAME[data.provider as Provider], email: data.email };
}

export async function getOfficeMail(): Promise<OfficeMail> {
  const ctx = await getCtx();
  const [box, st] = await Promise.all([readBox(ctx.officeId), getSettings(ctx.officeId)]);
  return { box, cc: st.mailCc, isAdmin: ctx.realRole === "admin" };
}

export async function disconnectMail() {
  const ctx = await getCtx();
  if (ctx.realRole !== "admin") return;
  const admin = createAdminClient();
  await admin?.from("office_mailbox").delete().eq("office_id", ctx.officeId);
  const supabase = await createClient();
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: "ألغى ربط بريد الإرسال", detail: { side: ctx.mode } });
  revalidatePath("/settings");
}

export async function saveMailCc(_: unknown, form: FormData): Promise<{ ok: boolean; text: string }> {
  const ctx = await getCtx();
  if (ctx.realRole !== "admin") return { ok: false, text: "مدير المكتب وحده يعدّل هذا." };
  const list = split(String(form.get("cc") || ""));
  const bad = list.find((x) => !EMAIL.test(x));
  if (bad) return { ok: false, text: `عنوان بريد غير صحيح: ${bad}` };
  const supabase = await createClient();
  const { data: cur } = await supabase.from("office_settings").select("data").eq("office_id", ctx.officeId).maybeSingle();
  const { error } = await supabase.from("office_settings").upsert({ office_id: ctx.officeId, data: { ...((cur?.data as object) ?? {}), mailCc: list }, updated_at: new Date().toISOString() });
  if (error) return { ok: false, text: "تعذّر الحفظ: " + error.message };
  revalidatePath("/settings");
  return { ok: true, text: list.length ? "تم الحفظ" : "تم الحفظ (لا نسخة تلقائية)" };
}

export async function sendMailNow(
  caseId: string | null,
  m: { to: string[]; cc: string; subject: string; body: string; attachments?: MailAtt[]; files?: { path: string; name: string }[]; what: string }
): Promise<{ ok: boolean; text: string }> {
  const ctx = await getCtx();
  if (ctx.role === "viewer") return { ok: false, text: "حسابك للمشاهدة فقط." };
  const to = [...new Set(m.to.map((x) => x.trim()).filter(Boolean))];
  const cc = split(m.cc).filter((x) => !to.map((t) => t.toLowerCase()).includes(x));
  const bad = [...to, ...cc].find((x) => !EMAIL.test(x));
  if (!to.length) return { ok: false, text: "اختر مرسلاً إليه واحداً على الأقل." };
  if (bad) return { ok: false, text: `عنوان بريد غير صحيح: ${bad}` };
  if (!m.subject.trim()) return { ok: false, text: "اكتب موضوع الإيميل." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, text: "الإرسال المباشر غير مفعّل على المنصة." };
  const [{ data: acc }, { data: office }] = await Promise.all([
    admin.from("office_mailbox").select("provider, email, token_enc").eq("office_id", ctx.officeId).maybeSingle(),
    admin.from("offices").select("name, expert_name").eq("id", ctx.officeId).maybeSingle(),
  ]);
  if (!acc) return { ok: false, text: "لم يُربط بريد الإرسال للمكتب بعد. يربطه مدير المكتب من الإعدادات ← البريد الإلكتروني." };

  let refresh: string;
  try {
    refresh = unseal(acc.token_enc);
  } catch {
    return { ok: false, text: "انتهى ربط بريد المكتب. يعيد مدير المكتب ربطه من الإعدادات ← البريد الإلكتروني." };
  }
  const fromName = office?.expert_name || office?.name || undefined;
  // stored PDFs (judgment, signed letter, other files) are read from the case's storage folder, never from the page
  const attachments: MailAtt[] = [...(m.attachments ?? [])];
  if (m.files?.length) {
    const supabase = await createClient();
    for (const f of m.files) {
      if (!f.path.startsWith(ctx.officeId + "/")) return { ok: false, text: "مرفق غير صالح." };
      const { data, error } = await supabase.storage.from("case-files").download(f.path);
      if (error || !data) return { ok: false, text: `تعذّر قراءة المرفق «${f.name}».` };
      attachments.push({ name: f.name, type: "application/pdf", b64: Buffer.from(await data.arrayBuffer()).toString("base64") });
    }
  }
  const bytes = attachments.reduce((n, a) => n + (a.b64.length * 3) / 4, 0);
  if (bytes > 24 * 1048576) return { ok: false, text: "المرفقات أكبر من حد البريد (25 ميغابايت). ألغِ بعضها وضع رابط WeTransfer في النص." };
  const r = await sendWith(acc.provider as Provider, refresh, { to, cc, subject: m.subject.trim(), body: m.body, attachments, fromName, fromEmail: acc.email });
  if (!r.ok) {
    console.error("mail send", acc.provider, r.error);
    // a mailbox that cannot send is removed, so the settings page offers to connect it again
    if (r.reconnect) await admin.from("office_mailbox").delete().eq("office_id", ctx.officeId);
    return {
      ok: false,
      text: r.reconnect
        ? `ربط بريد المكتب لم يكتمل فأُلغي. يعيد مدير المكتب ربطه من الإعدادات ← البريد الإلكتروني، ويعلّم خانة الإرسال في صفحة ${acc.provider === "google" ? "Google" : "Microsoft"}.`
        : `لم يُرسَل الإيميل: ${r.error}`,
    };
  }
  if (r.refresh) await admin.from("office_mailbox").update({ token_enc: seal(r.refresh), updated_at: new Date().toISOString() }).eq("office_id", ctx.officeId);

  const supabase = await createClient();
  await supabase.from("activity").insert({
    office_id: ctx.officeId,
    action: `أرسل إيميل ${m.what}`,
    case_id: caseId,
    detail: { name: `من ${acc.email} إلى ${to.join("، ")}${cc.length ? ` · نسخة: ${cc.join("، ")}` : ""}${attachments.length ? ` · ${attachments.map((a) => a.name).join("، ")}` : ""}` },
  });
  return { ok: true, text: `أُرسل الإيميل من ${acc.email} ✓` };
}
