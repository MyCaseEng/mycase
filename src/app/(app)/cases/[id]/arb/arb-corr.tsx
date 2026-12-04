"use client";
// «المراسلات الإجرائية» of an arbitration file: every letter to the parties — notices, requests for documents or
// clarifications, minutes and procedural orders sent, appointment emails, and any other — with its status:
// prepared, sent (how, and the proof of receipt: Art. 4), and, when a reply is expected, partial or full reply.
// Each one is also a notice for the annulment check (Art. 33(2)(b)): «سُجّل الإخطار» comes from here.
import { useState, useTransition } from "react";
import type { Case, Party } from "@/lib/cases";
import { addDays, hearingsOf, itemsOf, NOTICE_METHOD, SIDE, type ArbCase, type ArbItem } from "@/lib/arb";
import { arbForm } from "@/lib/arb-forms";
import { attachmentLines, partyAddr, sideLine, type OfficeInfo } from "@/lib/docs";
import { buildEml, safeName, saveBlob, bufToB64, DOCX_MIME } from "@/lib/docx";
import { fmtD, normRole, todayStr } from "@/lib/format";
import { Field, Modal, Msg, inputCls } from "@/components/ui";
import Confirm2 from "@/components/confirm2";
import { saveItem, deleteItem, type Res } from "../../arb-actions";
import { issueRef } from "../../../refs/actions";
import { makeForm } from "../../form-loader";
import { logDoc } from "../../doc-actions";
import SendNow, { useAutoCc, useOfficeMail } from "../../../send-now";
import MailFiles, { allBytes, forSending, type MailFile } from "../mail-files";
import { panel, btn } from "./register";

