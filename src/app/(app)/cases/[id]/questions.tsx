"use client";
// «المراسلات الإجرائية»: sending and following up — never writing. The letter is prepared, numbered and exported in
// «مستندات ونماذج الخبير», signed and scanned to PDF; here one picks the kind and the party, attaches the files,
// checks the email (its text follows the kind and the party) and sends. Each letter stays in the register with its
// status: sent, and — when a reply is expected — partial or full reply. Appointment emails are recorded here too.
import { useState, useTransition, useMemo } from "react";
import type { Case, Party, QLetter } from "@/lib/cases";
import type { Ref } from "@/lib/refs";
import { fmtD, dayDiff, days, todayStr, caseRef } from "@/lib/format";
import { Field, Modal, Msg, inputCls } from "@/components/ui";
import Confirm2 from "@/components/confirm2";
import { updateLetter, markSent, setReply, deleteLetter, recordSent, recordReminder, type QRes } from "../q-actions";
import { CORR_KINDS, corrLabel, needsReply, reminderOf, type CorrKind } from "@/lib/corr";
import type { CaseSettings } from "./view";
import { attachmentLines, corrMailText, groupAddr, type OfficeInfo, type Reach } from "@/lib/docs";
import { buildEml, safeName, saveBlob } from "@/lib/docx";
import SendNow, { MailHead, useAutoCc, useOfficeMail } from "../../send-now";
import MailFiles, { allBytes, forSending, type MailFile } from "./mail-files";
import { groupsOf, pRole, rolesOf } from "@/lib/parties";

const panel = "rounded-2xl border border-line bg-white p-5";
const REPLY_BY_DEFAULT: Record<string, boolean> = { questions: true, start: true, docs_request: true, clarify: true, minutes: false, other: false };
const LETTER_WORD: Record<string, string> = { questions: "الأسئلة والاستفسارات", start: "الإخطار ببدء المأمورية" };

export default function QuestionsPanel({ c, letters, settings, office, canWrite }: { c: Case; letters: QLetter[]; refs: Ref[]; settings: CaseSettings; office: OfficeInfo; canWrite: boolean }) {
  const [compose, setCompose] = useState(false);
  const [edit, setEdit] = useState<QLetter | null>(null);
  const [remind, setRemind] = useState<QLetter | null>(null);
  const party = (id: string | null) => c.parties.find((p) => p.id === id);
  // reminders are shown under the letter they follow
  const reminders = (id: string) => letters.filter((x) => reminderOf(x) === id).sort((a, b) => (a.sent_at ?? "").localeCompare(b.sent_at ?? ""));
  const rows = letters.filter((x) => !reminderOf(x)).sort((a, b) => (b.sent_at ?? b.letter_date).localeCompare(a.sent_at ?? a.letter_date));
  return (
    <section id="questions" className={`${panel} scroll-mt-4`}>
      <div className="mb-1 flex items-center gap-3">
        <h2 className="flex-1 font-semibold">المراسلات الإجرائية</h2>
        {canWrite && (
          <button onClick={() => setCompose(true)} className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-background">
            + مراسلة جديدة
          </button>
        )}
      </div>
      <p className="mb-3 text-xs text-muted">إرسال ما جُهّز في «مستندات ونماذج الخبير» إلى الأطراف ومتابعته: يُختار النوع والطرف، وتُرفق الملفات، ويُرسل. وإيميلات المواعيد تُسجَّل هنا تلقائياً.</p>
      {!rows.length ? (
        <p className="text-sm text-muted">لم تُرسل مراسلات إلى الأطراف بعد.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((l) => (
            <Row key={l.id} c={c} l={l} partyName={party(l.party_id)?.name ?? l.addressee ?? "—"} partyRole={pRole(party(l.party_id) ?? { role: "" })} canWrite={canWrite} onEdit={() => setEdit(l)} reminders={reminders(l.id)} onRemind={() => setRemind(l)} />
          ))}
        </div>
      )}
      {compose && <Compose c={c} settings={settings} office={office} onClose={() => setCompose(false)} />}
      {remind && <Compose c={c} settings={settings} office={office} remind={remind} onClose={() => setRemind(null)} />}
      {edit && <EditModal c={c} l={edit} partyName={party(edit.party_id)?.name ?? edit.addressee ?? ""} onClose={() => setEdit(null)} />}
    </section>
  );
}

