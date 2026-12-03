"use client";
// The arbitration settings, laid out in two clear sections, with a live preview of the letterhead line.
import { useState } from "react";

const input = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand disabled:bg-background";

function Section({ n, title, sub, children }: { n: number; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white">
      <header className="flex items-start gap-3 border-b border-line bg-background/60 px-5 py-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{n}</span>
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-xs text-muted">{sub}</p>
        </div>
      </header>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

function F({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs leading-5 text-muted">{hint}</span>}
    </label>
  );
}

export default function ArbSettings({
  v,
  d,
  name,
  disabled,
}: {
  v: { profession: string; reg: string; centers: string };
  d: { seat: string; language: string; law: string; currency: string; rules: string; replyDays: number };
  name: string;
  disabled: boolean;
}) {
  const [p, setP] = useState(v.profession);
  const [r, setR] = useState(v.reg);
  const line = [name || "اسم صاحب المكتب", p, r ? `رقم القيد في جدول المحكّمين: ${r}` : ""].filter(Boolean).join(" — ");
  return (
    <div className="space-y-5">
      <Section n={1} title="بيانات المحكّم" sub="تُطبع في ترويسة كل نماذج التحكيم: القبول والإفصاح، والأوامر الإجرائية، والمحاضر، والحكم.">
        <div className="grid gap-4 sm:grid-cols-2">
          <F label="الصفة المهنية" hint="مهنتك فقط، دون اسمك. الاسم يؤخذ من «بيانات المكتب».">
            <input name="arb_profession" value={p} onChange={(e) => setP(e.target.value)} disabled={disabled} list="professions" placeholder="مثل: مهندس مدني، محامٍ، محاسب قانوني" className={input} />
            <datalist id="professions">
              {["مهندس", "مهندس مدني", "مهندس معماري", "محامٍ", "محاسب قانوني", "خبير مالي", "مستشار قانوني"].map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </F>
          <F label="رقم القيد في جدول المحكّمين بوزارة العدل" hint="اختياري. يُكتب إن كنت مقيّداً في الجدول (المادة 37 من قانون التحكيم).">
            <input name="arb_reg" value={r} onChange={(e) => setR(e.target.value)} disabled={disabled} dir="ltr" className={input + " text-right"} />
          </F>
          <F label="مراكز التحكيم المدرج فيها" hint="اختياري. للعرض في ملفك فقط، ولا يُطبع في النماذج.">
            <input name="arb_centers" defaultValue={v.centers} disabled={disabled} placeholder="مثل: مركز قطر الدولي للتوفيق والتحكيم" className={input} />
          </F>
        </div>
        <div className="rounded-lg border border-dashed border-brand/40 bg-brand-soft p-3">
          <div className="mb-1 text-xs font-semibold text-brand">هكذا يظهر السطر الثاني في ترويسة نماذج التحكيم</div>
          <div className="text-center text-sm">{line}</div>
        </div>
      </Section>

      <Section n={2} title="القيم الافتراضية لكل ملف تحكيم جديد" sub="تُملأ تلقائياً في نموذج «قيد طلب تحكيم»، وتعدّلها في كل ملف حسب اتفاق التحكيم.">
        <div className="grid gap-4 sm:grid-cols-3">
          <F label="مقر التحكيم" hint="يُذكر في الحكم، ويُعدّ صادراً فيه (المادة 31(3)).">
            <input name="seat" defaultValue={d.seat} disabled={disabled} className={input} />
          </F>
          <F label="لغة التحكيم" hint="لغة المذكرات والقرارات والحكم (المادة 22).">
            <input name="language" defaultValue={d.language} disabled={disabled} className={input} />
          </F>
          <F label="القانون الواجب التطبيق" hint="على موضوع النزاع (المادة 28).">
            <input name="law" defaultValue={d.law} disabled={disabled} className={input} />
          </F>
          <F label="العملة" hint="لقيمة المطالبة ومقدّم الأتعاب.">
            <input name="currency" defaultValue={d.currency} disabled={disabled} className={input} />
          </F>
          <F label="القواعد الإجرائية" hint="اتركها فارغة إن لم تكن هناك قواعد معتادة؛ تحددها الهيئة (المادة 19).">
            <input name="rules" defaultValue={d.rules} disabled={disabled} placeholder="مثل: قواعد مركز قطر الدولي للتوفيق والتحكيم" className={input} />
          </F>
          <F label="مهلة الرد على المذكرات (أيام)" hint="المدة المقترحة لرد الطرف الآخر على كل مذكرة.">
            <input name="replyDays" type="number" min={1} defaultValue={d.replyDays} disabled={disabled} className={input} />
          </F>
        </div>
      </Section>

      <p className="text-xs text-muted">صيغة الرقم المرجعي واحدة للمكتب كله، وتُعدَّل من «الأرقام المرجعية والأسئلة».</p>
    </div>
  );
}