type Kind = "notice" | "docs_request" | "clarify" | "minutes" | "order" | "other" | "event";
const KINDS: [Kind, string, { reply: boolean; items: boolean; cat: string }][] = [
  ["notice", "إخطار الأطراف", { reply: false, items: false, cat: "إخطار الأطراف" }],
  ["docs_request", "طلب مستندات أو مذكرات", { reply: true, items: true, cat: "كتاب" }],
  ["clarify", "طلب توضيحات", { reply: true, items: true, cat: "كتاب" }],
  ["minutes", "إرسال محضر جلسة", { reply: false, items: false, cat: "كتاب" }],
  ["order", "إرسال أمر إجرائي", { reply: false, items: false, cat: "كتاب" }],
  ["other", "أخرى", { reply: false, items: false, cat: "كتاب" }],
];
const OPENING: Partial<Record<Kind, string>> = {
  docs_request: "تطلب هيئة التحكيم من الطرف المخاطَب تقديم المستندات أو المذكرات التالية، مرتبة ومرقّمة مع فهرس بها، وإرسال نسخة منها إلى الطرف الآخر في الوقت نفسه (المادة 23(3)):",
  clarify: "تطلب هيئة التحكيم من الطرف المخاطَب موافاتها بتوضيح كتابي للنقاط التالية، مع إرسال نسخة منه إلى الطرف الآخر:",
  minutes: "نرفق لكم طيه نسخة من محضر … المنعقد بتاريخ …، عملاً بالمادة 24(4) من القانون.",
  order: "نرفق لكم طيه الأمر الإجرائي رقم … الصادر عن هيئة التحكيم بتاريخ …، ونرجو العمل بموجبه.",
};
const kindOf = (n: ArbItem): Kind => (n.data.ctype as Kind) || "notice";
const labelOf = (n: ArbItem) => n.title || KINDS.find(([k]) => k === kindOf(n))?.[1] || "إخطار";
const toLabel = (p: string | null) => (p === "both" ? "الطرفين" : SIDE[p ?? ""] ?? "—");
const lines = (v: unknown) => String(v ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const dueLine = (n: ArbItem) => (n.data.needs_reply && n.d2 ? `ونرجو موافاة الهيئة بذلك في موعد أقصاه ${fmtD(n.d2)}.` : "");

type P = { c: Case; a: ArbCase; items: ArbItem[]; office: OfficeInfo; canWrite: boolean };

export default function ArbCorrPanel({ c, a, items, office, canWrite }: P) {
  const [edit, setEdit] = useState<ArbItem | "new" | null>(null);
  const [mail, setMail] = useState<ArbItem | null>(null);
  const rows = itemsOf(items, "notice").sort((x, y) => (y.d1 ?? "").localeCompare(x.d1 ?? "") || y.created_at.localeCompare(x.created_at));
  return (
    <section id="notices" className={panel}>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">المراسلات الإجرائية</h2>
        <span className="text-xs text-muted">المادتان 4 و33(2)(ب)</span>
        <span className="flex-1" />
        {canWrite && (
          <button onClick={() => setEdit("new")} className={btn}>
            + مراسلة جديدة
          </button>
        )}
      </div>
      <p className="mb-3 text-sm text-muted">
        كل ما يُرسل إلى الأطراف وحالته. من أسباب بطلان الحكم ألا يُخطر طرفٌ إخطاراً صحيحاً بتعيين محكّم أو بإجراءات التحكيم (المادة 33(2)(ب))؛ فسجّل لكل مراسلة: لمن، ومتى، وبأي وسيلة، ودليل الاستلام. البريد الإلكتروني يُعدّ مستلَماً يوم إرساله، وما يُرسل بعد السادسة مساءً يُحسب في اليوم التالي (المادة 4).
      </p>
      {!rows.length && <p className="text-sm text-muted">لم تُسجَّل أي مراسلة بعد.</p>}
      <div className="space-y-2">
        {rows.map((n) => (
          <Row key={n.id} c={c} a={a} items={items} n={n} office={office} canWrite={canWrite} onEdit={() => setEdit(n)} onMail={() => setMail(n)} />
        ))}
      </div>
      {edit && <EditModal c={c} items={items} n={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {mail && <MailModal c={c} a={a} items={items} n={mail} office={office} onClose={() => setMail(null)} />}
    </section>
  );
}

async function wordOf(c: Case, a: ArbCase, items: ArbItem[], office: OfficeInfo, n: ArbItem, party: Party | null) {
  const body = [...lines(n.data.body), ...list(n.data.items).map((x, i) => `${i + 1}. ${x}`), dueLine(n)].filter(Boolean);
  const f = arbForm("arb_notice", { c, a, items, office }, String(n.data.ref ?? ""), { party, subject: labelOf(n), body });
  return makeForm(f, null, office.country);
}

function Row({ c, a, items, n, office, canWrite, onEdit, onMail }: P & { n: ArbItem; onEdit: () => void; onMail: () => void }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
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
  const word = async () => {
    setErr("");
    try {
      saveBlob(safeName(`${labelOf(n)} ${c.case_no ?? ""} ${n.d1 ?? ""}`) + ".docx", await wordOf(c, a, items, office, n, null));
      await logDoc(c.id, `أنشأ ${labelOf(n)} (Word)`, String(n.data.ref ?? labelOf(n)));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-44 flex-1">
          <div className="text-xs font-semibold text-brand">{KINDS.find(([x]) => x === k)?.[1] ?? (k === "event" ? "موعد" : "إخطار")}</div>
          <div className="font-semibold">{labelOf(n)}</div>
          <div className="text-xs text-muted">
            إلى {toLabel(n.party)} · {fmtD(n.d1)}
            {n.data.ref ? ` · ${String(n.data.ref)}` : ""}
            {sent && n.data.method ? ` · ${String(n.data.method)}` : ""}
            {n.data.proof ? ` · ${String(n.data.proof)}` : ""}
          </div>
        </div>
        <span className={`text-sm ${late ? "font-semibold text-red-700" : !sent ? "text-amber-800" : n.done_at || !reply ? "text-emerald-700" : ""}`}>{status}</span>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-1.5">
            {k !== "event" && (
              <>
                <button disabled={pending} onClick={() => set({}, { sent: !sent })} className={b(sent)}>
                  {sent ? "✓ تم الإرسال" : "تم الإرسال"}
                </button>
                {reply && (
                  <>
                    <button disabled={pending} onClick={() => set({ done_at: null }, { reply: n.data.reply === "partial" ? null : "partial", reply_date: todayStr() })} className={b(n.data.reply === "partial" && !n.done_at)}>
                      رد جزئي
                    </button>
                    <button disabled={pending} onClick={() => set({ done_at: n.done_at ? null : todayStr() }, { reply: n.done_at ? null : "full" })} className={b(!!n.done_at)}>
                      اكتمل الرد
                    </button>
                  </>
                )}
                <button onClick={word} title="الخطاب Word" className="rounded-lg border border-line px-2 py-1.5 text-sm">📄</button>
                <button onClick={onMail} title="إيميل مع المرفقات" className="rounded-lg border border-line px-2 py-1.5 text-sm">✉</button>
              </>
            )}
            <button onClick={onEdit} aria-label="تعديل" className="px-2 text-muted hover:text-brand">
              ✎
            </button>
          </div>
        )}
      </div>
      {list(n.data.files).length > 0 && <p className="mt-1.5 text-xs text-muted">📎 أُرسل معه: {list(n.data.files).join("، ")}</p>}
      {err && <p className="mt-1 text-xs text-red-700">{err}</p>}
    </div>
  );
}

function EditModal({ c, items, n, onClose }: { c: Case; items: ArbItem[]; n: ArbItem | null; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>(n ? kindOf(n) : "notice");
  const spec = KINDS.find(([k]) => k === kind)?.[2];
  const [needs, setNeeds] = useState<boolean>(n ? !!n.data.needs_reply : !!spec?.reply);
  const [body, setBody] = useState(String(n?.data.body ?? ""));
  const [res, setRes] = useState<Res>(null);
  const [pending, start] = useTransition();
  const about: [string, string][] = [
    ["", "—"],
    ["constitution", "تشكيل هيئة التحكيم"],
    ...hearingsOf(c).map((e) => [`ev:${e.id}`, `${e.type} ${fmtD(e.date)}`] as [string, string]),
    ...itemsOf(items, "order").map((o) => [`order:${o.id}`, `الأمر الإجرائي رقم ${o.data.no ?? ""}`] as [string, string]),
    ["close", "إقفال باب المرافعة"],
    ["award", "حكم التحكيم"],
  ];
  const pick = (k: Kind) => {
    setKind(k);
    const sp = KINDS.find(([x]) => x === k)?.[2];
    setNeeds(!!sp?.reply);
    if (!n) setBody(OPENING[k] ?? "");
  };
  return (
    <Modal title={n ? `تعديل: ${labelOf(n)}` : "مراسلة جديدة"} onClose={onClose} width="max-w-3xl">
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          const f = new FormData(ev.currentTarget);
          const g = (k: string) => String(f.get(k) ?? "").trim();
          const d1 = g("d1") || todayStr();
          const days = Number(g("days") || 5);
          start(async () => {
            const label = kind === "other" ? g("title") : g("title") || KINDS.find(([k]) => k === kind)?.[1] || "";
            if (kind === "other" && !label) return setRes({ ok: false, text: "اكتب نوع المراسلة." });
            let ref = String(n?.data.ref ?? "");
            if (!n && f.get("with_ref") === "on") {
              const r = await issueRef(c.id, spec?.cat ?? "كتاب", `${label} — ${toLabel(g("party"))}`);
              if (!r?.ok) return setRes({ ok: false, text: r?.text ?? "تعذّر إصدار الرقم." });
              ref = r.ref ?? "";
            }
            const r = await saveItem(c.id, {
              ...(n ?? {}),
              kind: "notice",
              title: label,
              party: g("party") || "both",
              d1,
              d2: needs ? g("due") || addDays(d1, days) : null,
              data: {
                ...(n?.data ?? { sent: false }),
                ctype: kind,
                about: g("about"),
                body: g("body"),
                items: lines(f.get("items")),
                needs_reply: needs,
                days,
                method: g("method") || "البريد الإلكتروني",
                proof: g("proof"),
                time: g("time"),
                ref,
              },
            });
            setRes(r);
            if (r?.ok) onClose();
          });
        }}
        className="grid gap-3 sm:grid-cols-2"
      >
        <Field label="نوع المراسلة">
          <select value={kind} onChange={(e) => pick(e.target.value as Kind)} disabled={!!n && kind === "event"} className={inputCls}>
            {KINDS.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
            {kind === "event" && <option value="event">موعد</option>}
          </select>
        </Field>
        <Field label={kind === "other" ? "اكتب نوع المراسلة *" : "البيان (اختياري)"}>
          <input name="title" defaultValue={n?.title ?? ""} required={kind === "other"} placeholder={kind === "other" ? "مثال: إخطار بتغيير مكان الجلسة" : KINDS.find(([k]) => k === kind)?.[1]} className={inputCls} />
        </Field>
        <Field label="إلى">
          <select name="party" defaultValue={n?.party ?? "both"} className={inputCls}>
            <option value="both">الطرفان</option>
            <option value="claimant">المحتكم</option>
            <option value="respondent">المحتكم ضده</option>
          </select>
        </Field>
        <Field label="التاريخ">
          <input type="date" name="d1" defaultValue={n?.d1 ?? todayStr()} className={inputCls} />
        </Field>
        <Field label="يتعلق بـ (لإثبات الإخطار بالإجراء)">
          <select name="about" defaultValue={String(n?.data.about ?? "")} className={inputCls}>
            {about.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label="ينتظر رداً؟">
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={needs} onChange={(e) => setNeeds(e.target.checked)} /> نعم، بمهلة رد
          </label>
        </Field>
        {needs && (
          <>
            <Field label="مهلة الرد (أيام)">
              <input type="number" name="days" min={1} defaultValue={Number(n?.data.days ?? 5)} className={inputCls} />
            </Field>
            <Field label="آخر موعد للرد (للتمديد غيّره هنا)">
              <input type="date" name="due" defaultValue={n?.d2 ?? ""} className={inputCls} />
            </Field>
          </>
        )}
        <Field label={spec?.items ? "نص الخطاب قبل القائمة" : "نص المراسلة (فقرة في كل سطر)"} wide>
          <textarea name="body" rows={spec?.items ? 3 : 6} value={body} onChange={(e) => setBody(e.target.value)} className={inputCls + " leading-7"} />
        </Field>
        {(spec?.items || list(n?.data.items).length > 0) && (
          <Field label={kind === "docs_request" ? "المستندات أو المذكرات المطلوبة (بند في كل سطر)" : "البنود (بند في كل سطر)"} wide>
            <textarea name="items" rows={5} defaultValue={list(n?.data.items).join("\n")} className={inputCls + " leading-7"} />
          </Field>
        )}
        <Field label="وسيلة الإرسال">
          <select name="method" defaultValue={String(n?.data.method ?? "البريد الإلكتروني")} className={inputCls}>
            {NOTICE_METHOD.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label="دليل الاستلام">
          <input name="proof" defaultValue={String(n?.data.proof ?? "")} placeholder="مثال: رد آلي بالاستلام، توقيع المستلم" className={inputCls} />
        </Field>
        <Field label="الساعة (إن أُرسل بعد السادسة مساءً)">
          <input name="time" defaultValue={String(n?.data.time ?? "")} className={inputCls} />
        </Field>
        {!n && (
          <label className="flex items-center gap-2 self-end text-sm">
            <input type="checkbox" name="with_ref" defaultChecked /> إصدار رقم مرجعي
          </label>
        )}
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={pending} className="rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            حفظ
          </button>
          <Msg res={res} />
          <span className="flex-1" />
          {n && <Confirm2 label="حذف المراسلة" confirmLabel="تأكيد الحذف" onConfirm={() => start(async () => { await deleteItem(c.id, n.id, "notice"); onClose(); })} />}
        </div>
      </form>
    </Modal>
  );
}

function MailModal({ c, a, items, n, office, onClose }: { c: Case; a: ArbCase; items: ArbItem[]; n: ArbItem; office: OfficeInfo; onClose: () => void }) {
  const label = labelOf(n);
  const sides = n.party === "claimant" ? [1] : n.party === "respondent" ? [2] : [1, 2];
  const invited = c.parties.filter((p) => sides.includes(p.side));
  const rc = invited.flatMap((p) => [
    ...(p.email ? [{ key: p.id + "p", email: p.email, label: `${normRole(p.role)}: ${p.name}`, p, lawyer: false }] : []),
    ...(p.lawyer_email ? [{ key: p.id + "l", email: p.lawyer_email, label: `وكيل ${normRole(p.role)}: ${p.lawyer ?? p.name}`, p, lawyer: true }] : []),
  ]);
  const [sel, setSel] = useState(rc.map((r) => r.key));
  const [extra, setExtra] = useState("");
  const [cc, setCc] = useState("");
  const mail = useOfficeMail();
  useAutoCc(mail, setCc);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = rc.filter((r) => sel.includes(r.key));
  const greet = (chosen.length ? invited.filter((p) => chosen.some((r) => r.p.id === p.id)) : invited).map((p) => {
    const ad = partyAddr(p, chosen.some((r) => r.p.id === p.id && r.lawyer) && !chosen.some((r) => r.p.id === p.id && !r.lawyer));
    return `${ad.title} / ${ad.name} ${ad.honor}${ad.agent ? "\n" + ad.agent : ""}`;
  });
  const sign = `${a.my_role === "chair" ? "رئيس هيئة التحكيم" : a.my_role === "co" ? "عضو هيئة التحكيم" : a.my_role === "secretary" ? "أمين سر هيئة التحكيم" : "المحكّم"} / ${office.expertName || ""}`;
  const letterName = `${label} ${c.case_no ?? ""} ${n.d1 ?? ""}`;
  const [files, setFiles] = useState<MailFile[]>([
    { key: "word", name: safeName(letterName) + ".docx", size: 0, on: true, make: async () => ({ name: safeName(letterName) + ".docx", type: DOCX_MIME, b64: bufToB64(await (await wordOf(c, a, items, office, n, null)).arrayBuffer()) }) },
  ]);
  // a short covering text per kind: what is asked or sent is in the attached letter, not repeated here
  const k = kindOf(n);
  const period = n.data.needs_reply && n.d2 ? ` في موعد أقصاه ${fmtD(n.d2)}` : "";
  const lead =
    k === "docs_request"
      ? `تطلب هيئة التحكيم تقديم المستندات أو المذكرات المبينة في الخطاب المرفق${period}، مع إرسال نسخة منها إلى الطرف الآخر في الوقت نفسه.`
      : k === "clarify"
        ? `تطلب هيئة التحكيم موافاتها بالتوضيحات المبينة في الخطاب المرفق${period}، مع إرسال نسخة منها إلى الطرف الآخر.`
        : k === "minutes"
          ? "تُرسل إليكم هيئة التحكيم نسخة من المحضر المرفق، عملاً بالمادة 24(4) من القانون."
          : k === "order"
            ? "تُرسل إليكم هيئة التحكيم الأمر الإجرائي المرفق، ونرجو العمل بموجبه."
            : `تُرسل إليكم هيئة التحكيم ${label} المرفق${n.data.needs_reply ? `، ونرجو الرد${period}` : ""}.`;
  const attLines = attachmentLines(files, label, String(n.data.ref ?? ""));
  const auto = [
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
    ...attLines,
    "",
    "وتفضلوا بقبول فائق الاحترام والتقدير،",
    sign,
  ].join("\n").replace(/\n\n\n+/g, "\n\n");
  const [subject, setSubject] = useState(`${label} — التحكيم رقم ${c.case_no ?? ""}`);
  const [edited, setEdited] = useState<string | null>(null);
  const body = edited ?? auto;
  const setBody = (v: string) => setEdited(v);
  const toList = () => [...new Set([...chosen.map((r) => r.email), ...extra.split(/[,;،\s]+/).map((x) => x.trim()).filter(Boolean)])];
  const done = async () => saveItem(c.id, { ...n, data: { ...n.data, sent: true, method: "البريد الإلكتروني", files: files.filter((f) => f.on).map((f) => f.name) } });
  async function download() {
    const to = toList();
    if (!to.length) return setErr("اختر مرسلاً إليه واحداً على الأقل، أو اكتب بريداً إضافياً.");
    setBusy(true);
    try {
      saveBlob(safeName(`إيميل ${subject}`).slice(0, 80) + ".eml", new Blob([buildEml(to, cc, subject, body, await allBytes(files))], { type: "message/rfc822" }));
      await done();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal title={`إيميل ${label}`} onClose={onClose} width="max-w-3xl">
      <div className="space-y-1 rounded-lg border border-line p-3 text-sm">
        <div className="mb-1 text-muted">المرسل إليهم</div>
        {rc.map((r) => (
          <label key={r.key} className="flex flex-wrap items-center gap-2">
            <input type="checkbox" checked={sel.includes(r.key)} onChange={(e) => setSel(e.target.checked ? [...sel, r.key] : sel.filter((k) => k !== r.key))} />
            {r.label} <span dir="ltr" className="text-muted">{r.email}</span>
          </label>
        ))}
        {!rc.length && <p className="text-amber-700">لا يوجد بريد مسجّل لهذا الطرف ولا لوكيله. أضفه من «الأطراف»، أو اكتبه أدناه.</p>}
        <input dir="ltr" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="بريد إضافي (افصل بفاصلة)" className={inputCls} />
        <input dir="ltr" value={cc} onChange={(e) => setCc(e.target.value)} placeholder="نسخة (CC)" className={inputCls} />
      </div>
      <label className="mt-3 block text-sm">
        <span className="text-muted">الموضوع</span>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputCls} />
      </label>
      <label className="mt-3 block text-sm">
        <span className="text-muted">النص {edited == null ? "(يتغيّر تلقائياً حسب المخاطَب والمرفقات المختارة)" : ""}</span>
        <textarea rows={12} value={body} onChange={(e) => setBody(e.target.value)} className={inputCls + " leading-7"} />
      </label>
      <MailFiles caseId={c.id} letterId={n.id} letterName={letterName} files={files} setFiles={setFiles} noJudgment />
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <SendNow
          mail={mail}
          caseId={c.id}
          disabled={busy}
          prepare={async () => (toList().length ? { to: toList(), cc, subject, body, ...(await forSending(files)), what: `${label} — التحكيم ${c.case_no ?? ""}` } : "اختر مرسلاً إليه واحداً على الأقل.")}
          onSent={() => { void done(); onClose(); }}
        />
        <button disabled={busy} onClick={download} className="rounded-lg bg-ink px-5 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
          تنزيل مسودة Outlook مع المرفقات
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">بعد الإرسال تُعلَّم المراسلة «تم الإرسال» بالبريد الإلكتروني، وتُسجَّل أسماء المرفقات. أضف دليل الاستلام من ✎ إن ورد.</p>
    </Modal>
  );
}
