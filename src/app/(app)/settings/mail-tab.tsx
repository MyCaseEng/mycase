import { createAdminClient } from "@/lib/supabase/admin";
import { getCtx } from "@/lib/office";
import { getSettings } from "@/lib/settings";
import { PROVIDERS, PROVIDER_NAME, providerReady, type Provider } from "@/lib/mail";
import SaveForm from "@/components/save-form";
import MailDisconnect from "./mail-disconnect";
import { saveMailCc } from "../mail-actions";

const RESULT: Record<string, [boolean, string]> = {
  ok: [true, "تم ربط بريد الإرسال ✓ صار زر «إرسال الآن» يظهر في نوافذ الإيميل لكل الفريق."],
  cancel: [false, "أُلغي الربط قبل اكتماله."],
  expired: [false, "انتهت مهلة الربط، أعد المحاولة."],
  fail: [false, "تعذّر الربط. أعد المحاولة، وإن تكرر راسلنا عبر «الدعم»."],
  scope: [false, "لم تُعطَ صلاحية الإرسال: في صفحة Google علّم خانة «إرسال رسائل إلكترونية نيابةً عنك» (Send email on your behalf) ثم «متابعة». أعد الربط."],
  nodb: [false, "الربط يحتاج تحديث قاعدة البيانات 0030 أولاً."],
  admin: [false, "مدير المكتب وحده يربط بريد الإرسال."],
  off: [false, "هذا النوع من البريد لم يُفعَّل بعد على المنصة."],
};
const LOGO: Record<Provider, string> = { google: "#EA4335", microsoft: "#0078D4" };
const Badge = ({ p, size = 9 }: { p: Provider; size?: number }) => (
  <span className="grid place-items-center rounded-full text-sm font-bold text-white" style={{ background: LOGO[p], width: size * 4, height: size * 4 }}>
    {p === "google" ? "G" : "O"}
  </span>
);

// The office's sending mailbox and the addresses copied on every email; both set by the expert.
export default async function MailTab({ result }: { result?: string }) {
  const ctx = await getCtx();
  const isAdmin = ctx.realRole === "admin";
  const admin = createAdminClient();
  const [{ data: box, error }, st] = await Promise.all([
    admin ? admin.from("office_mailbox").select("provider, email").eq("office_id", ctx.officeId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    getSettings(ctx.officeId),
  ]);
  const r = result ? RESULT[result] : null;
  const ready = PROVIDERS.filter(providerReady);
  const noDb = !!error && /relation|does not exist|schema cache/i.test(error.message);
  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-xl border border-line bg-white p-5">
        <div>
          <h2 className="text-lg font-semibold">بريد الإرسال الرئيسي للمكتب</h2>
          <p className="mt-1 text-sm leading-7 text-muted">
            يربطه مدير المكتب مرة واحدة (Gmail أو Outlook)، فتُرسل منه إيميلات الأسئلة ومواعيد الاجتماعات والمعاينات، مع المرفقات، أيّاً كان من ضغط «إرسال» من الفريق، وتُحفظ في «المرسل» في هذا البريد. يسجّل المدير الدخول في صفحة Google أو Microsoft نفسها، ولا تطّلع المنصة ولا الفريق على كلمة المرور. ولا يُرسل شيء إلا بعد ضغط «إرسال الآن» وتأكيده، ويُسجَّل في سجل النشاط من أرسل.
          </p>
        </div>
        {r && <p className={`rounded-lg px-3 py-2 text-sm ${r[0] ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{r[1]}</p>}
        {noDb ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">هذه الميزة تحتاج تحديث قاعدة البيانات 0030.</p>
        ) : box ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-green-200 bg-green-50/50 p-4">
            <Badge p={box.provider as Provider} />
            <div className="flex-1">
              <div className="font-semibold">الإرسال من {PROVIDER_NAME[box.provider as Provider]}</div>
              <div dir="ltr" className="text-right text-sm text-muted">{box.email}</div>
            </div>
            {isAdmin && <MailDisconnect />}
          </div>
        ) : !isAdmin ? (
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">لم يربط مدير المكتب بريد الإرسال بعد. إلى حينه استعمل «تنزيل مسودة Outlook» في نوافذ الإيميل.</p>
        ) : ready.length ? (
          <div className="flex flex-wrap gap-3">
            {ready.map((p) => (
              // a plain link: the provider's page must open as a full page, not inside the app
              <a key={p} href={`/api/mail/connect/${p}`} className="flex items-center gap-2 rounded-lg border border-line px-4 py-2.5 font-semibold hover:border-brand">
                <Badge p={p} size={7} />
                ربط {PROVIDER_NAME[p]}
              </a>
            ))}
          </div>
        ) : (
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">الربط المباشر لم يُفعَّل بعد على المنصة. إلى حينه استعمل «تنزيل مسودة Outlook» في نوافذ الإيميل.</p>
        )}
        {isAdmin && !box && !noDb && ready.includes("google") && (
          <p className="text-xs leading-6 text-muted">عند ربط Gmail: إن ظهرت رسالة «Google hasn&apos;t verified this app» اضغط Advanced ثم Go to case-order.com، وفي صفحة الصلاحيات <b>علّم خانة «Send email on your behalf»</b> قبل Continue.</p>
        )}
      </section>

      <SaveForm action={saveMailCc} canSave={isAdmin} className="space-y-3 rounded-xl border border-line bg-white p-5">
        <div>
          <h2 className="text-lg font-semibold">نسخة تلقائية (CC)</h2>
          <p className="mt-1 text-sm leading-7 text-muted">إيميلات المكتب الأخرى التي تُضاف تلقائياً في «نسخة» كل إيميل يُرسل من المنصة، مثل بريد الخبير الشخصي أو بريد السكرتارية. تظهر في خانة النسخة في كل نافذة إيميل، ويمكن حذف أحدها لإيميل بعينه.</p>
        </div>
        <textarea
          name="cc"
          dir="ltr"
          rows={3}
          defaultValue={st.mailCc.join("\n")}
          disabled={!isAdmin}
          placeholder={"expert@example.com\nsecretary@example.com"}
          className="w-full rounded-lg border border-line px-3 py-2 text-left text-sm leading-7 outline-none focus:border-brand disabled:bg-surface-2"
        />
        <p className="text-xs text-muted">بريد في كل سطر.{!isAdmin && " مدير المكتب وحده يعدّل هذه القائمة."}</p>
      </SaveForm>
    </div>
  );
}