function Row({ c, l, partyName, partyRole, canWrite, onEdit, reminders = [], onRemind }: { c: Case; l: QLetter; partyName: string; partyRole: string; canWrite: boolean; onEdit: () => void; reminders?: QLetter[]; onRemind?: () => void }) {
  const [pending, start] = useTransition();
  const reply = needsReply(l);
  const ev = l.kind === "event";
  const open = reply && (!l.reply_date || l.reply_type === "partial");
  const left = reply && l.due ? dayDiff(l.due) : null;
  const tone = !reply || !open ? "text-green-700" : left == null ? "" : left < 0 ? "text-red-700 font-semibold" : left <= 1 ? "text-amber-700 font-semibold" : "";
  const sentOn = l.sent_at ? fmtD(l.sent_at.slice(0, 10)) : "";
  const status = !l.sent_at
    ? "لم يُرسل بعد"
    : !reply
      ? `أُرسلت ${sentOn}`
      : l.reply_type === "full"
        ? `اكتمل الرد ${fmtD(l.reply_date)}`
        : l.reply_type === "partial"
          ? `رد جزئي ${fmtD(l.reply_date)}`
          : left != null && left < 0
            ? `انتهت المهلة منذ ${days(left)}`
            : "بانتظار الرد";
  const b = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? "bg-ink hover:bg-ink-hover text-white" : "border border-line hover:bg-background"}`;
  return (
    <div className="@container rounded-xl border border-line p-3">
      <div className="grid items-center gap-3 @3xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_15rem]">
        <div>
          <div className="text-xs text-muted">{ev ? "المدعوون" : partyRole}</div>
          <div className="font-semibold">{partyName}</div>
        </div>
        <div className="text-sm">
          <div className="text-xs font-semibold text-brand">{corrLabel(l)}</div>
          {l.sent_at ? `أُرسلت ${sentOn}` : fmtD(l.letter_date)}
        </div>
        <div className={`text-sm ${tone}`}>
          <div className="text-xs font-normal text-muted">{reply ? "مهلة الرد" : "الحالة"}</div>
          {reply && l.due ? `${fmtD(l.due)} · ${status}` : status}
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {ev ? (
              <span className="text-xs text-muted">أُرسل من «المواعيد»</span>
            ) : (
              <>
                {/* letters made before this register were marked sent by hand */}
                {!l.sent_at && (
                  <button disabled={pending} onClick={() => start(() => markSent(c.id, l.id, true))} className={b(false)}>
                    تم الإرسال
                  </button>
                )}
                {/* the reply time has passed: a written reminder, with a last time to reply */}
                {open && left != null && left < 0 && onRemind && (
                  <button onClick={onRemind} className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-800 hover:bg-red-100">
                    ✉ تذكير
                  </button>
                )}
                {reply && l.sent_at && (
                  <>
                    <button disabled={pending} onClick={() => start(() => setReply(c.id, l.id, l.reply_type === "partial" ? null : "partial", todayStr()))} className={b(l.reply_type === "partial")}>
                      رد جزئي
                    </button>
                    <button disabled={pending} onClick={() => start(() => setReply(c.id, l.id, l.reply_type === "full" ? null : "full", todayStr()))} className={b(l.reply_type === "full")}>
                      اكتمل الرد
                    </button>
                  </>
                )}
              </>
            )}
            <button onClick={onEdit} aria-label="تعديل" className="px-2 text-muted hover:text-brand">
              ✎
            </button>
          </div>
        )}
      </div>
      {(l.sent_files?.length ?? 0) > 0 && <p className="mt-1.5 text-xs text-muted">📎 أُرسل معه: {l.sent_files!.join("، ")}</p>}
      {reminders.map((r) => (
        <p key={r.id} className="mt-1.5 text-xs text-red-800">
          ↩ تذكير كتابي أُرسل {fmtD((r.sent_at ?? "").slice(0, 10) || r.letter_date)}{r.due ? ` · مهلة أخيرة حتى ${fmtD(r.due)}` : ""}
          {(r.sent_files?.length ?? 0) > 0 ? ` · 📎 ${r.sent_files!.join("، ")}` : ""}
        </p>
      ))}
    </div>
  );
}

// a new correspondence: kind, party, its emails, the attachments, the email text — then send (or record)
// remind: a written reminder for that letter (its reply time has passed): same party, a last time to reply
function Compose({ c, settings, office, onClose, remind }: { c: Case; settings: CaseSettings; office: OfficeInfo; onClose: () => void; remind?: QLetter }) {
  const parties = useMemo(() => [...c.parties].sort((a, b) => a.side - b.side || a.sort - b.sort), [c.parties]);
  const [kind, setKind] = useState<CorrKind>(remind ? "reminder" : "questions");
  const [title, setTitle] = useState("");
  // the addressees: each party, or the parties addressed together (one lawyer for several, or one acting for others)
  const groups = useMemo(() => groupsOf(parties), [parties]);
  const [partyId, setPartyId] = useState((remind ? groups.find((x) => x.some((y) => y.id === remind.party_id)) : groups[0])?.[0]?.id ?? "");
  const g = useMemo(() => groups.find((x) => x[0].id === partyId) ?? [], [groups, partyId]);
  const p = g[0] as Party | undefined;
  // one line per address: a lawyer acting for several parties appears once
  const rc = useMemo(() => {
    const own = g.filter((x) => x.email).map((x) => ({ key: "p" + x.id, email: x.email!, label: `${pRole(x)}: ${x.name}`, ps: [x], lawyer: false }));
    const law = new Map<string, Party[]>();
    g.filter((x) => x.lawyer_email).forEach((x) => law.set(x.lawyer_email!.toLowerCase(), [...(law.get(x.lawyer_email!.toLowerCase()) ?? []), x]));
    return [...own, ...[...law.entries()].map(([em, ps]) => ({ key: "l" + em, email: ps[0].lawyer_email!, label: `وكيل ${rolesOf(ps)}: ${ps[0].lawyer ?? ""}`, ps, lawyer: true }))];
  }, [g]);
  const [needs, setNeeds] = useState(true); // a reminder always has a last time to reply
  const [daysN, setDaysN] = useState(remind ? 3 : settings.defaultReplyDays);
  const [off, setOff] = useState<string[]>([]); // addresses unticked by hand; a party with an agent: both are ticked
  const [extra, setExtra] = useState("");
  const [cc, setCc] = useState("");
  const mail = useOfficeMail();
  useAutoCc(mail, setCc);
  const [tempId] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now())));
  const [files, setFiles] = useState<MailFile[]>([]);
  const [edited, setEdited] = useState<{ subject?: string; body?: string }>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const label = remind ? "تذكير" : kind === "other" ? title.trim() || "مراسلة" : CORR_KINDS.find(([k]) => k === kind)?.[1] ?? "";

  const pickParty = (id: string) => {
    setPartyId(id);
    setOff([]);
    setEdited({});
  };
  const chosen = rc.filter((r) => !off.includes(r.key));
  const how = (x: Party): Reach | null => {
    if (!chosen.length) return "party";
    const me = chosen.some((r) => !r.lawyer && r.ps.some((y) => y.id === x.id)), ag = chosen.some((r) => r.lawyer && r.ps.some((y) => y.id === x.id));
    return me && ag ? "both" : ag ? "lawyer" : me ? "party" : x.email || x.lawyer_email ? null : "party";
  };
  const pickKind = (k: CorrKind) => {
    setKind(k);
    setNeeds(REPLY_BY_DEFAULT[k] ?? false);
    setEdited({});
  };
  const viaLawyer = g.length > 0 && g.every((x) => how(x) === "lawyer");
  const due = needs ? new Date(new Date(todayStr() + "T00:00:00Z").getTime() + daysN * 86400000).toISOString().slice(0, 10) : null;
  const virtual = { id: "", party_id: partyId, addressee: null, letter_date: todayStr(), days: daysN, due, questions: [], ref_id: null, sent_at: null, reply_type: null, reply_date: null, reply_note: null, kind, title, needs_reply: needs } as QLetter;
  const autoBody = p ? corrMailText(c, virtual, label, office, groupAddr(g, how), attachmentLines(files, remind ? corrLabel(remind) : LETTER_WORD[kind] ?? label, ""), remind) : "";
  const subject = edited.subject ?? (remind ? `تذكير: ${corrLabel(remind)} في الدعوى رقم ${caseRef(c)}` : `${label} في الدعوى رقم ${caseRef(c)}`);
  const body = edited.body ?? autoBody;
  const toList = () => [...new Set([...chosen.map((r) => r.email), ...extra.split(/[,;،\s]+/).map((x) => x.trim()).filter(Boolean)])];
  const check = () => (!p ? "اختر الطرف." : kind === "other" && !title.trim() ? "اكتب نوع المراسلة." : "");
  const record = () =>
    remind
      ? recordReminder(c.id, { letterId: remind.id, days: daysN, sendTo: viaLawyer ? "lawyer" : "party", files: files.filter((f) => f.on).map((f) => f.name) })
      : recordSent(c.id, { kind, title: label, partyId, letterDate: todayStr(), needsReply: needs, days: daysN, sendTo: viaLawyer ? "lawyer" : "party", files: files.filter((f) => f.on).map((f) => f.name) });

  async function download() {
    const e = check() || (!toList().length ? "اكتب بريد المرسل إليه." : "");
    if (e) return setErr(e);
    setBusy(true);
    try {
      saveBlob(safeName(`إيميل ${subject}`).slice(0, 80) + ".eml", new Blob([buildEml(toList(), cc, subject, body, await allBytes(files))], { type: "message/rfc822" }));
      const r = await record();
      if (!r?.ok) return setErr(r?.text ?? "");
      onClose();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function recordOnly() {
    const e = check();
    if (e) return setErr(e);
    setBusy(true);
    const r = await record();
    setBusy(false);
    if (!r?.ok) return setErr(r?.text ?? "");
    onClose();
  }

  return (
    <Modal title={remind ? `تذكير بالرد: ${corrLabel(remind)}` : "مراسلة جديدة"} onClose={onClose} width="max-w-3xl">
      {remind && (
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-900">
          انتهت مهلة الرد على {corrLabel(remind)} المرسل {fmtD((remind.sent_at ?? "").slice(0, 10) || remind.letter_date)}{remind.due ? ` (المهلة ${fmtD(remind.due)})` : ""}. يُرسل تذكير كتابي بمهلة أخيرة، ويُسجَّل تحت المراسلة الأصلية، وتتبع التنبيهات المهلة الجديدة.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {!remind && (
        <Field label="نوع المراسلة">
          <select value={kind} onChange={(e) => pickKind(e.target.value as CorrKind)} className={inputCls}>
            {CORR_KINDS.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </Field>
        )}
        <Field label="إلى">
          <select value={partyId} disabled={!!remind} onChange={(e) => pickParty(e.target.value)} className={inputCls}>
            {groups.map((x) => (
              <option key={x[0].id} value={x[0].id}>{x.length === 1 ? `${pRole(x[0])}: ${x[0].name}` : `${rolesOf(x)} (معاً): ${x.map((y) => y.name).join("، ")}`}</option>
            ))}
          </select>
        </Field>
        {kind === "other" && (
          <Field label="اكتب نوع المراسلة" wide>
            <input value={title} onChange={(e) => { setTitle(e.target.value); setEdited({}); }} placeholder="مثال: إخطار بتغيير موعد المعاينة" className={inputCls} />
          </Field>
        )}
        {!remind && (
        <Field label="ينتظر رداً؟">
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={needs} onChange={(e) => { setNeeds(e.target.checked); setEdited({}); }} /> نعم، بمهلة رد
          </label>
        </Field>
        )}
        {needs && (
          <Field label={remind ? "المهلة الأخيرة (أيام)" : "مهلة الرد (أيام)"}>
            <input type="number" min={1} max={60} value={daysN} onChange={(e) => { setDaysN(Math.max(1, Number(e.target.value) || 1)); setEdited({}); }} className={inputCls} />
          </Field>
        )}
      </div>

      <div className="mt-3">
      <MailHead mail={mail} cc={cc} setCc={setCc}>
        {rc.map((r) => (
          <label key={r.key} className="flex flex-wrap items-center gap-2">
            <input type="checkbox" checked={!off.includes(r.key)} onChange={(e) => { setOff(e.target.checked ? off.filter((k) => k !== r.key) : [...off, r.key]); setEdited({}); }} />
            {r.label} <span dir="ltr" className="text-muted">{r.email}</span>
          </label>
        ))}
        {g.filter((x) => x.lawyer && !x.lawyer_email).map((x) => (
          <p key={x.id + "nl"} className="text-amber-700">لـ{x.name} وكيل ({x.lawyer}) دون بريد مسجّل: أضفه من بيانات الدعوى ليصله ما يُرسل للطرف.</p>
        ))}
        {p && !rc.length && <p className="text-amber-700">لا يوجد بريد مسجّل لهذا الطرف ولا لوكيله. أضفه من بيانات الدعوى أو اكتبه أدناه.</p>}
        <input dir="ltr" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="بريد آخر (افصل بفاصلة)" className={inputCls} />
      </MailHead>
      </div>


      <label className="mt-3 block text-sm">
        <span className="text-muted">الموضوع</span>
        <input value={subject} onChange={(e) => setEdited({ ...edited, subject: e.target.value })} className={inputCls} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">النص {edited.body == null ? "(يتغيّر تلقائياً حسب النوع والطرف والمرفقات)" : ""}</span>
        <textarea rows={12} value={body} onChange={(e) => setEdited({ ...edited, body: e.target.value })} className={inputCls + " leading-7"} />
      </label>
      <MailFiles caseId={c.id} letterId={tempId} letterName={`${LETTER_WORD[kind] ?? label}${p ? " - " + p.name.split(" ").slice(0, 3).join(" ") : ""}`} files={files} setFiles={setFiles} judgmentOn={!remind && (kind === "questions" || kind === "start" || kind === "docs_request")} />
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <SendNow
          mail={mail}
          caseId={c.id}
          disabled={busy}
          prepare={async () => {
            const e = check() || (!toList().length ? "اكتب بريد المرسل إليه." : "");
            if (e) return e;
            return { to: toList(), cc, subject, body, ...(await forSending(files)), what: `${label} إلى ${p?.name ?? ""}` };
          }}
          onSent={() => void record().then(onClose)}
        />
        <button disabled={busy} onClick={download} className="rounded-lg bg-ink px-5 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
          تنزيل مسودة Outlook مع المرفقات
        </button>
        <button disabled={busy} onClick={recordOnly} className="rounded-lg border border-line px-4 py-2 hover:border-brand">
          تسجيل فقط (أُرسلت بطريقة أخرى)
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">الخطاب يُجهَّز ويُصدر رقمه من «مستندات ونماذج الخبير»، ثم يوقَّع ويُرفق هنا PDF. بعد الإرسال تُسجَّل المراسلة في السجل بمهلة ردها.</p>
    </Modal>
  );
}

function EditModal({ c, l, partyName, onClose }: { c: Case; l: QLetter; partyName: string; onClose: () => void }) {
  const [, start] = useTransition();
  const [res, setRes] = useState<QRes>(null);
  const [pending, go] = useTransition();
  return (
    <Modal title={`${corrLabel(l)}: ${partyName}`} onClose={onClose} width="max-w-xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          go(async () => {
            const r = await updateLetter(c.id, l.id, null, f);
            setRes(r);
            if (r?.ok) onClose();
          });
        }}
        className="space-y-4"
      >
        <input type="hidden" name="questions" value={l.questions.join("\n")} />
        {l.kind === "other" && (
          <Field label="نوع المراسلة">
            <input name="title" defaultValue={l.title ?? ""} className={inputCls} />
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="تاريخ الخطاب">
            <input type="date" name="letter_date" defaultValue={l.letter_date} className={inputCls} />
          </Field>
          {needsReply(l) ? (
            <>
              <Field label="مهلة الرد (أيام)">
                <input type="number" name="days" min={1} defaultValue={l.days} className={inputCls} />
              </Field>
              <Field label="آخر موعد للرد (للتمديد غيّره هنا)">
                <input type="date" name="due" defaultValue={l.due ?? ""} className={inputCls} />
              </Field>
            </>
          ) : (
            <input type="hidden" name="days" value={l.days} />
          )}
        </div>
        <Msg res={res} />
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={pending} className="rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            حفظ
          </button>
          {l.sent_at && l.kind !== "event" && (
            <button type="button" onClick={() => start(async () => { await markSent(c.id, l.id, false); onClose(); })} className="text-sm text-muted hover:text-brand">
              إلغاء علامة الإرسال
            </button>
          )}
          <span className="flex-1" />
          <Confirm2 label="حذف من السجل" confirmLabel="تأكيد الحذف" onConfirm={() => start(async () => { await deleteLetter(c.id, l.id); onClose(); })} />
        </div>
      </form>
    </Modal>
  );
}
