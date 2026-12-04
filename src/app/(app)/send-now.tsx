"use client";
// "Send now" from the office's connected Gmail/Outlook, with a second click to confirm (a sent email cannot be taken back).
import { useEffect, useState } from "react";
import Link from "next/link";
import type { MailAtt } from "@/lib/docx";
import { getOfficeMail, sendMailNow, type OfficeMail } from "./mail-actions";

// files: PDFs already in the case's storage folder, read by the server when sending
export type Outgoing = { to: string[]; cc: string; subject: string; body: string; attachments?: MailAtt[]; files?: { path: string; name: string }[]; what: string };

// The office mailbox and the automatic CC list, fetched once per email window.
export function useOfficeMail() {
  const [m, setM] = useState<OfficeMail | null | undefined>(undefined);
  useEffect(() => {
    getOfficeMail().then(setM, () => setM(null));
  }, []);
  return m;
}

// Fills the CC field once with the office's automatic copies (the user can still edit it).
export function useAutoCc(mail: OfficeMail | null | undefined, setCc: (f: (v: string) => string) => void) {
  const [done, setDone] = useState(false);
  if (!done && mail) {
    setDone(true);
    if (mail.cc.length) setCc((v) => [...new Set([...v.split(/[,;،\s]+/).filter(Boolean), ...mail.cc])].join(", "));
  }
}

export default function SendNow({ mail, caseId, prepare, onSent, disabled }: { mail: OfficeMail | null | undefined; caseId: string | null; prepare: () => Promise<Outgoing | string>; onSent: () => void; disabled?: boolean }) {
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!arm) return;
    const t = setTimeout(() => setArm(false), 6000);
    return () => clearTimeout(t);
  }, [arm]);

  if (!mail) return null;
  const box = mail.box;
  if (!box)
    return mail.isAdmin ? (
      <Link href="/settings?tab=mail" className="rounded-lg border border-dashed border-line px-4 py-2 text-sm text-muted hover:border-brand hover:text-brand">
        ✉ اربط بريد المكتب للإرسال المباشر
      </Link>
    ) : null;

  async function go() {
    if (!arm) return setArm(true);
    setArm(false);
    setBusy(true);
    setMsg(null);
    try {
      const m = await prepare();
      if (typeof m === "string") throw new Error(m);
      const r = await sendMailNow(caseId, m);
      setMsg(r);
      if (r.ok) setTimeout(onSent, 900);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || "تعذّر الإرسال." });
    }
    setBusy(false);
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <button
        disabled={busy || disabled}
        onClick={go}
        className={`rounded-lg px-5 py-2 font-semibold text-white disabled:opacity-60 ${arm ? "bg-red-700 hover:bg-red-800" : "bg-brand hover:opacity-90"}`}
        title={`يُرسل من ${box.email} ويُحفظ في «المرسل» في ${box.name}`}
      >
        {busy ? "جارٍ الإرسال…" : arm ? "اضغط مرة أخرى لتأكيد الإرسال" : `✉ إرسال الآن من ${box.email}`}
      </button>
      {msg && <span className={`text-sm ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</span>}
    </div>
  );
}
