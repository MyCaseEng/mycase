"use client";
// Registering a request for arbitration: the parties, the agreement, the tribunal, and the conflict check before accepting.
import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { createArb, conflictCheck, type Res } from "../arb-actions";
import { ArbFields } from "../[id]/arb/arb-view";
import type { ConflictHit } from "@/lib/arb";
import { Field, Msg, inputCls } from "@/components/ui";

export default function ArbNew({ suggested, defaults }: { suggested: string; defaults?: { seat: string; language: string; law: string; currency: string; rules: string } }) {
  const [res, action, pending] = useActionState<Res, FormData>(createArb, null);
  const [type, setType] = useState<"adhoc" | "institutional">("adhoc");
  const [hits, setHits] = useState<ConflictHit[] | null>(null);
  const [checking, start] = useTransition();
  const [names, setNames] = useState({ c: "", r: "", cl: "", rl: "" });
  const all = [...names.c.split("\n"), ...names.r.split("\n"), names.cl, names.rl].map((x) => x.trim()).filter(Boolean);
  return (
    <form action={action} className="space-y-5">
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
        <p className="mt-2 text-xs text-muted">العناوين والبريد والهواتف تُكمل من صفحة الملف بعد إنشائه.</p>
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
          <ArbFields a={defaults ? { seat: defaults.seat, language: defaults.language, law: defaults.law, currency: defaults.currency, rules: defaults.rules } : undefined} type={type} setType={setType} creating />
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
