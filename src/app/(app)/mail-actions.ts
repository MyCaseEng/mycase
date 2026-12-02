"use server";
// Sending an email from the connected mailbox, and the mailbox's status.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCtx } from "@/lib/office";
import { PROVIDER_NAME, sendWith, seal, unseal, type Provider } from "@/lib/mail";
import type { MailAtt } from "@/lib/docx";

export type MailBox = { provider: Provider; name: string; email: string } | null;

export async function getMailBox(): Promise<MailBox> {
  const ctx = await getCtx();
  const supabase = await createClient();
  const { data, error } = await supabase.from("mail_accounts").select("provider, email").eq("user_id", ctx.userId).maybeSingle();
  if (error || !data) return null;
  return { provider: data.provider as Provider, name: PROVIDER_NAME[data.provider as Provider], email: data.email };
}

export async function disconnectMail() {
  const ctx = await getCtx();
  const admin = createAdminClient();
  await admin?.from("mail_accounts").delete().eq("user_id", ctx.userId);
  revalidatePath("/settings");
}

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

export async function sendMailNow(
  caseId: string | null,
  m: { to: string[]; cc: string; subject: string; body: string; attachments?: MailAtt[]; what: string }
): Promise<{ ok: boolean; text: string }> {
  const ctx = await getCtx();
  if (ctx.role === "viewer") return { ok: false, text: "حسابك للمشاهدة فقط." };
  const to = [...new Set(m.to.map((x) => x.trim()).filter(Boolean))];
  const cc = [...new Set(m.cc.split(/[,;،\s]+/).map((x) => x.trim()).filter(Boolean))];
  const bad = [...to, ...cc].find((x) => !EMAIL.test(x));
  if (!to.length) return { ok: false, text: "اختر مرسلاً إليه واحداً على الأقل." };
  if (bad) return { ok: false, text: `عنوان بريد غير صحيح: ${bad}` };
  if (!m.subject.trim()) return { ok: false, text: "اكتب موضوع الإيميل." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, text: "الإرسال المباشر غير مفعّل على المنصة." };
  const { data: acc } = await admin.from("mail_accounts").select("provider, email, token_enc").eq("user_id", ctx.userId).maybeSingle();
  if (!acc) return { ok: false, text: "لم تربط بريدك بعد. اربطه من الإعدادات ← البريد الإلكتروني." };

  let refresh: string;
  try {
    refresh = unseal(acc.token_enc);
  } catch {
    return { ok: false, text: "انتهى ربط البريد. أعد ربطه من الإعدادات ← البريد الإلكتروني." };
  }
  const r = await sendWith(acc.provider as Provider, refresh, { to, cc, subject: m.subject.trim(), body: m.body, attachments: m.attachments ?? [], fromName: ctx.displayName || undefined, fromEmail: acc.email });
  if (!r.ok) {
    console.error("mail send", acc.provider, r.error);
    // a connection that cannot send is removed, so the settings page offers to connect again
    if (r.reconnect) await admin.from("mail_accounts").delete().eq("user_id", ctx.userId);
    return {
      ok: false,
      text: r.reconnect
        ? `ربط البريد لم يكتمل فأُلغي. أعد ربطه من الإعدادات ← البريد الإلكتروني، وعلّم خانة الإرسال في صفحة ${acc.provider === "google" ? "Google" : "Microsoft"}.`
        : `لم يُرسَل الإيميل: ${r.error}`,
    };
  }
  if (r.refresh) await admin.from("mail_accounts").update({ token_enc: seal(r.refresh), updated_at: new Date().toISOString() }).eq("user_id", ctx.userId);

  const supabase = await createClient();
  await supabase.from("activity").insert({
    office_id: ctx.officeId,
    action: `أرسل إيميل ${m.what}`,
    case_id: caseId,
    detail: { name: `من ${acc.email} إلى ${[...to, ...cc].join("، ")}${m.attachments?.length ? ` · ${m.attachments.map((a) => a.name).join("، ")}` : ""}` },
  });
  return { ok: true, text: `أُرسل الإيميل من ${acc.email} ✓` };
}
