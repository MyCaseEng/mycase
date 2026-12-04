import "server-only";
// Sending email from the user's own Gmail or Outlook mailbox (OAuth). The platform never sees the password:
// the provider gives a refresh token, kept encrypted in mail_accounts, used only to send.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { buildEml, mailHtml, type MailAtt } from "@/lib/docx";

export type Provider = "google" | "microsoft";
export const PROVIDERS: Provider[] = ["google", "microsoft"];
export const PROVIDER_NAME: Record<Provider, string> = { google: "Gmail", microsoft: "Outlook" };

const CFG = {
  google: {
    id: () => process.env.GOOGLE_CLIENT_ID,
    secret: () => process.env.GOOGLE_CLIENT_SECRET,
    auth: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "openid email https://www.googleapis.com/auth/gmail.send",
  },
  microsoft: {
    id: () => process.env.MS_CLIENT_ID,
    secret: () => process.env.MS_CLIENT_SECRET,
    auth: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    token: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scope: "openid email offline_access User.Read Mail.Send",
  },
} as const;

export const isProvider = (p: string): p is Provider => p === "google" || p === "microsoft";
export const providerReady = (p: Provider) => !!(CFG[p].id() && CFG[p].secret());

export function authUrl(p: Provider, redirect: string, state: string) {
  const q = new URLSearchParams({ client_id: CFG[p].id()!, redirect_uri: redirect, response_type: "code", scope: CFG[p].scope, state });
  const more: Record<string, string> = p === "google" ? { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } : { response_mode: "query", prompt: "select_account" };
  for (const [k, v] of Object.entries(more)) q.set(k, v);
  return `${CFG[p].auth}?${q}`;
}

type Tok = { access_token?: string; refresh_token?: string; id_token?: string; scope?: string; error?: string; error_description?: string };
async function tokenCall(p: Provider, body: Record<string, string>): Promise<Tok> {
  const res = await fetch(CFG[p].token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CFG[p].id()!, client_secret: CFG[p].secret()!, ...body }),
    cache: "no-store",
  });
  return (await res.json().catch(() => ({ error: "bad_response" }))) as Tok;
}

// After the user agreed on the provider's page: the mailbox address and a refresh token.
export async function exchangeCode(p: Provider, code: string, redirect: string): Promise<{ email: string; refresh: string } | { error: string }> {
  const t = await tokenCall(p, { grant_type: "authorization_code", code, redirect_uri: redirect, ...(p === "microsoft" ? { scope: CFG[p].scope } : {}) });
  if (!t.access_token || !t.refresh_token) return { error: t.error_description || t.error || "no_token" };
  // Google lets the user untick the send permission on its consent page: without it nothing can be sent
  const need = p === "google" ? "gmail.send" : "mail.send";
  if (t.scope && !t.scope.toLowerCase().includes(need)) return { error: "no_scope" };
  let email = "";
  if (p === "google" && t.id_token) {
    try {
      email = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString("utf8")).email ?? "";
    } catch {}
  } else if (p === "microsoft") {
    const me = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", { headers: { Authorization: `Bearer ${t.access_token}` }, cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    email = me.mail || me.userPrincipalName || "";
  }
  if (!email) return { error: "no_email" };
  return { email: email.toLowerCase(), refresh: t.refresh_token };
}

