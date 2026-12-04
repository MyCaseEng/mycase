"use client";
// Registering a request for arbitration: the parties, the agreement, the tribunal, and the conflict check before accepting.
import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { createArb, conflictCheck, type Res } from "../arb-actions";
import { ArbFields } from "../[id]/arb/arb-view";
import type { ConflictHit } from "@/lib/arb";
import { Field, Msg, inputCls } from "@/components/ui";
import ImportPdf from "@/components/import-pdf";
import type { ArbExtracted } from "@/lib/extract";

const APPOINTED: Record<string, string> = { claimant: "عيّنه المحتكم", respondent: "عيّنه المحتكم ضده", parties: "باتفاق الطرفين", coarbs: "اختاره المحكّمان", institution: "عيّنه المركز" };

export default function ArbNew({ suggested, officeId }: { suggested: string; officeId: string }) {
  const [res, action, pending] = useActionState<Res, FormData>(createArb, null);
  const [type, setType] = useState<"adhoc" | "institutional">("adhoc");
  const [hits, setHits] = useState<ConflictHit[] | null>(null);
  const [checking, start] = useTransition();
  const [names, setNames] = useState({ c: "", r: "", cl: "", rl: "" });
  // a request read from a PDF fills the form; nothing is saved before «قيد طلب التحكيم»
  const [imp, setImp] = useState<{ ex: ArbExtracted & { pages?: number; read?: number }; path: string } | null>(null);
  const [manual, setManual] = useState(false);
  const all = [...names.c.split("\n"), ...names.r.split("\n"), names.cl, names.rl].map((x) => x.trim()).filter(Boolean);
  const onImport = (ex: ArbExtracted, path: string) => {
    setImp({ ex, path });
    setType(ex.arb_type);
    setHits(null);
    setNames({
      c: ex.claimants.map((p) => p.name).join("\n"),
      r: ex.respondents.map((p) => p.name).join("\n"),
      cl: ex.claimants.find((p) => p.lawyer)?.lawyer ?? "",
      rl: ex.respondents.find((p) => p.lawyer)?.lawyer ?? "",
    });
  };
  // the parties' contacts read from the file, matched to the names as finally written in the form
  const partiesJson = () => {
    if (!imp) return "";
    const pick = (list: ArbExtracted["claimants"], text: string, role: string) =>
      text.split("\n").map((x) => x.trim()).filter(Boolean).map((name) => ({ ...(list.find((p) => p.name === name) ?? {}), name, role }));
    return JSON.stringify([...pick(imp.ex.claimants, names.c, "المحتكم"), ...pick(imp.ex.respondents, names.r, "المحتكم ضده")]);
  };
  const ex = imp?.ex;
  if (!imp && !manual)
    return (
      <div className="space-y-4">
        <ImportPdf<ArbExtracted> officeId={officeId} folder="imports" kind="arbitration" label="استيراد طلب التحكيم من ملف PDF" onDone={onImport} />
        <button onClick={() => setManual(true)} className="text-sm text-muted underline-offset-4 hover:underline">
          أو أدخل طلب التحكيم يدوياً
        </button>
      </div>
    );
  return (
    <form action={action} className="space-y-5">
      {imp && ex && (
        <div className="rounded-xl border border-gold/40 bg-gold-soft p-4 text-sm leading-7">
          <input type="hidden" name="source_file" value={imp.path} />
          <input type="hidden" name="parties_json" value={partiesJson()} />
          <b>استُخرجت البيانات من الملف.</b> راجع الحقول وصحّح ما يلزم، ثم اضغط «قيد طلب التحكيم». لن يُحفظ شيء قبل ذلك.
          {ex.requestPages && <div>طلب التحكيم في الصفحات: <b>{ex.requestPages}</b></div>}
          {(ex.pages ?? 0) > 25 && <div className="text-muted">الملف {ex.pages} صفحة؛ بُحث فيه كله ثم قُرئت بدقة {ex.read} صفحة مهمة.</div>}
          {ex.summary && <div className="text-muted">ملخص: {ex.summary}</div>}
          {ex.arbitrators.length > 0 && (
            <div className="text-muted">
              المحكّمون المذكورون في الملف: {ex.arbitrators.map((a) => a.name + (APPOINTED[a.appointed_by] ? ` (${APPOINTED[a.appointed_by]})` : "")).join("، ")}. أضفهم في «هيئة التحكيم» بعد القيد.
            </div>
          )}
          {ex.warnings && <div className="text-amber-800">⚠ {ex.warnings}</div>}
          <button type="button" onClick={() => { setImp(null); setManual(false); }} className="mt-1 text-xs text-muted underline-offset-4 hover:underline">
            ملف آخر
          </button>
        </div>
      )}
      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-3 font-semibold">1. الطلب والأطراف</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="رقم ملف التحكيم في المكتب">
            <input name="case_no" defaultValue={suggested} className={inputCls} />
            <span className="mt-1 block text-xs text-muted">رقم داخلي بالصيغة «الرقم - السنة». رقم القضية لدى المركز يُكتب في خانته أدناه.</span>
          </Field>
          <span />
          <Field label="المحتكم (طرف في كل سطر) *">
            <textarea name="claimants" rows={2} required value={names.c} onChange={(e) => setNames({ ...names, c: e.target.value })} className={inputCls + " leading-7"} />
          </Field>
          <Field label="المحتكم ضده (طرف في كل سطر) *">
            <textarea name="respondents" rows={2} required value={names.r} onChange={(e) => setNames({ ...names, r: e.target.value })} className={inputCls + " leading-7"} />
          </Field>
          <Field label="وكيل المحتكم (محامٍ أو مكتب محاماة)">
            <input name="claimant_lawyer" value={names.cl} onChange={(e) => setNames({ ...names, cl: e.target.value })} className={inputCls} />
          </Field>
          <Field label="وكيل المحتكم ضده">
            <input name="respondent_lawyer" value={names.rl} onChange={(e) => setNames({ ...names, rl: e.target.value })} className={inputCls} />
          </Field>
        </div>
        <p className="mt-2 text-xs text-muted">{imp ? "العناوين والبريد والهواتف المقروءة من الملف تُحفظ مع كل طرف، وتُراجع من صفحة الملف بعد إنشائه." : "العناوين والبريد والهواتف تُكمل من صفحة الملف بعد إنشائه."}</p>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-1 font-semibold">2. فحص التعارض قبل القبول</h2>
        <p className="mb-3 text-sm text-muted">يبحث في كل دعاوى المكتب، خبرةً وتحكيماً، عن أسماء الأطراف ووكلائهم. أي علاقة سابقة يجب الإفصاح عنها كتابةً (المادة 11(3)).</p>
        <button type="button" disabled={checking || !all.length} onClick={() => start(async () => setHits(await conflictCheck(all)))} className="rounded-lg border border-line px-4 py-2 text-sm hover:bg-background disabled:opacity-50">
          {checking ? "جارٍ الفحص…" : "افحص الآن"}
        </button>
        {hits && (
          <div className="mt-3 text-sm">
            {hits.length ? (
              <ul className="space-y-1">
                {hits.map((h, i) => (
                  <li key={i} className="rounded bg-amber-50 px-2 py-1 text-amber-900">
                    «{h.who}» ورد بصفة {h.as} في {h.kind}:{" "}
                    <Link href={`/cases/${h.caseId}`} target="_blank" className="underline">
                      {h.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded bg-emerald-50 px-2 py-1 text-emerald-800">لا تطابق في دعاوى المكتب.</p>
            )}
            <input type="hidden" name="conflict_note" value={hits.length ? hits.map((h) => `${h.who} — ${h.label}`).join("؛ ") : "لا تطابق"} />
            <label className="mt-2 flex items-center gap-2">
              <input type="checkbox" name="conflict_reviewed" className="size-4 accent-[var(--brand)]" />
              راجعتُ نتيجة الفحص، وسأُفصح كتابةً عن أي ظرف يستحق الإفصاح
            </label>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-3 font-semibold">3. التحكيم واتفاقه</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <ArbFields
            key={imp?.path ?? "manual"}
            a={
              ex
                ? {
                    institution: ex.institution, inst_case_no: ex.inst_case_no, rules: ex.rules, tribunal_size: ex.tribunal_size ?? undefined,
                    seat: ex.seat, language: ex.language, law: ex.law, subject: ex.subject, claim_amount: ex.claim_amount, currency: ex.currency,
                    request_date: ex.request_date, agreement_ref: ex.agreement_ref, agreement_date: ex.agreement_date || null, agreement_text: ex.agreement_text,
                    award_term_days: ex.award_term_days,
                  }
                : undefined
            }
            type={type}
            setType={setType}
            creating
          />
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-lg bg-ink px-8 py-2.5 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
          {pending ? "جارٍ الإنشاء…" : "قيد طلب التحكيم"}
        </button>
        <Msg res={res} />
      </div>
    </form>
  );
}
