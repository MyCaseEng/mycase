import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { FORM_KINDS } from "@/lib/forms";
import { ARB_FORM_KINDS, professionOf } from "@/lib/arb-forms";
import { SRCS } from "@/lib/format";
import TemplateRow from "./template-row";
import LetterheadRow from "./letterhead-row";
import RefPatternField from "./ref-pattern";
import { DEFAULT_PATTERN, DEFAULT_ARB_PATTERN } from "@/lib/refs";
import SaveForm from "@/components/save-form";
import { countryName, flagUrl, validCountry } from "@/lib/countries";
import { SpecialtyIcon, specialtyOf } from "@/lib/specialties";
import Link from "next/link";
import TeamTab from "./team-tab";
import MailTab from "./mail-tab";
import { tabsFor, tabLabel, settingsHref, type SettingsTab as Tab } from "@/lib/settings-tabs";

async function saveOffice(_: unknown, form: FormData): Promise<{ ok: boolean; text: string }> {
  "use server";
  const ctx = await getCtx();
  const supabase = await createClient();
  const { error } = await supabase
    .from("offices")
    .update({
      name: String(form.get("name") || "").trim(),
      expert_name: String(form.get("expert") || "").trim() || null,
      address: String(form.get("address") || "").trim() || null,
      expert_reg: String(form.get("expert_reg") || "").trim() || null,
      phone: String(form.get("phone") || "").trim() || null,
      email: String(form.get("email") || "").trim() || null,
    })
    .eq("id", ctx.officeId);
  if (error) return { ok: false, text: "تعذّر الحفظ: " + error.message };
  if (form.has("arb_reg")) {
    const { error: e1 } = await supabase
      .from("offices")
      .update({ arb_reg: String(form.get("arb_reg") || "").trim() || null, arb_centers: String(form.get("arb_centers") || "").trim() || null, arb_profession: professionOf({ expertName: String(form.get("expert") || ""), profession: String(form.get("arb_profession") || "") }) || null })
      .eq("id", ctx.officeId);
    if (e1) return { ok: false, text: /arb_/.test(e1.message) ? "يلزم تشغيل تحديث قاعدة البيانات 0032 أولاً." : "تعذّر الحفظ: " + e1.message };
  }
  // what the office practises (update 0032). An activity that still has files cannot be removed.
  if (form.has("act_box")) {
    const acts = (["expertise", "arbitration"] as const).filter((a) => form.get("act_" + a) === "on");
    if (!acts.length) return { ok: false, text: "اختر نشاطاً واحداً على الأقل: الخبرة أو التحكيم." };
    const removed = ctx.activities.filter((a) => !(acts as readonly string[]).includes(a));
    for (const a of removed) {
      const { count } = await supabase.from("cases").select("id", { count: "exact", head: true }).eq("office_id", ctx.officeId).eq("kind", a).is("deleted_at", null);
      if ((count ?? 0) > 0) return { ok: false, text: `لا يمكن إلغاء ${a === "arbitration" ? "التحكيم" : "الخبرة"} وفيه ملفات قائمة.` };
    }
    const { error: e2 } = await supabase.from("offices").update({ activities: acts }).eq("id", ctx.officeId);
    if (e2) return { ok: false, text: /activities|arb_/.test(e2.message) ? "يلزم تشغيل تحديث قاعدة البيانات 0032 أولاً لتفعيل التحكيم." : "تعذّر الحفظ: " + e2.message };
    if (removed.length || acts.length !== ctx.activities.length) await supabase.from("activity").insert({ office_id: ctx.officeId, action: "تعديل نشاط المكتب", detail: { name: acts.map((a) => (a === "arbitration" ? "تحكيم" : "خبرة")).join(" و"), side: ctx.mode } });
  }
  // the office's map link (update 0034)
  if (form.has("map_url")) {
    const m = String(form.get("map_url") || "").trim();
    if (m && !/^https?:\/\//i.test(m)) return { ok: false, text: "رابط الموقع الجغرافي يجب أن يبدأ بـ https://" };
    const { error: e3 } = await supabase.from("offices").update({ map_url: m || null }).eq("id", ctx.officeId);
    if (e3) return { ok: false, text: /map_url/.test(e3.message) ? "حُفظت البيانات، لكن رابط الموقع يحتاج تشغيل تحديث قاعدة البيانات 0034 أولاً." : "تعذّر الحفظ: " + e3.message };
  }
  revalidatePath("/", "layout"); // the office name is in the letterhead of every page
  return { ok: true, text: "تم الحفظ" };
}


// the pattern of the office's reference numbers
async function saveRefs(_: unknown, form: FormData): Promise<{ ok: boolean; text: string }> {
  "use server";
  const ctx = await getCtx();
  const supabase = await createClient();
  // one pattern per side, each saved only when its section is shown
  const exp = form.has("refPattern") ? String(form.get("refPattern") || "").trim() : null;
  const arb = form.has("arbRefPattern") ? String(form.get("arbRefPattern") || "").trim() : null;
  if ((exp !== null && !exp.includes("{تسلسل}")) || (arb !== null && !arb.includes("{تسلسل}")))
    return { ok: false, text: "كل صيغة رقم مرجعي يجب أن تحتوي على التسلسل {تسلسل}." };
  if (exp !== null) {
    const { error } = await supabase.from("offices").update({ ref_pattern: exp }).eq("id", ctx.officeId);
    if (error) return { ok: false, text: "تعذّر الحفظ: " + error.message };
  }
  if (arb !== null) {
    const { error } = await supabase.from("offices").update({ arb_ref_pattern: arb }).eq("id", ctx.officeId);
    if (error) return { ok: false, text: /arb_ref_pattern/.test(error.message) ? "يلزم تشغيل تحديث قاعدة البيانات 0033 أولاً لحفظ أرقام التحكيم." : "تعذّر الحفظ: " + error.message };
  }
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: "تعديل صيغة الرقم المرجعي", detail: { side: ctx.mode } });
  revalidatePath("/settings");
  return { ok: true, text: "تم الحفظ" };
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const sp = await searchParams;
  const q = sp.tab;
  const ctx = await getCtx();
  const tab: Tab = tabsFor(ctx.activities).some((k) => k === q) ? (q as Tab) : "office";
  const supabase = await createClient();
  const { data: office } = await supabase.from("offices").select("*").eq("id", ctx.officeId).single();
  const { data: wordTpls } = await supabase.from("templates").select("kind, assign_src, file_name, updated_at").eq("office_id", ctx.officeId);
  const isAdmin = ctx.role === "admin";
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-bold">الإعدادات</h1>
      <nav className="flex flex-wrap gap-1 border-b border-line">
        {tabsFor(ctx.activities).map((k) => (
          <Link
            key={k}
            href={settingsHref(k)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? "border-brand font-semibold text-brand" : "border-transparent text-muted hover:text-foreground"}`}
          >
            {tabLabel(k)}
          </Link>
        ))}
      </nav>
      {tab === "team" && <TeamTab />}
      {tab === "mail" && <MailTab result={typeof sp.mail === "string" ? sp.mail : undefined} />}
      {tab === "office" && (
      <SaveForm action={saveOffice} canSave={isAdmin} className="space-y-5 rounded-xl border border-line bg-white p-5">
        {(() => {
          const exp = ctx.activities.includes("expertise"), arb = ctx.activities.includes("arbitration");
          const who = exp && arb ? "الخبير والمحكّم" : arb ? "المحكّم" : "الخبير";
          const field = "mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background";
          return (
            <>
              <div>
                <h2 className="text-lg font-semibold">{exp && arb ? "بيانات مكتب الخبرة والتحكيم" : arb ? "بيانات مكتب التحكيم" : "بيانات مكتب الخبرة"}</h2>
                <p className="text-sm text-muted">تُطبع في ترويسة كل النماذج: الخطابات والمحاضر والتقارير{arb ? " والأوامر الإجرائية والأحكام" : ""}.</p>
              </div>
              <label className="block">
                <span className="text-sm font-medium">اسم المكتب</span>
                <input name="name" defaultValue={office?.name ?? ""} disabled={!isAdmin} required className={field} />
              </label>
              <label className="block">
                <span className="text-sm font-medium">اسم {who}</span>
                <input name="expert" defaultValue={office?.expert_name ?? ""} disabled={!isAdmin} placeholder="إن تُرك فارغاً يوقَّع باسم صاحب الحساب" className={field} />
                <span className="mt-1 block text-xs text-muted">يُكتب في توقيع كل المستندات{exp && arb ? "، بصفة الخبير في دعاوى الخبرة وبصفة المحكّم في ملفات التحكيم" : ""}.</span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                {exp && (
                  <label className="block">
                    <span className="text-sm font-medium">رقم قيد الخبير</span>
                    <input name="expert_reg" defaultValue={office?.expert_reg ?? ""} disabled={!isAdmin} className={field} />
                    <span className="mt-1 block text-xs text-muted">في جدول الخبراء لدى وزارة العدل. يُطبع في ترويسة نماذج الخبرة ويدخل في الرقم المرجعي.</span>
                  </label>
                )}
                {arb && (
                  <label className="block">
                    <span className="text-sm font-medium">رقم قيد المحكّم <span className="font-normal text-muted">(إن وُجد)</span></span>
                    <input name="arb_reg" defaultValue={(office as { arb_reg?: string } | null)?.arb_reg ?? ""} disabled={!isAdmin} className={field} />
                    <span className="mt-1 block text-xs text-muted">في جدول المحكّمين لدى وزارة العدل. يُطبع في ترويسة نماذج التحكيم.</span>
                  </label>
                )}
              </div>
              {arb && (
                <label className="block">
                  <span className="text-sm font-medium">الصفة المهنية للمحكّم</span>
                  <input name="arb_profession" defaultValue={(office as { arb_profession?: string } | null)?.arb_profession ?? ""} disabled={!isAdmin} list="professions" placeholder="مثل: مهندس مدني، محامٍ، محاسب قانوني" className={field} />
                  <datalist id="professions">
                    {["مهندس", "مهندس مدني", "مهندس معماري", "محامٍ", "محاسب قانوني", "خبير مالي", "مستشار قانوني"].map((x) => (
                      <option key={x} value={x} />
                    ))}
                  </datalist>
                  <span className="mt-1 block text-xs text-muted">المهنة فقط دون الاسم. تُطبع في ترويسة نماذج التحكيم بعد اسم المحكّم: «م. فلان — مهندس مدني — رقم القيد في جدول المحكّمين».</span>
                </label>
              )}
              {arb && (
                <label className="block">
                  <span className="text-sm font-medium">مراكز التحكيم المدرج فيها <span className="font-normal text-muted">(إن وُجدت)</span></span>
                  <input name="arb_centers" defaultValue={(office as { arb_centers?: string } | null)?.arb_centers ?? ""} disabled={!isAdmin} placeholder="مثل: مركز قطر الدولي للتوفيق والتحكيم، غرفة قطر" className={field} />
                  <span className="mt-1 block text-xs text-muted">مركز أو أكثر، يُفصل بينها بفاصلة. للتعريف بالمكتب، ولا تُطبع في النماذج.</span>
                </label>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium">هاتف المكتب</span>
                  <input name="phone" dir="ltr" defaultValue={office?.phone ?? ""} disabled={!isAdmin} className={field + " text-right"} />
                </label>
                <label className="block">
                  <span className="text-sm font-medium">بريد المكتب</span>
                  <input name="email" type="email" dir="ltr" defaultValue={office?.email ?? ""} disabled={!isAdmin} className={field + " text-right"} />
                </label>
              </div>
              <label className="block">
                <span className="text-sm font-medium">عنوان المكتب</span>
                <input name="address" defaultValue={office?.address ?? ""} disabled={!isAdmin} className={field} />
                <span className="mt-1 block text-xs text-muted">يُطبع في الترويسة، وفي المحاضر إذا كان الموعد في مقر المكتب.</span>
              </label>
              <label className="block">
                <span className="text-sm font-medium">الموقع الجغرافي للمكتب</span>
                <input name="map_url" dir="ltr" defaultValue={(office as { map_url?: string } | null)?.map_url ?? ""} disabled={!isAdmin} placeholder="https://maps.app.goo.gl/…" className={field + " text-right"} />
                <span className="mt-1 block text-xs text-muted">رابط خرائط Google. يُضاف تلقائياً إلى إيميل كل اجتماع أو جلسة أو معاينة في مقر المكتب.</span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                {/* chosen once when the office is created: shown here, not edited */}
                <div>
                  <span className="text-sm font-medium">الدولة</span>
                  <div className="mt-1 flex items-center gap-2 rounded-lg border border-line bg-background px-3 py-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={flagUrl(validCountry(office?.country))} alt="" width={18} height={18} className="size-[18px] rounded-full" />
                    {countryName(office?.country)}
                  </div>
                  <span className="mt-1 block text-xs text-muted">تُحدَّد مرة واحدة عند إنشاء المكتب.</span>
                </div>
                {exp && (
                  <div>
                    <span className="text-sm font-medium">نوع وتخصص الخبرة</span>
                    <div className="mt-1 flex items-center gap-2 rounded-lg border border-line bg-background px-3 py-2">
                      <span className="text-brand"><SpecialtyIcon code={office?.specialty} size={18} /></span>
                      {specialtyOf(office?.specialty).name}
                    </div>
                    <span className="mt-1 block text-xs text-muted">يُحدَّد مرة واحدة عند إنشاء المكتب.</span>
                  </div>
                )}
              </div>
              <fieldset className="rounded-lg border border-line p-4">
                <legend className="px-1 text-sm font-medium">نشاط المكتب</legend>
                <input type="hidden" name="act_box" value="1" />
                <div className="flex flex-wrap gap-6">
                  {(["expertise", "arbitration"] as const).map((a) => (
                    <label key={a} className="flex items-center gap-2">
                      <input type="checkbox" name={"act_" + a} defaultChecked={ctx.activities.includes(a)} disabled={!isAdmin} className="size-4 accent-[var(--brand)]" />
                      {a === "expertise" ? "الخبرة القضائية" : "التحكيم"}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">من يمارس الاثنين يتنقل بينهما من مفتاح «الخبرة | التحكيم» أعلى الصفحة. بعد تفعيل نشاط جديد احفظ، فتظهر خاناته هنا وتبويب نماذجه في الإعدادات.</p>
              </fieldset>
              {!isAdmin && <p className="text-sm text-muted">يعدّل هذه البيانات صاحب المكتب.</p>}
            </>
          );
        })()}
      </SaveForm>
      )}
      {tab === "refs" && ctx.activities.includes("expertise") && (
      <SaveForm action={saveRefs} canSave={isAdmin} className="space-y-3 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">الأرقام المرجعية (الخبرة)</h2>
        <RefPatternField initial={office?.ref_pattern ?? ""} fallback={DEFAULT_PATTERN} reg={office?.expert_reg ?? ""} disabled={!isAdmin} />
        <p className="text-xs text-muted">لمستندات دعاوى الخبرة. تسلسلها خاص بها، ويبدأ من 001 مع كل سنة جديدة. الأرقام الصادرة سابقاً تبقى كما صدرت.</p>
      </SaveForm>
      )}
      {tab === "refs" && ctx.activities.includes("arbitration") && (
      <SaveForm action={saveRefs} canSave={isAdmin} className="space-y-3 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">الأرقام المرجعية (التحكيم)</h2>
        <RefPatternField
          name="arbRefPattern"
          initial={(office as { arb_ref_pattern?: string } | null)?.arb_ref_pattern ?? ""}
          fallback={DEFAULT_ARB_PATTERN}
          reg={(office as { arb_reg?: string } | null)?.arb_reg ?? ""}
          regLabel="رقم قيد المحكّم"
          sample="أمر إجرائي"
          sampleNo="002 - 2026"
          disabled={!isAdmin}
        />
        <p className="text-xs text-muted">لمستندات ملفات التحكيم. تسلسلها مستقل عن الخبرة، ويبدأ من 001 مع كل سنة جديدة. الأرقام الصادرة سابقاً تبقى كما صدرت.</p>
      </SaveForm>
      )}
      {(tab === "templates" || tab === "arb_templates") && (() => {
        const l = (wordTpls ?? []).find((x) => x.kind === "letterhead" && !x.assign_src);
        // one file uploaded in place of three forms or more is the office paper, not a form
        const byName = new Map<string, number>();
        (wordTpls ?? []).filter((x) => x.kind !== "letterhead" && x.file_name).forEach((x) => byName.set(x.file_name!, (byName.get(x.file_name!) ?? 0) + 1));
        const legacy = l ? 0 : Math.max(0, ...[...byName.values()].filter((n) => n >= 3));
        return <LetterheadRow item={l ? { fileName: l.file_name, updatedAt: l.updated_at } : null} isAdmin={isAdmin} legacy={legacy} />;
      })()}
      {tab === "templates" && (
      <section className="space-y-3 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">نماذج الخبير (قوالب Word)</h2>
        <p className="text-sm leading-7 text-muted">
          تستعمل المنصة نماذجها القياسية تلقائياً، بترويسة مكتبك وبياناته. إن أردت صياغة أو ترويسة خاصة بمكتبك لنموذج معيّن، ارفع قالبك فيحل محل القياسي عندك. ويمكن رفع قالب لجهة تكليف معيّنة (مثل جمعية المهندسين) فيُستعمل لدعاويها فقط. القالب المنزَّل فيه خانات بين قوسين مثل {"{{DATE}}"} و{"{{TO_LINE}}"}: تملؤها المنصة تلقائياً ببيانات المكتب والدعوى، فأبقِها في قالبك. ولترى المستند ببياناتك الحقيقية، افتحه من داخل الدعوى.
        </p>
        <div className="divide-y divide-line rounded-lg border border-line">
          {FORM_KINDS.map(([k, label]) => (
            <TemplateRow
              key={k}
              kind={k}
              label={label}
              items={(wordTpls ?? []).filter((x) => x.kind === k).map((x) => ({ src: x.assign_src, fileName: x.file_name, updatedAt: x.updated_at }))}
              srcs={SRCS.map(([v, l]) => [v, l])}
              isAdmin={isAdmin}
            />
          ))}
        </div>
      </section>
      )}
      {tab === "arb_templates" && (
      <section className="space-y-3 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">نماذج المحكّم (قوالب Word)</h2>
        <p className="text-sm leading-7 text-muted">
          نماذج ملفات التحكيم: الإخطارات والمحاضر والأوامر الإجرائية والحكم. تستعمل المنصة نماذجها القياسية تلقائياً، بترويسة مكتبك واسم المحكّم ورقم قيده. إن أردت صياغة مكتبك لنموذج معيّن، نزّل القياسي وعدّله ثم ارفعه، فيحل محل القياسي في كل ملفات التحكيم. القالب المنزَّل فيه خانات بين قوسين مثل {"{{DATE}}"} و{"{{TO_LINE}}"}: تملؤها المنصة تلقائياً ببيانات المكتب وملف التحكيم، فأبقِها في قالبك. ولترى المستند ببياناتك الحقيقية، افتحه من داخل ملف التحكيم.
        </p>
        {!ctx.activities.includes("arbitration") && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">التحكيم غير مفعّل في مكتبك. فعّله من «بيانات المكتب» ← «نشاط المكتب».</p>}
        <div className="divide-y divide-line rounded-lg border border-line">
          {ARB_FORM_KINDS.map(([k, label]) => (
            <TemplateRow
              key={k}
              kind={k}
              label={label}
              items={(wordTpls ?? []).filter((x) => x.kind === k && !x.assign_src).map((x) => ({ src: null, fileName: x.file_name, updatedAt: x.updated_at }))}
              srcs={[]}
              isAdmin={isAdmin}
            />
          ))}
        </div>
      </section>
      )}
    </div>
  );
}
