"use client";
// Email to the parties about a meeting or an inspection: pick recipients (party and/or lawyer),
// the text is filled from the office template, then download an Outlook draft or copy the text.
import { useMemo, useState } from "react";
import type { Case, Ev, Party } from "@/lib/cases";
import { ARB_EV_TPL, EV_TPL, evMailVars, fillTpl, invitedOf, type OfficeInfo, type Reach } from "@/lib/docs";
import { buildEml, safeName, saveBlob } from "@/lib/docx";

import { Modal, inputCls } from "@/components/ui";
import SendNow, { MailHead, useAutoCc, useOfficeMail } from "../../send-now";
import { logEventMail } from "../q-actions";
import { pRole, rolesOf } from "@/lib/parties";

type Rc = { key: string; email: string; label: string; parties: Party[]; lawyer: boolean };

// arb: an arbitration file — the tribunal's wording, signed with the arbitrator's name and role in the tribunal
// record: how the sent email is kept in the file's register (expertise: «المراسلات الإجرائية»; arbitration: its own register)
export default function EventMail({ c, e, office, onClose, arb, record }: { c: Case; e: Ev; office: OfficeInfo; onClose: () => void; arb?: { sign: string }; record?: (to: string) => Promise<unknown> }) {
  const invited = invitedOf(c, e);
  // one line per address: a lawyer acting for several parties appears once, naming them all
  const rc: Rc[] = useMemo(() => {
    const own = invited.filter((p) => p.email).map((p) => ({ key: p.id + "p", email: p.email!, label: `${pRole(p)}: ${p.name}`, parties: [p], lawyer: false }));
    const law = new Map<string, Party[]>();
    invited.filter((p) => p.lawyer_email).forEach((p) => law.set(p.lawyer_email!.toLowerCase(), [...(law.get(p.lawyer_email!.toLowerCase()) ?? []), p]));
    const agents = [...law.entries()].map(([em, ps]) => ({ key: "l" + em, email: ps[0].lawyer_email!, label: `وكيل ${rolesOf(ps)}: ${ps[0].lawyer ?? ""}`, parties: ps, lawyer: true }));
    return [...own, ...agents];
  }, [invited]);
  const [sel, setSel] = useState<string[]>(rc.map((r) => r.key));
  const [extra, setExtra] = useState("");
  const [cc, setCc] = useState("");
  const mail = useOfficeMail();
  useAutoCc(mail, setCc);
  const [edited, setEdited] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");
  const [drafted, setDrafted] = useState(false);

  // the greeting follows the chosen recipients: a lawyer who is chosen alone is addressed as the party's agent
  const chosen = rc.filter((r) => sel.includes(r.key));
  const addressees = invited.filter((p) => !chosen.length || chosen.some((r) => r.parties.some((x) => x.id === p.id)));
  // how each party is reached: itself, its agent, or both (the greeting names each, grouped per lawyer)
  const how = (p: Party): Reach | null => {
    if (!chosen.length) return "both";
    const me = chosen.some((r) => !r.lawyer && r.parties.some((x) => x.id === p.id)), ag = chosen.some((r) => r.lawyer && r.parties.some((x) => x.id === p.id));
    return me && ag ? "both" : ag ? "lawyer" : me ? "party" : null;
  };
  const tpl = arb ? ARB_EV_TPL[e.type] ?? ARB_EV_TPL["جلسة استماع"] : EV_TPL[e.type as "اجتماع" | "معاينة"] ?? EV_TPL["اجتماع"];
  const vars = { ...evMailVars(c, e, office, addressees, how), ...(arb ? { اسم_الخبير: arb.sign } : {}) };
  const auto = { subject: fillTpl(tpl.subject, vars), body: fillTpl(tpl.body, vars) };
  const [subject, setSubject] = useState(auto.subject);
  const [body, setBody] = useState(auto.body);
  const subj = edited ? subject : auto.subject;
  const text = edited ? body : auto.body;

  const keep = () => (record ?? ((to: string) => logEventMail(c.id, e.id, `${e.type} ${e.date.replace(/-/g, ".")}`, to, [])))(addressees.map((p) => p.name).join("، ") || toList().join("، "));
  const toList = () => [...new Set([...chosen.map((r) => r.email), ...extra.split(/[,;،\s]+/).map((x) => x.trim()).filter(Boolean)])];
  function download() {
    const to = toList();
    if (!to.length) return setErr("اختر مرسلاً إليه واحداً على الأقل، أو اكتب بريداً إضافياً.");
    const eml = buildEml(to, cc.trim(), subj, text);
    saveBlob(safeName(`${e.type} ${c.case_no ?? ""} ${e.date}`) + ".eml", new Blob([eml], { type: "message/rfc822" }));
    // not sent yet: the appointment turns «أُرسل» once the user confirms he sent it from Outlook
    setDrafted(true);
  }
  async function copy(t: string, ok: string) {
    try {
      await navigator.clipboard.writeText(t);
      setCopied(ok);
    } catch {
      setCopied("تعذّر النسخ، حدّد النص وانسخه يدوياً.");
    }
  }
  const mailto = `mailto:${toList().join(",")}?subject=${encodeURIComponent(subj)}${cc ? `&cc=${encodeURIComponent(cc)}` : ""}&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`;

  return (
    <Modal title={`إيميل ${e.type} · ${e.date.replace(/-/g, ".")}`} onClose={onClose} width="max-w-3xl">
      <div className="">
      <MailHead mail={mail} cc={cc} setCc={setCc}>
        {rc.map((r) => (
          <label key={r.key} className="flex flex-wrap items-center gap-2">
            <input type="checkbox" checked={sel.includes(r.key)} onChange={(ev) => setSel(ev.target.checked ? [...sel, r.key] : sel.filter((k) => k !== r.key))} />
            {r.label} <span dir="ltr" className="text-muted">{r.email}</span>
          </label>
        ))}
        {invited.filter((p) => p.lawyer && !p.lawyer_email).map((p) => (
          <p key={p.id + "nl"} className="text-amber-700">لـ{p.name} وكيل ({p.lawyer}) دون بريد مسجّل: أضفه ليصله ما يُرسل للطرف.</p>
        ))}
        {!rc.length && <p className="text-amber-700">لا يوجد بريد مسجّل للأطراف المدعوّين ولا لوكلائهم. أضفه من {arb ? "أطراف التحكيم" : "بيانات الدعوى"}، أو اكتبه أدناه.</p>}
        <input dir="ltr" value={extra} onChange={(ev) => setExtra(ev.target.value)} placeholder="بريد آخر (افصل بفاصلة)" className={inputCls} />
      </MailHead>
      </div>
      <label className="mt-3 block text-sm">
        <span className="text-muted">الموضوع</span>
        <input value={subj} onChange={(ev) => { setSubject(ev.target.value); setBody(text); setEdited(true); }} className={inputCls} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">النص {edited ? "" : "(يتغيّر المخاطَب تلقائياً حسب من تختار أعلاه)"}</span>
        <textarea rows={14} value={text} onChange={(ev) => { setBody(ev.target.value); setSubject(subj); setEdited(true); }} className={inputCls + " leading-7"} />
      </label>
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      {copied && <p className="mt-2 text-sm text-green-700">{copied}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <SendNow
          mail={mail}
          caseId={c.id}
          prepare={async () => (toList().length ? { to: toList(), cc: cc.trim(), subject: subj, body: text, what: `${e.type} ${e.date.replace(/-/g, ".")}` } : "اختر مرسلاً إليه واحداً على الأقل، أو اكتب بريداً إضافياً.")}
          onSent={() => { void keep(); onClose(); }}
        />
        <button onClick={download} className="rounded-lg bg-ink px-5 py-2 font-semibold text-white hover:bg-ink-hover">
          تنزيل مسودة Outlook
        </button>
        <a href={mailto} onClick={() => setDrafted(true)} className="rounded-lg border border-line px-4 py-2 hover:border-brand">
          فتح ببرنامج البريد
        </a>
        <button onClick={() => copy(toList().join("; "), "نُسخت الإيميلات")} className="rounded-lg border border-line px-4 py-2 hover:border-brand">
          نسخ الإيميلات
        </button>
        <button onClick={() => copy(subj + "\n\n" + text, "نُسخ الموضوع والنص")} className="rounded-lg border border-line px-4 py-2 hover:border-brand">
          نسخ النص
        </button>
      </div>
      {drafted && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-background p-3 text-sm">
          <span className="flex-1">بعد أن ترسله من برنامج البريد، سجّله هنا ليتحوّل الموعد إلى «أُرسل».</span>
          <button onClick={() => { void keep(); onClose(); }} className="rounded-lg bg-emerald-700 px-4 py-1.5 font-semibold text-white hover:bg-emerald-800">
            ✓ أرسلته — سجّل الإرسال
          </button>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">«إرسال الآن» يرسل مباشرة من بريد المكتب المربوط. «تنزيل مسودة Outlook» ينزّل ملفاً تفتحه فيظهر في Outlook رسالةً جاهزة، وأنت من يضغط «إرسال». «فتح ببرنامج البريد» أسرع لكنه قد يقصّ النص العربي الطويل.</p>
    </Modal>
  );
}