/* ---- the stored token, encrypted (AES-256-GCM) ---- */
const key = () => {
  const k = process.env.MAIL_TOKEN_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!k) throw new Error("no key");
  return createHash("sha256").update("caseorder-mail:" + k).digest();
};
export function seal(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}
export function unseal(s: string) {
  const [iv, tag, enc] = s.split(".").map((x) => Buffer.from(x, "base64"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

export type Outgoing = { to: string[]; cc: string[]; subject: string; body: string; attachments: MailAtt[]; fromName?: string; fromEmail?: string };

// Sends one message. Returns the refresh token to keep if the provider issued a new one (Microsoft rotates it).
export async function sendWith(p: Provider, refresh: string, m: Outgoing): Promise<{ ok: true; refresh?: string } | { ok: false; error: string; reconnect?: boolean }> {
  const t = await tokenCall(p, { grant_type: "refresh_token", refresh_token: refresh, ...(p === "microsoft" ? { scope: CFG[p].scope } : {}) });
  if (!t.access_token) return { ok: false, error: t.error_description || t.error || "token", reconnect: t.error === "invalid_grant" };
  const auth = { Authorization: `Bearer ${t.access_token}` };
  let res: Response;
  if (p === "google") {
    // the sender's name with the address (a bare address looks less trustworthy to mail filters)
    const from = m.fromEmail ? (m.fromName ? `=?UTF-8?B?${Buffer.from(m.fromName, "utf8").toString("base64")}?= <${m.fromEmail}>` : m.fromEmail) : undefined;
    // the upload endpoint takes the whole message (up to 35 MB), attachments included
    const eml = buildEml(m.to, m.cc.join(", "), m.subject, m.body, m.attachments, false, from);
    res = await fetch("https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media", { method: "POST", headers: { ...auth, "Content-Type": "message/rfc822" }, body: eml, cache: "no-store" });
  } else {
    const rc = (a: string[]) => a.map((address) => ({ emailAddress: { address } }));
    const att = (a: MailAtt) => ({ "@odata.type": "#microsoft.graph.fileAttachment", name: a.name, contentType: a.type, contentBytes: a.b64 });
    const base = { subject: m.subject, body: { contentType: "HTML", content: mailHtml(m.body) }, toRecipients: rc(m.to), ccRecipients: rc(m.cc) };
    const size = (a: MailAtt) => (a.b64.length * 3) / 4;
    if (m.attachments.reduce((n, a) => n + size(a), 0) <= 2.5 * 1048576) {
      res = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ message: { ...base, attachments: m.attachments.map(att) }, saveToSentItems: true }), cache: "no-store" });
    } else {
      // large attachments: a draft, each big file uploaded in pieces, then the draft is sent
      const G = "https://graph.microsoft.com/v1.0/me/messages";
      const d = await fetch(G, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(base), cache: "no-store" });
      if (!d.ok) res = d;
      else {
        const { id } = (await d.json()) as { id: string };
        let fail: Response | null = null;
        for (const a of m.attachments) {
          if (fail) break;
          if (size(a) <= 2.5 * 1048576) {
            const r = await fetch(`${G}/${id}/attachments`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(att(a)), cache: "no-store" });
            if (!r.ok) fail = r;
            continue;
          }
          const buf = Buffer.from(a.b64, "base64");
          const s = await fetch(`${G}/${id}/attachments/createUploadSession`, {
            method: "POST",
            headers: { ...auth, "Content-Type": "application/json" },
            body: JSON.stringify({ AttachmentItem: { attachmentType: "file", name: a.name, size: buf.length, contentType: a.type } }),
            cache: "no-store",
          });
          if (!s.ok) { fail = s; break; }
          const { uploadUrl } = (await s.json()) as { uploadUrl: string };
          const CH = 10 * 327680; // pieces in multiples of 320 KiB
          for (let i = 0; i < buf.length; i += CH) {
            const part = buf.subarray(i, Math.min(buf.length, i + CH));
            const u = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Length": String(part.length), "Content-Range": `bytes ${i}-${i + part.length - 1}/${buf.length}` }, body: part, cache: "no-store" });
            if (!u.ok) { fail = u; break; }
          }
        }
        res = fail ?? (await fetch(`${G}/${id}/send`, { method: "POST", headers: auth, cache: "no-store" }));
        if (fail) await fetch(`${G}/${id}`, { method: "DELETE", headers: auth, cache: "no-store" }).catch(() => null);
      }
    }
  }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    const msg: string = j?.error?.message || j?.error_description || `HTTP ${res.status}`;
    return { ok: false, error: msg, reconnect: res.status === 401 || /insufficient|scope|permission/i.test(msg) };
  }
  return { ok: true, refresh: t.refresh_token && t.refresh_token !== refresh ? t.refresh_token : undefined };
}
