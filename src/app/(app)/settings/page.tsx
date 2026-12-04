import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { getSettings } from "@/lib/settings";
import { QTPL_DEFAULT } from "@/lib/refs";
import { FORM_KINDS } from "@/lib/forms";
import { ARB_FORM_KINDS } from "@/lib/arb-forms";
import { SRCS } from "@/lib/format";
import TemplateRow from "./template-row";
import RefPatternField from "./ref-pattern";
import SaveForm from "@/components/save-form";
import { countryName, flagUrl, validCountry } from "@/lib/countries";
import { SpecialtyIcon, specialtyOf } from "@/lib/specialties";
import Link from "next/link";
import TeamTab from "./team-tab";
import MailTab from "./mail-tab";
import ArbSettings from "./arb-settings";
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
  if (form.has("arb_reg")) {
    const { error: e1 } = await supabase
      .from("offices")
      .update({ arb_reg: String(form.get("arb_reg") || "").trim() || null, arb_centers: String(form.get("arb_centers") || "").trim() || null })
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
  const { error } = await supabase.from("offices").update({ arb_profession: t("arb_profession") || null }).eq("id", ctx.officeId);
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
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-bold">الإعدادات</h1>
      {/* three groups, each in its own box: the office (shared), the expertise, the arbitration */}
      <nav className={`grid gap-3 ${groupsFor(ctx.activities).length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {groupsFor(ctx.activities).map((g) => {
          const here = g.tabs.includes(tab);
          return (
            <div key={g.key} className={`rounded-xl border p-3 ${here ? "border-brand bg-brand-soft" : "border-line bg-white"}`}>
              <div className="mb-2 flex items-baseline gap-2">
                <span className={`text-sm font-bold ${here ? "text-brand" : ""}`}>{g.label}</span>
                <span className="text-xs text-muted">{g.sub}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {g.tabs.map((k) => (
                  <Link
                    key={k}
                    href={settingsHref(k)}
                    className={`rounded-lg px-3 py-1.5 text-sm transition ${tab === k ? "bg-brand font-semibold text-white" : "border border-line bg-white text-foreground hover:border-brand"}`}
                  >
                    {tabLabel(k)}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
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
                <p className="mt-2 text-xs text-muted">من يمارس الاثنين يتنقل بينهما من مفتاح «الخبرة | التحكيم» أعلى الصفحة. بعد تفعيل نشاط جديد احفظ، فتظهر خاناته هنا وإعداداته في صندوقه.</p>
              </fieldset>
              {!isAdmin && <p className="text-sm text-muted">يعدّل هذه البيانات صاحب المكتب.</p>}
            </>
          );
        })()}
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
      <SaveForm action={saveArbSettings} canSave={isAdmin} className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold">إعدادات التحكيم</h2>
          <p className="text-sm text-muted">بيانات المحكّم التي تُطبع في النماذج، وما يبدأ به كل ملف تحكيم جديد.</p>
        </div>
        {!ctx.activities.includes("arbitration") && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">التحكيم غير مفعّل في مكتبك. فعّله من «بيانات المكتب» ← «نشاط المكتب».</p>}
        <ArbSettings
          v={{
            profession: (office as { arb_profession?: string } | null)?.arb_profession ?? "",
            reg: (office as { arb_reg?: string } | null)?.arb_reg ?? "",
          }}
          d={st.arbDefaults}
          name={office?.expert_name ?? ctx.displayName}
          disabled={!isAdmin}
        />
        {!isAdmin && <p className="text-sm text-muted">يعدّل هذه الإعدادات صاحب المكتب.</p>}
      </SaveForm>
      )}
      {tab === "templates" && (
      <section className="space-y-3 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">نماذج الخبير (قوالب Word)</h2>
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
      {tab === "arb_templates" && (
      <section className="space-y-3 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">نماذج المحكّم (قوالب Word)</h2>
        <p className="text-sm leading-7 text-muted">
          نماذج ملفات التحكيم: الإخطارات والمحاضر والأوامر الإجرائية والحكم. تستعمل المنصة نماذجها القياسية تلقائياً، بترويسة مكتبك واسم المحكّم ورقم قيده. إن أردت صياغة مكتبك لنموذج معيّن، نزّل القياسي وعدّله ثم ارفعه، فيحل محل القياسي في كل ملفات التحكيم.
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
