"use client";
// «المراسلات الإجرائية» of an arbitration file: sending and following up only. Notices, orders and letters are prepared,
// numbered and exported in «مستندات التحكيم», signed and scanned to PDF; here one picks the kind and the addressee,
// attaches the files, checks the email and sends — or records a letter sent another way (hand delivery, courier…).
// Each one is a notice for the annulment check (Art. 33(2)(b)): to whom, when, how, and the proof of receipt (Art. 4).
import { useState, useTransition } from "react";
import type { Case, Party } from "@/lib/cases";
import { addDays, hearingsOf, itemsOf, NOTICE_METHOD, SIDE, type ArbCase, type ArbItem } from "@/lib/arb";
import { attachmentLines, groupAddr, sideLine, type OfficeInfo, type Reach } from "@/lib/docs";
import { buildEml, safeName, saveBlob } from "@/lib/docx";
import { fmtD, todayStr } from "@/lib/format";
import { Field, Modal, Msg, inputCls } from "@/components/ui";
import Confirm2 from "@/components/confirm2";
import { saveItem, deleteItem, type Res } from "../../arb-actions";
import SendNow, { MailHead, useAutoCc, useOfficeMail } from "../../../send-now";
import MailFiles, { allBytes, forSending, type MailFile } from "../mail-files";
import { panel, btn } from "./register";
import { pRole, rolesOf } from "@/lib/parties";

type Kind = "notice" | "docs_request" | "clarify" | "minutes" | "order" | "other" | "event";
const KINDS: [Kind, string, boolean][] = [
  ["notice", "إخطار الأطراف", false],
  ["docs_request", "طلب مستندات أو مذكرات", true],
  ["clarify", "طلب توضيحات", true],
  ["minutes", "إرسال محضر جلسة", false],
  ["order", "إرسال أمر إجرائي", false],
  ["other", "أخرى", false],
];
const kindOf = (n: ArbItem): Kind => (n.data.ctype as Kind) || "notice";
const kindLabel = (k: Kind) => KINDS.find(([x]) => x === k)?.[1] ?? (k === "event" ? "موعد" : "إخطار");
const labelOf = (n: ArbItem) => n.title || kindLabel(kindOf(n));
const toLabel = (p: string | null) => (p === "both" ? "الطرفين" : SIDE[p ?? ""] ?? "—");
const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

type P = { c: Case; a: ArbCase; items: ArbItem[]; office: OfficeInfo; canWrite: boolean };

export default function ArbCorrPanel({ c, a, items, office, canWrite }: P) {
  const [compose, setCompose] = useState(false);
  const [edit, setEdit] = useState<ArbItem | null>(null);
  const rows = itemsOf(items, "notice").sort((x, y) => (y.d1 ?? "").localeCompare(x.d1 ?? "") || y.created_at.localeCompare(x.created_at));
  return (
    <section id="notices" className={panel}>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">المراسلات الإجرائية</h2>
        <span className="text-xs text-muted">المادتان 4 و33(2)(ب)</span>
        <span className="flex-1" />
        {canWrite && (
          <button onClick={() => setCompose(true)} className={btn}>
            + مراسلة جديدة
          </button>
        )}
      </div>
      <p className="mb-3 text-sm text-muted">
        إرسال ما جُهّز في «مستندات التحكيم» إلى الأطراف ومتابعته. من أسباب بطلان الحكم ألا يُخطر طرفٌ إخطاراً صحيحاً (المادة 33(2)(ب))؛ فلكل مراسلة: لمن، ومتى، وبأي وسيلة، ودليل الاستلام. البريد الإلكتروني يُعدّ مستلَماً يوم إرساله، وما يُرسل بعد السادسة مساءً يُحسب في اليوم التالي (المادة 4).
      </p>
      {!rows.length && <p className="text-sm text-muted">لم تُسجَّل أي مراسلة بعد.</p>}
      <div className="space-y-2">
        {rows.map((n) => (
          <Row key={n.id} c={c} n={n} canWrite={canWrite} onEdit={() => setEdit(n)} />
        ))}
      </div>
      {compose && <Compose c={c} a={a} items={items} office={office} onClose={() => setCompose(false)} />}
      {edit && <EditModal c={c} items={items} n={edit} onClose={() => setEdit(null)} />}
    </section>
  );
}

