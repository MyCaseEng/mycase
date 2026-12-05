"use client";
// Preview and edit any standard form before downloading it: the fields filled from the case, and the text of
// every paragraph (formatting kept). Nothing is saved to the case; the edits live only in this window.
import { useEffect, useMemo, useRef, useState } from "react";
import { buildDocx, saveBlob, safeName, templateKeys, type FillOpts } from "@/lib/docx";
import { renderPreview, MISS0, MISS1, DELETED, type Para } from "@/lib/doc-preview";
import { showRef } from "@/lib/refs";
import { loadForm, type LoadedForm } from "./form-loader";
import { letterheadArt, letterheadText } from "@/lib/letterhead";

export type EditorJob = {
  title: string;
  sub?: string;
  fileName: string; // without .docx
  kind: string;
  src: string | null;
  country?: string;
  standardOnly?: boolean;
  build: (ref: string) => { vars: Record<string, string>; lists: Record<string, string[]> };
  refNow?: string; // a reference number already issued for this document
  refLabel?: string; // the category of a new number, shown on the button
  issue?: () => Promise<{ ok: boolean; ref?: string; text?: string } | null | undefined>;
  log: (ref: string) => Promise<unknown>;
  extra?: () => Promise<Pick<FillOpts, "raw" | "png">>;
};

const LABELS: Record<string, string> = {
  DATE: "التاريخ",
  CASE_NO: "رقم الدعوى",
  AUTH: "الجهة المنتدِبة",
  COURT_LINE: "المخاطَب",
  COURT_SUB: "الدائرة / القاضي",
  TO_LINE: "المخاطَب",
  TO_SUB: "صفة المخاطَب",
  P1: "الطرف الأول",
  P2: "الطرف الثاني",
  SIDE1: "صفة الطرف الأول",
  SIDE2: "صفة الطرف الثاني",
  PRELIM: "تاريخ الحكم التمهيدي",
  RECEIVED: "تاريخ استلام الملف",
  HEARING: "الجلسة المحددة",
  PERIOD: "مدة التأجيل",
  REASON: "سبب التأجيل",
  REASON_DEP: "أسباب إعادة تقدير الأمانة",
  REASON_EXTRA: "سبب إضافي",
  DEPOSIT: "الأمانة المقدرة",
  NEW_DEPOSIT: "الأمانة المقترحة",
  DIFF: "الفرق",
  PAYER: "يُلزم بسداد الفرق",
  DAYS: "مهلة الرد",
  DUE: "آخر موعد للرد",
  CONTACT_LINE: "وسيلة التواصل",
  MEET_NO: "رقم المحضر",
  WITH: "مع من الاجتماع",
  PLACE: "المكان",
  TIME: "الوقت",
  TOPIC: "الموضوع",
  NOTIFIED: "المبلَّغون",
  DAY: "اليوم",
  EV_DATE: "تاريخ الموعد",
  LINK: "رابط الحافظة الكاملة",
  CASE_INFO: "بيانات الدعوى",
  CIRCUIT: "الدائرة",
  PARTIES_REP: "الأطراف ووكلاؤهم",
  Q: "الأسئلة (سؤال في كل سطر)",
  PROC: "الإجراءات (إجراء في كل سطر)",
  REASONS: "الأسباب (سبب في كل سطر)",
  MISSION: "المأمورية (بند في كل سطر)",
  ATT: "المرفقات (مرفق في كل سطر)",
  LH_OFFICE: "اسم المكتب",
  LH_LINE2: "سطر الترويسة الثاني",
  LH_LINE3: "سطر الترويسة الثالث",
  SIGN: "التوقيع (اسم الخبير)",
  // arbitration
  ARB_NO: "رقم التحكيم",
  INST: "نوع التحكيم / المركز",
  MY_ROLE: "صفة المحكّم",
  TRIBUNAL: "هيئة التحكيم",
  SEAT: "مقر التحكيم",
  LANG: "لغة التحكيم",
  LAW: "القانون الواجب التطبيق",
  RULES: "القواعد الإجرائية",
  AGREEMENT: "نص اتفاق التحكيم",
  AGREEMENT_REF: "مستند اتفاق التحكيم",
  SUBJECT: "الموضوع",
  CLAIM: "قيمة المطالبة",
  AMIABLE: "التفويض بالصلح",
  AWARD_TERM: "مهلة إصدار الحكم",
  AWARD_DUE: "آخر موعد لإصدار الحكم",
  AWARD_DATE: "تاريخ الحكم",
  CLOSED: "تاريخ إقفال باب المرافعة",
  FEES_BASIS: "أساس تحديد الأتعاب",
  SIGN_ROLE: "صفة الموقّع",
  SIGN_NAME: "اسم الموقّع",
  PO_NO: "رقم الأمر الإجرائي",
  AFTER: "ما اطّلعت عليه الهيئة",
  EV_TYPE: "نوع الموعد",
  PURPOSE: "الغرض من الجلسة",
  AMOUNT: "المبلغ المطلوب",
  PAY_HOW: "طريقة السداد",
  EXPERT: "الخبير",
  EXPERT_FEES: "أتعاب الخبير",
  DECISION_TITLE: "عنوان القرار",
  REQUEST_LINE: "الطلب",
  DISCLOSURE: "الإفصاح (ظرف في كل سطر)",
  BODY: "نص الإخطار (فقرة في كل سطر)",
  AGENDA: "جدول الأعمال (بند في كل سطر)",
  ORDERS: "قرارات الأمر (بند في كل سطر)",
  TIMETABLE: "الجدول الزمني (موعد في كل سطر)",
  PARTIES_FULL: "الأطراف وعناوينهم (طرف في كل سطر)",
  TRIBUNAL_FULL: "أعضاء الهيئة (عضو في كل سطر)",
};
const HEAD_KEYS = ["LH_OFFICE", "LH_LINE2", "LH_LINE3", "SIGN", "SIGN_ROLE", "SIGN_NAME"];
const isMissing = (v: string) => v.includes("……");
const mark = (v: string) => (isMissing(v) ? MISS0 + v + MISS1 : v);
const inputCls = "mt-1 w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand";

