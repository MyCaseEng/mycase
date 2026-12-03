"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import SubmitButton from "@/components/submit-button";
import { DEFAULT_COUNTRY } from "@/lib/countries";
import CountryPicker from "@/components/country-picker";
import { EXPERTISE_FIELDS, DEFAULT_SPECIALTY } from "@/lib/specialties";
import { createOfficeForm, createFromSignup } from "./actions";
import type { SetupRes } from "@/lib/office-setup";

// a full reload after the office exists, so every page reads the new membership
const goIn = () => window.location.assign("/"); // eslint-disable-line @next/next/no-location-assign-relative-destination

const field = "w-full rounded-lg border border-line px-3 py-2 outline-none focus:border-brand";

export type Door = "expert" | "arbitrator";
const PROFESSIONS = ["محامٍ", "مهندس", "محاسب", "خبير مالي", "مستشار قانوني", "أخرى"];

// The office details, shared by the sign-up form and the welcome page. The «خبير» door asks for the expertise
// (and whether he also arbitrates); the «محكّم» door asks for the arbitrator (and whether he is also a registered expert).
export function OfficeFields({ v, door = "expert" }: { v?: Partial<Record<string, string>>; door?: Door }) {
  const [also, setAlso] = useState(door === "expert" ? v?.also_arb === "yes" : v?.also_exp === "yes");
  const expertFields = (
    <>
      <label className="block text-sm text-muted">
        نوع وتخصص الخبرة
        <select name="specialty" defaultValue={v?.specialty || DEFAULT_SPECIALTY} className={`mt-1 bg-white text-foreground ${field}`}>
          {EXPERTISE_FIELDS().map((sp) => (
            <option key={sp.code} value={sp.code}>{sp.name}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm text-muted">
        رقم قيد الخبير
        <input name="reg" dir="ltr" maxLength={40} defaultValue={v?.reg} placeholder="كما في شهادة القيد لدى الجهة المختصة" className={`mt-1 text-right text-foreground ${field}`} />
        <span className="mt-1 block text-xs">يُطبع في ترويسة النماذج، ويدخل في الرقم المرجعي لمستنداتك. يمكن تعديله لاحقاً من الإعدادات.</span>
      </label>
    </>
  );
  const arbFields = (
    <>
      <label className="block text-sm text-muted">
        رقم القيد في جدول المحكّمين بوزارة العدل (اختياري)
        <input name="arb_reg" dir="ltr" maxLength={40} defaultValue={v?.arb_reg} className={`mt-1 text-right text-foreground ${field}`} />
      </label>
      <label className="block text-sm text-muted">
        مراكز التحكيم المدرج فيها (اختياري)
        <input name="centers" maxLength={200} defaultValue={v?.centers} placeholder="مثل: مركز قطر الدولي للتوفيق والتحكيم" className={`mt-1 text-foreground ${field}`} />
      </label>
    </>
  );
  const question = (name: string, text: string) => (
    <fieldset className="rounded-lg border border-line p-3 text-sm">
      <legend className="px-1 font-medium text-foreground">{text}</legend>
      <div className="flex gap-4">
        {[["yes", "نعم"], ["no", "لا"]].map(([val, l]) => (
          <label key={val} className="flex items-center gap-1.5">
            <input type="radio" name={name} value={val} checked={(val === "yes") === also} onChange={() => setAlso(val === "yes")} className="accent-[var(--brand)]" />
            {l}
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <>
      <input type="hidden" name="door" value={door} />
      <input name="name" required defaultValue={v?.name} placeholder={door === "arbitrator" ? "اسم المكتب (مثل: مكتب المحكّم فلان)" : "اسم المكتب"} className={field} />
      <div className="block text-sm text-muted">
        دولة المكتب
        <CountryPicker name="country" defaultValue={v?.country || DEFAULT_COUNTRY} />
      </div>
      {door === "expert" ? (
        <>
          {expertFields}
          <label className="block text-sm text-muted">
            اسم الخبير
            <input name="display" required defaultValue={v?.display} placeholder="مثل: م. سالم عبد الله" className={`mt-1 text-foreground ${field}`} />
            <span className="mt-1 block text-xs">يُكتب تلقائياً في توقيع كل الخطابات والمحاضر والتقارير، ويظهر للفريق. يمكن تعديله لاحقاً من الإعدادات.</span>
          </label>
          {question("also_arb", "هل تمارس التحكيم أيضاً؟")}
          {also && arbFields}
        </>
      ) : (
        <>
          <label className="block text-sm text-muted">
            اسم المحكّم
            <input name="display" required defaultValue={v?.display} placeholder="كما يُكتب في التوقيع" className={`mt-1 text-foreground ${field}`} />
          </label>
          <label className="block text-sm text-muted">
            الصفة المهنية
            <select name="profession" defaultValue={v?.profession || PROFESSIONS[0]} className={`mt-1 bg-white text-foreground ${field}`}>
              {PROFESSIONS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          {arbFields}
          {question("also_exp", "هل أنت أيضاً خبير مقيّد لدى وزارة العدل؟")}
          {also && expertFields}
        </>
      )}
    </>
  );
}

export function TermsBox({ checked, onChange }: { checked?: boolean; onChange?: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 rounded-lg bg-background p-3 text-sm">
      <input
        type="checkbox"
        name="agree"
        required
        {...(onChange ? { checked, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.checked) } : {})}
        className="mt-1 size-4 accent-[var(--brand)]"
      />
      <span>
        قرأتُ{" "}
        <a href="/terms" target="_blank" className="font-semibold text-brand underline underline-offset-4">
          شروط الاستخدام
        </a>{" "}
        وأوافق عليها، وأقرّ بأنني صاحب المكتب أو مفوَّض عنه.
      </span>
    </label>
  );
}

export function OfficeForm({ v, more = false }: { v?: Partial<Record<string, string>>; more?: boolean }) {
  const [door, setDoor] = useState<Door>(v?.door === "arbitrator" ? "arbitrator" : "expert");
  const [res, action] = useActionState<SetupRes, FormData>(createOfficeForm, null);
  useEffect(() => {
    if (res?.ok && !res.text) goIn();
  }, [res]);
  return (
    <form action={action} className="space-y-3">
      {more && <input type="hidden" name="more" value="1" />}
      <div className="grid grid-cols-2 gap-2">
        {(["expert", "arbitrator"] as Door[]).map((d) => (
          <button key={d} type="button" onClick={() => setDoor(d)} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${door === d ? "border-brand bg-brand-soft text-brand" : "border-line"}`}>
            {d === "expert" ? "خبير" : "محكّم"}
          </button>
        ))}
      </div>
      <OfficeFields key={door} v={v} door={door} />
      <TermsBox />
      <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">سنضيف إلى مكتبك دعوى نموذجية ببيانات تجريبية لتتعرّف على المنصة، ويمكنك حذفها متى شئت.</p>
      {res && <p className={`rounded-lg p-3 text-sm ${res.ok ? "bg-amber-50 text-amber-900" : "bg-red-50 text-red-700"}`}>{res.text}</p>}
      {res?.ok && (
        <button type="button" onClick={goIn} className="w-full rounded-lg border border-line py-2 font-semibold">متابعة إلى المكتب</button>
      )}
      <SubmitButton pendingText="جارٍ إنشاء المكتب…" className="w-full rounded-lg bg-ink py-2.5 font-semibold text-white hover:bg-ink-hover">
        إنشاء المكتب
      </SubmitButton>
    </form>
  );
}

// After the one-step sign-up: the office is created from the details kept with the account
export function AutoSetup({ v }: { v: Partial<Record<string, string>> }) {
  const [res, setRes] = useState<SetupRes>(null);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    createFromSignup().then((r) => {
      if (r?.ok && !r.text) goIn();
      else setRes(r);
    });
  }, []);
  if (!res) return <p className="py-6 text-center text-muted">جارٍ تجهيز مكتبك…</p>;
  if (res.ok)
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{res.text}</p>
        <button onClick={goIn} className="w-full rounded-lg bg-ink py-2.5 font-semibold text-white">متابعة</button>
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{res.text}</p>
      <OfficeForm v={v} />
    </div>
  );
}
