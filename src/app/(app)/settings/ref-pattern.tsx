"use client";
// A reference-number pattern (expertise or arbitration): tokens in any order with any separators, with a live example.
import { useRef, useState } from "react";
import { REF_TOKENS, formatRef, showRef } from "@/lib/refs";

export default function RefPatternField({
  name = "refPattern",
  initial,
  fallback,
  reg,
  regLabel = "رقم قيد الخبير",
  sample = "محضر اجتماع",
  sampleNo = "888 - 2026",
  disabled,
}: {
  name?: string;
  initial: string;
  fallback: string;
  reg: string;
  regLabel?: string;
  sample?: string;
  sampleNo?: string;
  disabled: boolean;
}) {
  const [v, setV] = useState(initial || fallback);
  const box = useRef<HTMLInputElement>(null);
  const year = new Date().getFullYear();
  const insert = (t: string) => {
    const el = box.current;
    const at = el?.selectionStart ?? v.length;
    const next = v.slice(0, at) + t + v.slice(el?.selectionEnd ?? at);
    setV(next);
    requestAnimationFrame(() => el?.setSelectionRange(at + t.length, at + t.length));
  };
  const ok = v.includes("{تسلسل}");
  return (
    <div className="space-y-2">
      <span className="text-sm text-muted">صيغة الرقم المرجعي</span>
      <input ref={box} name={name} dir="rtl" value={v} onChange={(e) => setV(e.target.value)} disabled={disabled} className="w-full rounded-lg border border-line px-3 py-2 font-mono disabled:bg-background" />
      {!disabled && (
        <div className="flex flex-wrap gap-1.5">
          {REF_TOKENS.map(([t, l]) => (
            <button key={t} type="button" onClick={() => insert(t)} className="rounded-full border border-line px-2.5 py-0.5 text-xs hover:border-brand">
              + {t === "{قيد}" ? regLabel : t === "{رقم_الدعوى}" && name !== "refPattern" ? "رقم ملف التحكيم" : l}
            </button>
          ))}
          <button type="button" onClick={() => setV(fallback)} className="rounded-full px-2.5 py-0.5 text-xs text-muted hover:text-brand">
            الصيغة القياسية
          </button>
        </div>
      )}
      <div className="rounded-lg bg-background px-3 py-2 text-sm">
        مثال:{" "}
        <b>{showRef(formatRef(v, { reg: reg || "1234", cat: sample, seq: 2, year, caseNo: sampleNo }))}</b>
        <span className="ms-2 text-xs text-muted">({sample}، المستند الثاني في السنة)</span>
        {!reg && v.includes("{قيد}") && <span className="ms-2 text-xs text-muted">({regLabel} في المثال افتراضي، أدخله في «بيانات المكتب»)</span>}
      </div>
      {!ok && <p className="text-xs text-red-700">يجب أن تحتوي الصيغة على التسلسل {"{تسلسل}"}.</p>}
    </div>
  );
}