export default function DocEditor({ job, onClose }: { job: EditorJob; onClose: () => void }) {
  const [form, setForm] = useState<LoadedForm | null>(null);
  const [extra, setExtra] = useState<Pick<FillOpts, "raw" | "png">>({});
  const [loadErr, setLoadErr] = useState("");
  const [over, setOver] = useState<Record<string, string>>({});
  const [lists, setLists] = useState<Record<string, string>>({});
  const [edits, setEdits] = useState<Record<number, string | null>>({});
  const [sel, setSel] = useState<Para | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [zoom, setZoom] = useState(0.8);
  const paperBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    Promise.all([loadForm(job.kind, job.src, job.country, job.standardOnly), job.extra ? job.extra() : Promise.resolve({})])
      .then(([f, x]) => live && (setForm(f), setExtra(x)))
      .catch((e) => live && setLoadErr((e as Error).message || "تعذّر تحميل النموذج."));
    return () => {
      live = false;
    };
  }, [job]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && (sel ? setSel(null) : onClose());
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, sel]);

  const base = useMemo(() => job.build(job.refNow ?? ""), [job]);
  const keys = useMemo(() => (form ? templateKeys(form.ents) : []), [form]);
  const listKeys = keys.filter((k) => k in base.lists);
  const fieldKeys = keys.filter((k) => !(k in base.lists) && k !== "REF" && k !== "TABLE");

  // the values as they stand: the case's data, overridden by what was typed here
  const valueOf = (vars: Record<string, string>, k: string) => (over[k] != null && over[k].trim() !== "" ? over[k] : vars[k] ?? "");
  const listOf = (src: Record<string, string[]>, k: string) => {
    if (lists[k] == null) return src[k] ?? [];
    const items = lists[k].split("\n").map((x) => x.trim()).filter(Boolean);
    return items.length ? items : src[k] ?? [];
  };
  const resolved = (b: { vars: Record<string, string>; lists: Record<string, string[]> }) => {
    const vars: Record<string, string> = { ...b.vars };
    for (const k of fieldKeys) vars[k] = valueOf(b.vars, k);
    const ls: Record<string, string[]> = {};
    for (const k of Object.keys(b.lists)) ls[k] = listOf(b.lists, k);
    return { vars, lists: ls };
  };

  // the preview: the same filling as the Word file, with the missing values marked and removed paragraphs kept as stubs
  const [xml, setXml] = useState<{ doc: string; numbering?: string; img?: string; wm?: string; band?: string } | null>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => {
    if (!form) return;
    const t = setTimeout(() => {
      const r = resolved(base);
      const vars = Object.fromEntries(Object.entries(r.vars).map(([k, v]) => [k, mark(v)]));
      const ls = Object.fromEntries(Object.entries(r.lists).map(([k, v]) => [k, (v.length ? v : ["…………………………………………"]).map(mark)]));
      const ed = Object.fromEntries(Object.entries(edits).map(([i, v]) => [i, v == null ? DELETED : v]));
      const out = buildDocx(form.ents, vars, { lists: ls, swap: form.swap, ...extra, edits: ed });
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
      const url = (name?: string) => {
        if (!name) return undefined;
        const u = URL.createObjectURL(new Blob([out.media[name] as BlobPart], { type: "image/png" }));
        urls.current.push(u);
        return u;
      };
      const mediaNames = Object.keys(out.media);
      setXml({
        doc: out.parts["word/document.xml"] ?? "",
        numbering: out.parts["word/numbering.xml"],
        img: url(mediaNames.find((n) => !/watermark|\/lh-/i.test(n) && /\.(png|jpe?g)$/i.test(n))),
        // on the office paper its own watermark and header band stand in for the platform's
        wm: url(form.paper ? letterheadArt(form.ents).wm : mediaNames.find((n) => /watermark/i.test(n))),
        band: form.paper ? url(letterheadArt(form.ents).banner) : undefined,
      });
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, extra, over, lists, edits, base]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const edited = useMemo(() => new Set(Object.keys(edits).map(Number)), [edits]);
  const paper = useMemo(() => (form?.paper ? letterheadText(form.ents) : null), [form]);
  const preview = useMemo(
    () => (xml ? renderPreview(xml.doc, { numbering: xml.numbering, img: xml.img, sel: sel?.i ?? null, edited, onPick: (p) => setSel(p) }) : null),
    [xml, sel, edited]
  );

  // fit the A4 page to the space available
  useEffect(() => {
    const el = paperBox.current;
    if (!el || !preview) return;
    const fit = () => setZoom(Math.min(1, (el.clientWidth - 24) / preview.page.w));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [preview]);

  const r = resolved(base);
  const missing = [
    ...fieldKeys.filter((k) => isMissing(r.vars[k] ?? "")).map((k) => LABELS[k] ?? k),
    ...listKeys.filter((k) => !r.lists[k]?.length || r.lists[k].some(isMissing)).map((k) => (LABELS[k] ?? k).replace(/ \(.*\)$/, "")),
  ];

  // changing the number of items of a list moves the paragraphs below it: the paragraph edits are then dropped
  const setList = (k: string, v: string) => {
    const before = listOf(base.lists, k).length;
    const next = { ...lists, [k]: v };
    const items = v.split("\n").map((x) => x.trim()).filter(Boolean);
    const after = items.length ? items.length : (base.lists[k] ?? []).length;
    setLists(next);
    if (before !== after && Object.keys(edits).length) {
      setEdits({});
      setSel(null);
      setNote("تغيّر عدد البنود، فأُلغيت تعديلات الفقرات اليدوية حتى لا تنتقل إلى غير مكانها.");
    }
  };

  const setPara = (i: number, v: string | null) => {
    setEdits((e) => ({ ...e, [i]: v }));
    if (sel) setSel({ ...sel, deleted: v == null, text: v ?? sel.text });
  };
  const resetPara = (i: number) => {
    setEdits((e) => {
      const n = { ...e };
      delete n[i];
      return n;
    });
    setSel(null);
  };

  async function download(how: "now" | "issue" | "none") {
    if (!form) return;
    setBusy(how);
    setErr("");
    try {
      let ref = how === "now" ? job.refNow ?? "" : "";
      if (how === "issue" && job.issue) {
        const res = await job.issue();
        if (!res?.ok) throw new Error(res?.text ?? "تعذّر إصدار الرقم.");
        ref = res.ref ?? "";
      }
      const b = resolved(job.build(ref));
      const out = buildDocx(form.ents, b.vars, { lists: b.lists, swap: form.swap, ...extra, edits });
      saveBlob(safeName(job.fileName) + ".docx", out.blob);
      await job.log(ref);
      onClose();
    } catch (e) {
      setErr((e as Error).message || "تعذّر إنشاء الملف.");
      setBusy("");
    }
  }

  const field = (k: string) => {
    const v = base.vars[k] ?? "";
    const miss = isMissing(v);
    const long = v.length > 70 || ["P1", "P2", "CASE_INFO", "PARTIES_REP", "REASON", "REASON_DEP", "LH_LINE3"].includes(k);
    const val = over[k] ?? (miss ? "" : v);
    const set = (x: string) => setOver({ ...over, [k]: x });
    const showMiss = miss && !(over[k] ?? "").trim();
    return (
      <label key={k} className="block text-xs">
        <span className={showMiss ? "font-semibold text-amber-700" : "text-muted"}>
          {LABELS[k] ?? k}
          {showMiss && " — ناقص"}
        </span>
        {long ? (
          <textarea rows={2} value={val} onChange={(e) => set(e.target.value)} className={`${inputCls} leading-6 ${showMiss ? "border-amber-400 bg-amber-50" : ""}`} />
        ) : (
          <input value={val} onChange={(e) => set(e.target.value)} className={`${inputCls} ${showMiss ? "border-amber-400 bg-amber-50" : ""}`} />
        )}
      </label>
    );
  };

  const pr = sel ? preview?.paras.get(sel.i) : null;
  const selText = sel ? (edits[sel.i] !== undefined ? edits[sel.i] ?? "" : pr?.text ?? sel.text) : "";
  const hasRef = !!job.refNow;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 p-2 sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={job.title} onMouseDown={(e) => e.stopPropagation()} className="flex w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center gap-3 border-b border-line px-5 py-3">
          <div className="flex-1">
            <h3 className="text-lg font-semibold">معاينة وتعديل: {job.title}</h3>
            {job.sub && <p className="text-xs text-muted">{job.sub}</p>}
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="text-2xl leading-none text-muted">
            ×
          </button>
        </div>

        {loadErr ? (
          <p className="m-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{loadErr}</p>
        ) : (
          <div className="grid min-h-0 flex-1 lg:grid-cols-[370px_1fr]">
            {/* the side panel: the selected paragraph, then the fields */}
            <div className="min-h-0 space-y-4 overflow-y-auto border-line p-4 lg:border-l">
              {sel ? (
                <div className="rounded-xl border-2 border-brand bg-brand-soft/30 p-3">
                  <div className="mb-1 flex items-center gap-2">
                    <b className="flex-1 text-sm">نص الفقرة المحددة</b>
                    <button onClick={() => setSel(null)} className="text-xs text-muted hover:text-ink">
                      تم ✓
                    </button>
                  </div>
                  {sel.deleted || edits[sel.i] === null ? (
                    <div className="space-y-2 text-sm">
                      <p className="text-red-700">هذه الفقرة محذوفة من الملف.</p>
                      <button onClick={() => resetPara(sel.i)} className="rounded-lg border border-line px-3 py-1 text-xs">
                        ↺ استرجاع الفقرة
                      </button>
                    </div>
                  ) : (
                    <>
                      <textarea autoFocus rows={Math.min(12, Math.max(3, Math.ceil(selText.length / 42) + 1))} value={selText} onChange={(e) => setPara(sel.i, e.target.value)} className={`${inputCls} leading-7`} />
                      <p className="mt-1 text-[11px] leading-5 text-muted">يبقى تنسيق الفقرة كما هو (الخط والحجم والمحاذاة). الفقرة المعدّلة يدوياً لا تتأثر بعد ذلك بتغيير الحقول.</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {edits[sel.i] !== undefined && (
                          <button onClick={() => resetPara(sel.i)} className="rounded-lg border border-line px-3 py-1 text-xs">
                            ↺ إرجاع النص الأصلي
                          </button>
                        )}
                        {!sel.inTable && (
                          <button onClick={() => setPara(sel.i, null)} className="rounded-lg border border-red-200 px-3 py-1 text-xs text-red-700">
                            حذف الفقرة
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-xs leading-6">
                  عدّل الحقول أدناه، أو <b>اضغط على أي فقرة في المعاينة</b> لتعديل نصها كما تريد. ما تراه هو ما سيُنزَّل في ملف Word.
                </p>
              )}
              {note && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{note}</p>}

              {edited.size > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="flex-1 text-muted">{edited.size === 1 ? "فقرة واحدة معدّلة يدوياً" : `${edited.size} فقرات معدّلة يدوياً`}</span>
                  <button onClick={() => (setEdits({}), setSel(null))} className="text-brand underline">
                    إرجاع الكل
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <b className="block text-sm">الحقول</b>
                <div className="rounded-lg bg-surface-2 px-3 py-2 text-xs">
                  <span className="text-muted">الرقم المرجعي: </span>
                  {hasRef ? <b>{showRef(job.refNow!)}</b> : <span className="text-muted">{job.issue ? "يُكتب عند إصداره من الزر أسفل النافذة" : "بدون رقم"}</span>}
                </div>
                {fieldKeys.filter((k) => !HEAD_KEYS.includes(k)).map(field)}
                {listKeys.map((k) => {
                  const src = base.lists[k] ?? [];
                  const miss = !src.length || src.every(isMissing);
                  const val = lists[k] ?? (miss ? "" : src.join("\n"));
                  const showMiss = miss && !(lists[k] ?? "").trim();
                  return (
                    <label key={k} className="block text-xs">
                      <span className={showMiss ? "font-semibold text-amber-700" : "text-muted"}>
                        {LABELS[k] ?? k}
                        {showMiss && " — ناقص"}
                      </span>
                      <textarea rows={Math.min(8, Math.max(3, val.split("\n").length + 1))} value={val} onChange={(e) => setList(k, e.target.value)} className={`${inputCls} leading-6 ${showMiss ? "border-amber-400 bg-amber-50" : ""}`} />
                    </label>
                  );
                })}
                {fieldKeys.some((k) => HEAD_KEYS.includes(k)) && (
                  <details className="rounded-lg border border-line px-3 py-2">
                    <summary className="cursor-pointer text-xs text-muted">الترويسة والتوقيع (من بيانات المكتب)</summary>
                    <div className="mt-2 space-y-3">{fieldKeys.filter((k) => HEAD_KEYS.includes(k)).map(field)}</div>
                  </details>
                )}
                {form?.own && <p className="text-[11px] text-muted">النموذج: قالب Word الخاص بمكتبكم.</p>}
              </div>
            </div>

            {/* the page */}
            <div ref={paperBox} className="min-h-0 overflow-auto bg-[#e9e6e1] p-3" onClick={() => setSel(null)}>
              {!preview ? (
                <p className="p-10 text-center text-sm text-muted">جارٍ تحضير المعاينة…</p>
              ) : (
                <div style={{ width: preview.page.w * zoom }} className="mx-auto">
                  <div
                    dir="rtl"
                    className="relative bg-white text-[#222] shadow-md"
                    style={{
                      width: preview.page.w,
                      minHeight: preview.page.h,
                      zoom,
                      // on the office paper the footer sits at the foot of the page, as in Word: room is kept for it
                      padding: `${preview.page.padT}px ${preview.page.padR}px ${preview.page.padB + (paper ? 80 : 0)}px ${preview.page.padL}px`,
                      fontFamily: "Arial, 'IBM Plex Sans Arabic', sans-serif",
                      fontSize: 16,
                      backgroundImage: xml?.wm ? `url(${xml.wm})` : undefined,
                      backgroundRepeat: "no-repeat",
                      backgroundPosition: "center 45%",
                      backgroundSize: "62%",
                    }}
                  >
                    {paper && (
                      <div className="mb-4 text-center text-[13px] leading-6 text-[#555]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {xml?.band && <img src={xml.band} alt="ترويسة المكتب" className="mx-auto w-full" />}
                        {paper.head.map((l, i) => <div key={i}>{l}</div>)}
                      </div>
                    )}
                    {preview.node}
                    {paper && paper.foot.length > 0 && (
                      <div className="absolute inset-x-0 bottom-0 mx-auto border-t border-[#ccc] pt-2 text-center text-[11px] leading-5 text-[#777]" dir="ltr" style={{ marginInline: preview.page.padL, marginBottom: Math.max(24, preview.page.padB / 2) }}>
                        {paper.foot.map((l, i) => <div key={i}>{l}</div>)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          <div className="min-w-0 flex-1 text-xs">
            {err ? (
              <span className="text-red-700">{err}</span>
            ) : missing.length ? (
              <span className="text-amber-800">
                ⚠ ناقص ({missing.length}): {missing.join("، ")} — يبقى مكانه نقاطاً في الملف إن لم تكمله.
              </span>
            ) : (
              <span className="text-green-700">✓ كل الحقول مكتملة.</span>
            )}
          </div>
          {hasRef ? (
            <>
              {job.issue && (
                <button disabled={!!busy || !form} onClick={() => download("issue")} className="rounded-lg border border-line px-4 py-2 text-sm disabled:opacity-60">
                  {busy === "issue" ? "جارٍ الإصدار…" : "إصدار رقم جديد ثم تنزيل"}
                </button>
              )}
              <button disabled={!!busy || !form} onClick={() => download("now")} className="rounded-lg bg-ink px-5 py-2 text-sm font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
                {busy === "now" ? "جارٍ الإنشاء…" : `⬇ تنزيل Word بالرقم ${showRef(job.refNow!)}`}
              </button>
            </>
          ) : (
            <>
              <button disabled={!!busy || !form} onClick={() => download("none")} className={`rounded-lg px-4 py-2 text-sm disabled:opacity-60 ${job.issue ? "border border-line" : "bg-ink font-semibold text-white hover:bg-ink-hover"}`}>
                {busy === "none" ? "جارٍ الإنشاء…" : job.issue ? "تنزيل بدون رقم" : "⬇ تنزيل Word"}
              </button>
              {job.issue && (
                <button disabled={!!busy || !form} onClick={() => download("issue")} className="rounded-lg bg-ink px-5 py-2 text-sm font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
                  {busy === "issue" ? "جارٍ الإصدار…" : `إصدار رقم مرجعي${job.refLabel ? ` (${job.refLabel})` : ""} ثم تنزيل Word`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
