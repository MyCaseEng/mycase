import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { getSettings } from "@/lib/settings";
import { QTPL_DEFAULT } from "@/lib/refs";
import { FORM_KINDS } from "@/lib/forms";
import { SRCS } from "@/lib/format";
import TemplateRow from "./template-row";
import RefPatternField from "./ref-pattern";
import SaveForm from "@/components/save-form";
import { countryName, flagUrl, validCountry } from "@/lib/countries";
import { SpecialtyIcon, specialtyOf } from "@/lib/specialties";
import Link from "next/link";
import TeamTab from "./team-tab";
import MailTab from "./mail-tab";
import { SETTINGS_TABS as TABS, groupsFor, tabLabel, settingsHref, type SettingsTab as Tab } from "@/lib/settings-tabs";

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
  // what the office practises, and the arbitrator's details (update 0032). An activity that still has files cannot be removed.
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
  revalidatePath("/", "layout"); // the office name is in the letterhead of every page
  return { ok: true, text: "تم الحفظ" };
}

// the arbitration settings: the arbitrator's details (letterhead of the arbitration forms) and what a new file starts with
async function saveArbSettings(_: unknown, form: FormData): Promise<{ ok: boolean; text: string }> {
  "use server";
  const ctx = await getCtx();
  if (ctx.role !== "admin") return { ok: false, text: "للخبير فقط." };
  const supabase = await createClient();
  const t = (k: string) => String(form.get(k) || "").trim();
  const { error } = await supabase.from("offices").update({ arb_profession: t("arb_profession") || null, arb_reg: t("arb_reg") || null, arb_centers: t("arb_centers") || null }).eq("id", ctx.officeId);
  if (error) return { ok: false, text: /arb_/.test(error.message) ? "يلزم تشغيل تحديث قاعدة البيانات 0032 أولاً." : "تعذّر الحفظ: " + error.message };
  const { data: cur } = await supabase.from("office_settings").select("data").eq("office_id", ctx.officeId).maybeSingle();
  const arbDefaults = { seat: t("seat"), language: t("language"), law: t("law"), currency: t("currency"), rules: t("rules"), replyDays: Math.max(1, Number(t("replyDays") || 14)) };
  const [{ error: e2 }] = await Promise.all([
    supabase.from("office_settings").upsert({ office_id: ctx.officeId, data: { ...((cur?.data as object) ?? {}), arbDefaults }, updated_at: new Date().toISOString() }),
    supabase.from("activity").insert({ office_id: ctx.officeId, action: "تعديل إعدادات التحكيم", detail: { side: "arbitration" } }),
  ]);
  if (e2) return { ok: false, text: "تعذّر الحفظ: " + e2.message };
  revalidatePath("/", "layout");
  return { ok: true, text: "تم الحفظ" };
}

