"use client";
import { useMemo, useState } from "react";
import type { Case, QLetter } from "@/lib/cases";
import { refText, showRef, type Ref } from "@/lib/refs";
import { caseDocs, LETTERS, sideLabel, type DocItem, type LetterKey, type OfficeInfo, type ProcRow } from "@/lib/docs";
import { courtForm, documentsForm, minutesForm, questionsForm, reportForm, startForm, type Filled } from "@/lib/forms";
import { currencyOf } from "@/lib/countries";
import DocEditor, { type EditorJob } from "../doc-editor";
import { fmtD, srcOf, todayStr, caseRef, isPostponed } from "@/lib/format";
import { Modal, inputCls } from "@/components/ui";
import { logDoc } from "../doc-actions";
import { issueRef } from "../../refs/actions";

const panel = "rounded-2xl border border-line bg-white p-5";

type Props = { c: Case; letters: QLetter[]; refs: Ref[]; prefix: string; office: OfficeInfo; procRows: ProcRow[]; nums?: Map<string, number>; canWrite: boolean; replyDays: number; qTemplate: string[] };

export default function DocsPanel({ c, letters, refs, prefix, office, procRows, nums, canWrite, replyDays, qTemplate }: Props) {
  const docs = useMemo(() => caseDocs(c, letters, refs), [c, letters, refs]);
  const [job, setJob] = useState<EditorJob | null>(null);
  const [letter, setLetter] = useState<LetterKey | null>(null);

  // every document is one of the platform's standard forms, unless the office uploaded its own template for it;
  // it opens in the preview first, where the fields and any paragraph can be edited before the Word file is made
  function open(d: DocItem) {
    if (d.kind === "letter") return setLetter(d.letter!);
    const build = (ref: string): Filled => {
      if (d.kind === "q" && d.party) {
        // the letter of today: the reply period is the office's (5 days); the questions are edited in the preview
        const due = new Date(Date.now() + replyDays * 86400000).toISOString().slice(0, 10);
        const l = { id: "", party_id: d.party.id, addressee: null, letter_date: todayStr(), days: replyDays, due, questions: d.qLetter?.questions.length ? d.qLetter.questions : qTemplate, ref_id: null, sent_at: null, reply_type: null, reply_date: null, reply_note: null } as QLetter;
        return questionsForm(c, l, office, ref);
      }
      if (d.kind === "start" && d.party) return startForm(c, d.party, office, ref, replyDays);
      if (d.kind === "meet" || d.kind === "insp") return minutesForm(c, d.ev, office, ref, d.party ? [d.party] : d.parties, d.kind === "insp" ? "inspection" : "meeting");
      if (d.kind === "receipt" || d.kind === "handover") return documentsForm(d.kind, c, office);
      return reportForm(c, office, ref, letters, procRows, nums);
    };
    const kind = build("").kind;
    setJob({
      title: d.label + (d.party ? " — " + d.party.name : ""),
      sub: `${caseRef(c)} · ${d.sub}`,
      fileName: `${d.label}${d.party ? " " + d.party.name.split(" ").slice(0, 3).join(" ") : ""} ${c.case_no ?? ""}${d.ev ? " " + d.ev.date : ""}`,
      kind,
      src: srcOf(c) || null,
      country: office.country,
      build,
      refNow: d.ref ? refText(d.ref, prefix) : undefined,
      refLabel: d.category,
      issue: canWrite && d.category ? () => issueRef(c.id, d.category!, `${d.label}${d.party ? " — " + d.party.name : ""}`, d.ev?.id ?? null) : undefined,
      log: (ref) => logDoc(c.id, `أنشأ ${d.label} (Word)`, (ref ? ref + " · " : "") + d.sub),
    });
  }

  return (
    <section className={panel}>
      <h2 className="mb-3 font-semibold">مستندات ونماذج الخبير</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {docs.map((d) => (
          <button
            key={d.key}
            onClick={() => open(d)}
            className={`rounded-xl border p-3 text-right transition hover:border-brand ${d.stub ? "border-dashed border-line opacity-70" : "border-line"}`}
          >
            <div className="text-sm font-semibold">{d.label}</div>
            <div className="text-xs text-muted">{d.sub}</div>
            {d.ref && <div className="mt-1 text-xs text-brand">{showRef(refText(d.ref, prefix))}</div>}
          </button>
        ))}
      </div>
      {letter && (
        <LetterModal
          c={c}
          k={letter}
          office={office}
          onClose={() => setLetter(null)}
          onNext={(j) => {
            setLetter(null);
            setJob({ ...j, issue: canWrite ? j.issue : undefined });
          }}
          letters={letters}
          procRows={procRows}
          nums={nums}
        />
      )}
      {job && <DocEditor job={job} onClose={() => setJob(null)} />}
    </section>
  );
}