function Row({ c, n, canWrite, onEdit }: { c: Case; n: ArbItem; canWrite: boolean; onEdit: () => void }) {
  const [pending, start] = useTransition();
  const k = kindOf(n);
  const sent = n.data.sent !== false;
  const reply = !!n.data.needs_reply;
  const set = (patch: Partial<ArbItem>, data: Record<string, unknown> = {}) => start(async () => void (await saveItem(c.id, { ...n, ...patch, data: { ...n.data, ...data } })));
  const late = reply && sent && !n.done_at && n.d2 && n.d2 < todayStr();
  const status = !sent
    ? "لم تُرسل بعد"
    : reply
      ? n.done_at
        ? `اكتمل الرد ${fmtD(n.done_at)}`
        : n.data.reply === "partial"
          ? `رد جزئي ${fmtD(String(n.data.reply_date ?? ""))}`
          : late
            ? `انتهت مهلة الرد ${fmtD(n.d2)}`
            : `بانتظار الرد حتى ${fmtD(n.d2)}`
      : `أُرسلت ${fmtD(n.d1)}`;
  const b = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-semibold ${on ? "bg-ink text-white hover:bg-ink-hover" : "border border-line hover:bg-background"}`;
  return (
    <div className="@container rounded-xl border border-line p-3">
      <div className="grid items-center gap-3 @3xl:grid-cols-[minmax(0,1fr)_13rem_15rem]">
        <div>
          <div className="text-xs font-semibold text-brand">{kindLabel(k)}</div>
          <div className="font-semibold">{labelOf(n)}</div>
          <div className="text-xs text-muted">
            إلى {toLabel(n.party)} · {fmtD(n.d1)}
            {sent && n.data.method ? ` · ${String(n.data.method)}` : ""}
            {n.data.proof ? ` · ${String(n.data.proof)}` : ""}
          </div>
        </div>
        <span className={`text-sm ${late ? "font-semibold text-red-700" : !sent ? "text-amber-800" : n.done_at || !reply ? "text-emerald-700" : ""}`}>{status}</span>
        {canWrite && (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {!sent && (
              <button disabled={pending} onClick={() => set({}, { sent: true })} className={b(false)}>
                تم الإرسال
              </button>
            )}
            {reply && sent && (
              <>
                <button disabled={pending} onClick={() => set({ done_at: null }, { reply: n.data.reply === "partial" ? null : "partial", reply_date: todayStr() })} className={b(n.data.reply === "partial" && !n.done_at)}>
                  رد جزئي
                </button>
                <button disabled={pending} onClick={() => set({ done_at: n.done_at ? null : todayStr() }, { reply: n.done_at ? null : "full" })} className={b(!!n.done_at)}>
                  اكتمل الرد
                </button>
              </>
            )}
            <button onClick={onEdit} aria-label="تعديل" className="px-2 text-muted hover:text-brand">
              ✎
            </button>
          </div>
        )}
      </div>
      {list(n.data.files).length > 0 && <p className="mt-1.5 text-xs text-muted">📎 أُرسل معه: {list(n.data.files).join("، ")}</p>}
    </div>
  );
}

function aboutOptions(c: Case, items: ArbItem[]): [string, string][] {
  return [
    ["", "—"],
    ["constitution", "تشكيل هيئة التحكيم"],
    ...hearingsOf(c).map((e) => [`ev:${e.id}`, `${e.type} ${fmtD(e.date)}`] as [string, string]),
    ...itemsOf(items, "order").map((o) => [`order:${o.id}`, `الأمر الإجرائي رقم ${o.data.no ?? ""}`] as [string, string]),
    ["close", "إقفال باب المرافعة"],
    ["award", "حكم التحكيم"],
  ];
}

// a new correspondence: kind, addressee, its emails, the attachments, the email — then send, or record
function Compose({ c, a, items, office, onClose }: { c: Case; a: ArbCase; items: ArbItem[]; office: OfficeInfo; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>("notice");
  const [title, setTitle] = useState("");
  const [to, setTo] = useState<"claimant" | "respondent" | "both">("claimant");
  const [about, setAbout] = useState("");
  const [needs, setNeeds] = useState(false);
  const [daysN, setDaysN] = useState(5);
  const [method, setMethod] = useState("التسليم باليد");
  const [proof, setProof] = useState("");
  const sides = to === "claimant" ? [1] : to === "respondent" ? [2] : [1, 2];
  const invited = c.parties.filter((p) => sides.includes(p.side));
  // one line per address: a lawyer acting for several parties appears once, naming them all
  const law = new Map<string, Party[]>();
  invited.filter((p) => p.lawyer_email).forEach((p) => law.set(p.lawyer_email!.toLowerCase(), [...(law.get(p.lawyer_email!.toLowerCase()) ?? []), p]));
  const rc = [
    ...invited.filter((p) => p.email).map((p) => ({ key: p.id + "p", email: p.email!, label: `${pRole(p)}: ${p.name}`, ps: [p], lawyer: false })),
    ...[...law.entries()].map(([em, ps]) => ({ key: "l" + em, email: ps[0].lawyer_email!, label: `وكيل ${rolesOf(ps)}: ${ps[0].lawyer ?? ""}`, ps, lawyer: true })),
  ];
  const [off, setOff] = useState<string[]>([]); // recipients unticked by hand; every address of the addressee is ticked
  const [extra, setExtra] = useState("");
  const [cc, setCc] = useState("");
  const mail = useOfficeMail();
  useAutoCc(mail, setCc);
  const [tempId] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now())));
  const [files, setFiles] = useState<MailFile[]>([]);
  const [edited, setEdited] = useState<{ subject?: string; body?: string }>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const label = kind === "other" ? title.trim() || "مراسلة" : kindLabel(kind);
  const chosen = rc.filter((r) => !off.includes(r.key));
  const due = needs ? addDays(todayStr(), daysN) : null;
  // each side's parties together: the parties, the one acting for others, the lawyers with whom they act for
  const how = (p: Party): Reach | null => {
    if (!chosen.length) return "both";
    const me = chosen.some((r) => !r.lawyer && r.ps.some((x) => x.id === p.id)), ag = chosen.some((r) => r.lawyer && r.ps.some((x) => x.id === p.id));
    return me && ag ? "both" : ag ? "lawyer" : me ? "party" : null;
  };
  const greet = sides.map((s) => invited.filter((p) => p.side === s && how(p))).filter((g) => g.length).map((g) => groupAddr(g, how).lines);
  const sign = `${a.my_role === "chair" ? "رئيس هيئة التحكيم" : a.my_role === "co" ? "عضو هيئة التحكيم" : a.my_role === "secretary" ? "أمين سر هيئة التحكيم" : "المحكّم"} / ${office.expertName || ""}`;
  const period = due ? ` في موعد أقصاه ${fmtD(due)}` : "";
  const lead =
    kind === "docs_request"
      ? `تطلب هيئة التحكيم تقديم المستندات أو المذكرات المبينة في الخطاب المرفق${period}، مع إرسال نسخة منها إلى الطرف الآخر في الوقت نفسه.`
      : kind === "clarify"
        ? `تطلب هيئة التحكيم موافاتها بالتوضيحات المبينة في الخطاب المرفق${period}، مع إرسال نسخة منها إلى الطرف الآخر.`
        : kind === "minutes"
          ? "تُرسل إليكم هيئة التحكيم نسخة من المحضر المرفق، عملاً بالمادة 24(4) من القانون."
          : kind === "order"
            ? "تُرسل إليكم هيئة التحكيم الأمر الإجرائي المرفق، ونرجو العمل بموجبه."
            : kind === "notice"
              ? `تُرسل إليكم هيئة التحكيم الإخطار المرفق${needs ? `، ونرجو الرد${period}` : ""}.`
              : `تُرسل إليكم هيئة التحكيم المراسلة المرفقة بشأن: ${label}${needs ? `، ونرجو الرد${period}` : ""}.`;
  const autoBody = [
    greet.join("\n") || "السادة / الأطراف المحترمين",
    "",
    "تحية طيبة وبعد،",
    "",
    `الموضوع: ${label} في التحكيم رقم ${c.case_no ?? ""}`,
    "",
    "بالإشارة إلى التحكيم القائم بين:",
    sideLine(c, 1),
    "ضد",
    sideLine(c, 2),
    "",
    lead,
    "",
    ...attachmentLines(files, label, ""),
    "",
    "وتفضلوا بقبول فائق الاحترام والتقدير،",
    sign,
  ].join("\n").replace(/\n\n\n+/g, "\n\n");
  const subject = edited.subject ?? `${label} — التحكيم رقم ${c.case_no ?? ""}`;
  const body = edited.body ?? autoBody;
  const toList = () => [...new Set([...chosen.map((r) => r.email), ...extra.split(/[,;،\s]+/).map((x) => x.trim()).filter(Boolean)])];
  const check = () => (kind === "other" && !title.trim() ? "اكتب نوع المراسلة." : "");
  const record = (how: string, proofText = "") =>
    saveItem(c.id, {
      kind: "notice",
      title: label,
      party: to,
      d1: todayStr(),
      d2: due,
      data: { ctype: kind, about, needs_reply: needs, days: daysN, method: how, proof: proofText, sent: true, files: files.filter((f) => f.on).map((f) => f.name) },
    });
  const reset = () => setEdited({});

  async function download() {
    const e = check() || (!toList().length ? "اكتب بريد المرسل إليه." : "");
    if (e) return setErr(e);
    setBusy(true);
    try {
      saveBlob(safeName(`إيميل ${subject}`).slice(0, 80) + ".eml", new Blob([buildEml(toList(), cc, subject, body, await allBytes(files))], { type: "message/rfc822" }));
      const r = await record("البريد الإلكتروني");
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
    const r = await record(method, proof);
    setBusy(false);
    if (!r?.ok) return setErr(r?.text ?? "");
    onClose();
  }

  return (
    <Modal title="مراسلة جديدة" onClose={onClose} width="max-w-3xl">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="نوع المراسلة">
          <select value={kind} onChange={(e) => { const k = e.target.value as Kind; setKind(k); setNeeds(KINDS.find(([x]) => x === k)?.[2] ?? false); reset(); }} className={inputCls}>
            {KINDS.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label="إلى">
          <select value={to} onChange={(e) => { setTo(e.target.value as typeof to); setOff([]); reset(); }} className={inputCls}>
            <option value="claimant">المحتكم</option>
            <option value="respondent">المحتكم ضده</option>
            <option value="both">الطرفان (إيميل واحد)</option>
          </select>
        </Field>
        {kind === "other" && (
          <Field label="اكتب نوع المراسلة" wide>
            <input value={title} onChange={(e) => { setTitle(e.target.value); reset(); }} placeholder="مثال: إخطار بتغيير مكان الجلسة" className={inputCls} />
          </Field>
        )}
        <Field label="يتعلق بـ (لإثبات الإخطار بالإجراء)">
          <select value={about} onChange={(e) => setAbout(e.target.value)} className={inputCls}>
            {aboutOptions(c, items).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label="ينتظر رداً؟">
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={needs} onChange={(e) => { setNeeds(e.target.checked); reset(); }} /> نعم، بمهلة رد
          </label>
        </Field>
        {needs && (
          <Field label="مهلة الرد (أيام)">
            <input type="number" min={1} max={90} value={daysN} onChange={(e) => { setDaysN(Math.max(1, Number(e.target.value) || 1)); reset(); }} className={inputCls} />
          </Field>
        )}
      </div>

      <div className="mt-3">
      <MailHead mail={mail} cc={cc} setCc={setCc}>
        {rc.map((r) => (
          <label key={r.key} className="flex flex-wrap items-center gap-2">
            <input type="checkbox" checked={!off.includes(r.key)} onChange={(e) => { setOff(e.target.checked ? off.filter((k) => k !== r.key) : [...off, r.key]); reset(); }} />
            {r.label} <span dir="ltr" className="text-muted">{r.email}</span>
          </label>
        ))}
        {invited.filter((p) => p.lawyer && !p.lawyer_email).map((p) => (
          <p key={p.id + "nl"} className="text-amber-700">لـ{p.name} وكيل ({p.lawyer}) دون بريد مسجّل: أضفه ليصله ما يُرسل للطرف.</p>
        ))}
        {!rc.length && <p className="text-amber-700">لا يوجد بريد مسجّل لهذا الطرف ولا لوكيله. أضفه من «الأطراف»، أو اكتبه أدناه.</p>}
        <input dir="ltr" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="بريد آخر (افصل بفاصلة)" className={inputCls} />
      </MailHead>
      </div>


      <label className="mt-3 block text-sm">
        <span className="text-muted">الموضوع</span>
        <input value={subject} onChange={(e) => setEdited({ ...edited, subject: e.target.value })} className={inputCls} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">النص {edited.body == null ? "(يتغيّر تلقائياً حسب النوع والمرسل إليه والمرفقات)" : ""}</span>
        <textarea rows={12} value={body} onChange={(e) => setEdited({ ...edited, body: e.target.value })} className={inputCls + " leading-7"} />
      </label>
      <MailFiles caseId={c.id} letterId={tempId} letterName={`${label} - ${toLabel(to)}`} files={files} setFiles={setFiles} noJudgment />
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <SendNow
          mail={mail}
          caseId={c.id}
          disabled={busy}
          prepare={async () => {
            const e = check() || (!toList().length ? "اكتب بريد المرسل إليه." : "");
            if (e) return e;
            return { to: toList(), cc, subject, body, ...(await forSending(files)), what: `${label} — التحكيم ${c.case_no ?? ""}` };
          }}
          onSent={() => void record("البريد الإلكتروني").then(onClose)}
        />
        <button disabled={busy} onClick={download} className="rounded-lg bg-ink px-5 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
          تنزيل مسودة Outlook مع المرفقات
        </button>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-2 rounded-lg bg-background p-3 text-sm">
        <span className="w-full text-muted">أُرسلت بوسيلة أخرى؟ سجّلها دون إيميل:</span>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="rounded-lg border border-line bg-white px-3 py-2">
          {NOTICE_METHOD.filter((m) => m !== "البريد الإلكتروني").map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input value={proof} onChange={(e) => setProof(e.target.value)} placeholder="دليل الاستلام (توقيع المستلم، رقم الشحنة…)" className="min-w-48 flex-1 rounded-lg border border-line bg-white px-3 py-2" />
        <button disabled={busy} onClick={recordOnly} className="rounded-lg border border-line bg-white px-4 py-2 hover:border-brand">
          تسجيل فقط
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">الخطاب أو الأمر يُجهَّز ويُصدر رقمه من «مستندات التحكيم»، ثم يوقَّع ويُرفق هنا PDF.</p>
    </Modal>
  );
}

function EditModal({ c, items, n, onClose }: { c: Case; items: ArbItem[]; n: ArbItem; onClose: () => void }) {
  const [res, setRes] = useState<Res>(null);
  const [pending, start] = useTransition();
  const reply = !!n.data.needs_reply;
  return (
    <Modal title={`تعديل: ${labelOf(n)}`} onClose={onClose} width="max-w-2xl">
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          const f = new FormData(ev.currentTarget);
          const g = (k: string) => String(f.get(k) ?? "").trim();
          start(async () => {
            const r = await saveItem(c.id, { ...n, title: g("title") || n.title, d1: g("d1") || n.d1, d2: reply ? g("due") || n.d2 : n.d2, data: { ...n.data, about: g("about"), method: g("method"), proof: g("proof"), time: g("time") } });
            setRes(r);
            if (r?.ok) onClose();
          });
        }}
        className="grid gap-3 sm:grid-cols-2"
      >
        <Field label="البيان">
          <input name="title" defaultValue={n.title ?? ""} className={inputCls} />
        </Field>
        <Field label="تاريخ الإرسال">
          <input type="date" name="d1" defaultValue={n.d1 ?? ""} className={inputCls} />
        </Field>
        <Field label="يتعلق بـ">
          <select name="about" defaultValue={String(n.data.about ?? "")} className={inputCls}>
            {aboutOptions(c, items).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </Field>
        {reply && (
          <Field label="آخر موعد للرد (للتمديد غيّره هنا)">
            <input type="date" name="due" defaultValue={n.d2 ?? ""} className={inputCls} />
          </Field>
        )}
        <Field label="وسيلة الإرسال">
          <select name="method" defaultValue={String(n.data.method ?? "البريد الإلكتروني")} className={inputCls}>
            {NOTICE_METHOD.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label="دليل الاستلام">
          <input name="proof" defaultValue={String(n.data.proof ?? "")} placeholder="مثال: رد آلي بالاستلام، توقيع المستلم" className={inputCls} />
        </Field>
        <Field label="الساعة (إن أُرسل بعد السادسة مساءً)">
          <input name="time" defaultValue={String(n.data.time ?? "")} className={inputCls} />
        </Field>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={pending} className="rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            حفظ
          </button>
          <Msg res={res} />
          <span className="flex-1" />
          <Confirm2 label="حذف من السجل" confirmLabel="تأكيد الحذف" onConfirm={() => start(async () => { await deleteItem(c.id, n.id, "notice"); onClose(); })} />
        </div>
      </form>
    </Modal>
  );
}