async function saveWork(_: unknown, form: FormData): Promise<{ ok: boolean; text: string }> {
  "use server";
  const ctx = await getCtx();
  const supabase = await createClient();
  const { data: cur } = await supabase.from("office_settings").select("data").eq("office_id", ctx.officeId).maybeSingle();
  const names = form.getAll("tpl_name").map((v) => String(v).trim());
  const bodies = form.getAll("tpl_body").map((v) => String(v));
  const qTemplates: Record<string, string[]> = {};
  names.forEach((n, i) => {
    const qs = (bodies[i] ?? "").split("\n").map((q) => q.trim()).filter(Boolean);
    if (n && qs.length) qTemplates[n] = qs;
  });
  // the question templates are expertise settings: an arbitration-only office saves the pattern alone
  const data = form.has("tpl_name")
    ? { ...((cur?.data as object) ?? {}), defaultReplyDays: Math.max(1, Number(form.get("defaultReplyDays") || 5)), qTemplates }
    : { ...((cur?.data as object) ?? {}) };
  const pattern = String(form.get("refPattern") || "").trim();
  if (!pattern.includes("{تسلسل}")) return { ok: false, text: "صيغة الرقم المرجعي يجب أن تحتوي على التسلسل {تسلسل}." };
  const [{ error }, { error: e2 }] = await Promise.all([
    supabase.from("office_settings").upsert({ office_id: ctx.officeId, data, updated_at: new Date().toISOString() }),
    supabase.from("offices").update({ ref_pattern: pattern }).eq("id", ctx.officeId),
    supabase.from("activity").insert({ office_id: ctx.officeId, action: "تعديل إعدادات المكتب", detail: { side: ctx.mode } }),
  ]);
  if (error || e2) return { ok: false, text: "تعذّر الحفظ: " + (error ?? e2)!.message };
  revalidatePath("/settings"); // only this page shows these values; other pages read them fresh when opened
  return { ok: true, text: "تم الحفظ" };
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const sp = await searchParams;
  const q = sp.tab;
  const tab: Tab = TABS.some(([k]) => k === q) ? (q as Tab) : "office";
  const ctx = await getCtx();
  const supabase = await createClient();
  const { data: office } = await supabase.from("offices").select("*").eq("id", ctx.officeId).single();
  const { data: wordTpls } = await supabase.from("templates").select("kind, assign_src, file_name, updated_at").eq("office_id", ctx.officeId);
  const isAdmin = ctx.role === "admin";
  const st = await getSettings(ctx.officeId);
  const tpls = Object.entries(Object.keys(st.qTemplates).length ? st.qTemplates : QTPL_DEFAULT);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">الإعدادات</h1>
      <nav className="flex flex-wrap items-end gap-x-6 gap-y-2 border-b border-line">
        {groupsFor(ctx.activities).map((g) => (
          <div key={g.key}>
            <div className="px-3 text-[11px] font-semibold text-muted">{g.label}</div>
            <div className="flex flex-wrap gap-1">
              {g.tabs.map((k) => (
                <Link
                  key={k}
                  href={settingsHref(k)}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? "border-brand font-semibold text-brand" : "border-transparent text-muted hover:text-ink"}`}
                >
                  {tabLabel(k)}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>
      {tab === "team" && <TeamTab />}
      {tab === "mail" && <MailTab result={typeof sp.mail === "string" ? sp.mail : undefined} />}
      {tab === "office" && (
      <SaveForm action={saveOffice} canSave={isAdmin} className="space-y-4 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">بيانات المكتب</h2>
        <label className="block">
          <span className="text-sm text-muted">اسم المكتب</span>
          <input name="name" defaultValue={office?.name ?? ""} disabled={!isAdmin} required className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
        </label>
        <label className="block">
          <span className="text-sm text-muted">اسم الخبير (للتوقيع في الخطابات والتقارير)</span>
          <input name="expert" defaultValue={office?.expert_name ?? ""} disabled={!isAdmin} placeholder="إن تُرك فارغاً يوقَّع باسم مدير المكتب" className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-sm text-muted">رقم قيد الخبير</span>
            <input name="expert_reg" defaultValue={office?.expert_reg ?? ""} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
          </label>
          <label className="block">
            <span className="text-sm text-muted">هاتف المكتب</span>
            <input name="phone" dir="ltr" defaultValue={office?.phone ?? ""} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-right disabled:bg-background" />
          </label>
          <label className="block">
            <span className="text-sm text-muted">بريد المكتب</span>
            <input name="email" type="email" dir="ltr" defaultValue={office?.email ?? ""} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-right disabled:bg-background" />
          </label>
        </div>
        <p className="-mt-2 text-xs text-muted">تُطبع هذه البيانات في ترويسة النماذج (الخطابات والمحاضر والتقرير).</p>
        {/* The country is chosen once when the office is created; it is shown here, not edited. */}
        <div>
          <span className="text-sm text-muted">الدولة (تُحدَّد مرة واحدة عند إنشاء المكتب)</span>
          <div className="mt-1 flex items-center gap-2 rounded-lg border border-line bg-background px-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={flagUrl(validCountry(office?.country))} alt="" width={18} height={18} className="size-[18px] rounded-full" />
            {countryName(office?.country)}
          </div>
        </div>
        <div>
          <span className="text-sm text-muted">نوع وتخصص الخبرة (يُحدَّد مرة واحدة عند إنشاء المكتب)</span>
          <div className="mt-1 flex items-center gap-2 rounded-lg border border-line bg-background px-3 py-2">
            <span className="text-brand"><SpecialtyIcon code={office?.specialty} size={18} /></span>
            {specialtyOf(office?.specialty).name}
          </div>
        </div>
        <fieldset className="rounded-lg border border-line p-3">
          <legend className="px-1 text-sm text-muted">نشاط المكتب</legend>
          <input type="hidden" name="act_box" value="1" />
          <div className="flex flex-wrap gap-5">
            {(["expertise", "arbitration"] as const).map((a) => (
              <label key={a} className="flex items-center gap-2">
                <input type="checkbox" name={"act_" + a} defaultChecked={ctx.activities.includes(a)} disabled={!isAdmin} className="size-4 accent-[var(--brand)]" />
                {a === "expertise" ? "الخبرة القضائية" : "التحكيم"}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">من يمارس الاثنين يتنقل بينهما من مفتاح «الخبرة | التحكيم» أعلى الصفحة.</p>
          <p className="mt-2 text-xs text-muted">بيانات المحكّم وإعدادات ملفات التحكيم في «إعدادات التحكيم».</p>
        </fieldset>
        <label className="block">
          <span className="text-sm text-muted">عنوان المكتب (يُطبع في الترويسة، وفي المحاضر إذا كان الموعد في مقر المكتب)</span>
          <input name="address" defaultValue={office?.address ?? ""} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
        </label>
        {!isAdmin && <p className="text-sm text-muted">يعدّل هذه البيانات مدير المكتب.</p>}
      </SaveForm>
      )}
      {tab === "refs" && (
      <SaveForm action={saveWork} canSave={isAdmin} className="space-y-4 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">الأرقام المرجعية والأسئلة</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <RefPatternField initial={office?.ref_pattern ?? ""} reg={office?.expert_reg ?? ""} disabled={!isAdmin} />
          </div>
{ctx.activities.includes("expertise") && (
          <label className="block">
            <span className="text-sm text-muted">مهلة الرد الافتراضية على الأسئلة (أيام)</span>
            <input name="defaultReplyDays" type="number" min={1} defaultValue={st.defaultReplyDays} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
          </label>
          )}
        </div>
        {ctx.activities.includes("expertise") && (
        <div className="space-y-3">
          <span className="text-sm text-muted">قوالب الأسئلة (سؤال في كل سطر). لإضافة قالب جديد اكتب اسمه وأسئلته في الخانات الفارغة.</span>
          {[...tpls, ["", []] as [string, string[]]].map(([name, qs], i) => (
            <div key={i} className="space-y-1 rounded-lg border border-line p-3">
              <input name="tpl_name" defaultValue={name} placeholder="اسم القالب (مثل: مقاولات، إيجارات)" disabled={!isAdmin} className="w-full rounded-lg border border-line px-3 py-1.5 font-semibold disabled:bg-background" />
              <textarea name="tpl_body" rows={name ? 6 : 3} defaultValue={qs.join("\n")} disabled={!isAdmin} className="w-full rounded-lg border border-line px-3 py-2 text-sm leading-7 disabled:bg-background" />
            </div>
          ))}
        </div>
        )}
      </SaveForm>
      )}
      {tab === "arb" && (
      <SaveForm action={saveArbSettings} canSave={isAdmin} className="space-y-4 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">إعدادات التحكيم</h2>
        {!ctx.activities.includes("arbitration") && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">التحكيم غير مفعّل في مكتبك. فعّله من «بيانات المكتب» ← «نشاط المكتب».</p>}
        <h3 className="text-sm font-semibold">بيانات المحكّم</h3>
        <p className="-mt-3 text-xs text-muted">تُطبع في ترويسة نماذج التحكيم، مع اسم المكتب واسم صاحبه.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-sm text-muted">الصفة المهنية</span>
            <input name="arb_profession" defaultValue={(office as { arb_profession?: string } | null)?.arb_profession ?? ""} disabled={!isAdmin} placeholder="مثل: مهندس، محامٍ" className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
          </label>
          <label className="block">
            <span className="text-sm text-muted">رقم القيد في جدول المحكّمين بوزارة العدل</span>
            <input name="arb_reg" defaultValue={(office as { arb_reg?: string } | null)?.arb_reg ?? ""} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
          </label>
          <label className="block">
            <span className="text-sm text-muted">مراكز التحكيم المدرج فيها</span>
            <input name="arb_centers" defaultValue={(office as { arb_centers?: string } | null)?.arb_centers ?? ""} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
          </label>
        </div>
        <h3 className="pt-2 text-sm font-semibold">ما يبدأ به كل ملف تحكيم جديد</h3>
        <p className="-mt-3 text-xs text-muted">قيم مقترحة تُعدَّل في كل ملف حسب اتفاق التحكيم.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {([["seat", "مقر التحكيم"], ["language", "لغة التحكيم"], ["law", "القانون الواجب التطبيق"], ["currency", "العملة"], ["rules", "القواعد الإجرائية"]] as const).map(([k, l]) => (
            <label key={k} className="block">
              <span className="text-sm text-muted">{l}</span>
              <input name={k} defaultValue={st.arbDefaults[k]} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
            </label>
          ))}
          <label className="block">
            <span className="text-sm text-muted">مهلة الرد على المذكرات (أيام)</span>
            <input name="replyDays" type="number" min={1} defaultValue={st.arbDefaults.replyDays} disabled={!isAdmin} className="mt-1 w-full rounded-lg border border-line px-3 py-2 disabled:bg-background" />
          </label>
        </div>
        <p className="text-xs text-muted">صيغة الرقم المرجعي واحدة للمكتب كله، وتُعدَّل من «الأرقام المرجعية والأسئلة».</p>
        {!isAdmin && <p className="text-sm text-muted">يعدّل هذه الإعدادات الخبير.</p>}
      </SaveForm>
      )}
      {tab === "templates" && (
      <section className="space-y-3 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">النماذج وقوالب Word</h2>
        <p className="text-sm leading-7 text-muted">
          تستعمل المنصة نماذجها القياسية تلقائياً، بترويسة مكتبك وبياناته. إن أردت صياغة أو ترويسة خاصة بمكتبك لنموذج معيّن، ارفع قالبك فيحل محل القياسي عندك. ويمكن رفع قالب لجهة تكليف معيّنة (مثل جمعية المهندسين) فيُستعمل لدعاويها فقط.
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
    </div>
  );
}