// 05 / 06 / 07: the details the court letter needs; the wording is the platform's standard form
function LetterModal({ c, k, office, letters, procRows, nums, onClose, onNext }: { c: Case; k: LetterKey; office: OfficeInfo; letters: QLetter[]; procRows: ProcRow[]; nums?: Map<string, number>; onClose: () => void; onNext: (j: EditorJob) => void }) {
  const L = LETTERS[k];
  const kind = k === "deposit" ? "deposit" : k === "both" ? "both" : "postpone";
  const hearings = c.events.filter((e) => e.type === "جلسة" && !isPostponed(e)).map((e) => e.date).sort();
  const nextH = hearings.at(-1) && hearings.at(-1)! >= todayStr() ? hearings.at(-1)! : "";
  const needH = kind !== "deposit", needA = kind !== "postpone";
  const cur = currencyOf(office.country);
  const [o, setO] = useState({ date: todayStr(), hearing: nextH, period: "", amount: "", payer: sideLabel(c, 1), reason: "", reasonDep: "", reasons: "" });
  const set = (k2: keyof typeof o, v: string) => setO({ ...o, [k2]: v });
  function next() {
    const details = { ...o, reasons: o.reasons.split("\n").map((x) => x.trim()).filter(Boolean) };
    onNext({
      title: L.label,
      sub: `${caseRef(c)} · ${c.authority || "المحكمة"}`,
      fileName: `${L.label} ${c.case_no ?? ""} ${o.date}`,
      kind,
      src: srcOf(c) || null,
      country: office.country,
      build: (ref) => courtForm(kind, c, office, ref, details, letters, procRows, nums),
      refLabel: L.cat,
      issue: () => issueRef(c.id, L.cat, L.label, null),
      log: (ref) => logDoc(c.id, `أنشأ ${L.label} (Word)`, ref || fmtD(o.date)),
    });
  }
  return (
    <Modal title={L.label} onClose={onClose} width="max-w-2xl">
      <p className="mb-3 text-sm text-muted">
        موجَّه إلى {c.authority || "المحكمة"}{c.circuit ? " — " + c.circuit : ""}. اكتب التفاصيل، ثم تعاين الكتاب وتعدّل أي فقرة فيه قبل تنزيله.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-muted">تاريخ الكتاب</span>
          <input type="date" value={o.date} onChange={(e) => set("date", e.target.value)} className={inputCls} />
        </label>
        {needH && (
          <label className="block text-sm">
            <span className="text-muted">الجلسة المحددة لنظر الدعوى</span>
            <input type="date" value={o.hearing} onChange={(e) => set("hearing", e.target.value)} className={inputCls} />
          </label>
        )}
        {needH && (
          <label className="block text-sm">
            <span className="text-muted">مدة التأجيل المطلوبة</span>
            <input value={o.period} onChange={(e) => set("period", e.target.value)} placeholder="مثال: شهر واحد" className={inputCls} />
          </label>
        )}
        {needA && (
          <label className="block text-sm">
            <span className="text-muted">الأمانة المقترحة ({cur[1]})</span>
            <input inputMode="numeric" dir="ltr" value={o.amount} onChange={(e) => set("amount", e.target.value.replace(/[^\d]/g, ""))} className={inputCls + " text-right"} />
          </label>
        )}
        {needA && (
          <label className="block text-sm">
            <span className="text-muted">يُلزم بسداد الفرق</span>
            <select value={o.payer} onChange={(e) => set("payer", e.target.value)} className={inputCls}>
              {[...new Set([sideLabel(c, 1), sideLabel(c, 2)])].map((x) => <option key={x}>{x}</option>)}
              <option>الطرفين مناصفة</option>
            </select>
          </label>
        )}
        {kind !== "deposit" && (
          <label className="block text-sm sm:col-span-2">
            <span className="text-muted">{kind === "both" ? "سبب آخر للتأجيل غير الأمانة (اختياري)" : "سبب التأجيل"}</span>
            <input value={o.reason} onChange={(e) => set("reason", e.target.value)} placeholder="مثال: عدم اكتمال المستندات المطلوبة من الأطراف" className={inputCls} />
          </label>
        )}
        {kind === "deposit" && (
          <label className="block text-sm sm:col-span-2">
            <span className="text-muted">أسباب إعادة التقدير (سبب في كل سطر)</span>
            <textarea rows={4} value={o.reasons} onChange={(e) => set("reasons", e.target.value)} placeholder={"كبر حجم المستندات المطلوب فحصها\nحاجة المأمورية إلى معاينات ميدانية متعددة"} className={inputCls + " leading-7"} />
          </label>
        )}
        {kind === "both" && (
          <label className="block text-sm sm:col-span-2">
            <span className="text-muted">أسباب إعادة تقدير الأمانة</span>
            <input value={o.reasonDep} onChange={(e) => set("reasonDep", e.target.value)} placeholder="مثال: كبر حجم المستندات وتعدد بنود المأمورية" className={inputCls} />
          </label>
        )}
      </div>
      <button onClick={next} className="mt-4 rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover">
        معاينة وتعديل ←
      </button>
    </Modal>
  );
}
