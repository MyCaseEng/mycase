import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { PROVIDERS, PROVIDER_NAME, providerReady, type Provider } from "@/lib/mail";
import Confirm2Form from "./mail-disconnect";

const RESULT: Record<string, [boolean, string]> = {
  ok: [true, "تم ربط بريدك ✓ صار زر «إرسال الآن» يظهر في نوافذ الإيميل."],
  cancel: [false, "أُلغي الربط قبل اكتماله."],
  expired: [false, "انتهت مهلة الربط، أعد المحاولة."],
  fail: [false, "تعذّر الربط. أعد المحاولة، وإن تكرر راسلنا عبر «الدعم»."],
  nodb: [false, "الربط يحتاج تحديث قاعدة البيانات 0029 أولاً."],
  scope: [false, "لم تُعطَ صلاحية الإرسال: في صفحة Google علّم خانة «إرسال رسائل إلكترونية نيابةً عنك» (Send email on your behalf) ثم «متابعة». أعد الربط."],
  off: [false, "هذا النوع من البريد لم يُفعَّل بعد على المنصة."],
};

const LOGO: Record<Provider, string> = { google: "#EA4335", microsoft: "#0078D4" };

// Each account connects its own mailbox: emails then go out from it and stay in its «Sent» folder.
export default async function MailTab({ result }: { result?: string }) {
  const ctx = await getCtx();
  const supabase = await createClient();
  const { data: acc, error } = await supabase.from("mail_accounts").select("provider, email, updated_at").eq("user_id", ctx.userId).maybeSingle();
  const r = result ? RESULT[result] : null;
  const ready = PROVIDERS.filter(providerReady);
  return (
    <section className="space-y-4 rounded-xl border border-line bg-white p-5">
      <div>
        <h2 className="text-lg font-semibold">إرسال الإيميلات من بريدك مباشرة</h2>
        <p className="mt-1 text-sm leading-7 text-muted">
          اربط بريدك (Gmail أو Outlook) مرة واحدة، فتُرسل إيميلات الأسئلة ومواعيد الاجتماعات والمعاينات من بريدك أنت، مع المرفقات، وتُحفظ في «المرسل» عندك كأنك أرسلتها بنفسك. تسجّل الدخول في صفحة Google أو Microsoft نفسها، ولا تطّلع المنصة على كلمة المرور. ولا يُرسل شيء إلا بعد ضغطك «إرسال الآن» وتأكيده.
        </p>
      </div>
      {r && <p className={`rounded-lg px-3 py-2 text-sm ${r[0] ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{r[1]}</p>}
      {error && /relation|does not exist|schema cache/i.test(error.message) ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">هذه الميزة تحتاج تحديث قاعدة البيانات 0029.</p>
      ) : acc ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-green-200 bg-green-50/50 p-4">
          <span className="grid h-9 w-9 place-items-center rounded-full text-sm font-bold text-white" style={{ background: LOGO[acc.provider as Provider] }}>
            {acc.provider === "google" ? "G" : "O"}
          </span>
          <div className="flex-1">
            <div className="font-semibold">{PROVIDER_NAME[acc.provider as Provider]} مربوط</div>
            <div dir="ltr" className="text-right text-sm text-muted">{acc.email}</div>
          </div>
          <Confirm2Form />
        </div>
      ) : ready.length ? (
        <div className="flex flex-wrap gap-3">
          {ready.map((p) => (
            // a plain link: the provider's page must open as a full page, not inside the app
            <a key={p} href={`/api/mail/connect/${p}`} className="flex items-center gap-2 rounded-lg border border-line px-4 py-2.5 font-semibold hover:border-brand">
              <span className="grid h-7 w-7 place-items-center rounded-full text-xs font-bold text-white" style={{ background: LOGO[p] }}>
                {p === "google" ? "G" : "O"}
              </span>
              ربط {PROVIDER_NAME[p]}
            </a>
          ))}
        </div>
      ) : (
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">الربط المباشر لم يُفعَّل بعد على المنصة. إلى حينه استعمل «تنزيل مسودة Outlook» في نوافذ الإيميل.</p>
      )}
      <p className="text-xs leading-6 text-muted">كل حساب في الفريق يربط بريده هو. ولإلغاء الربط في أي وقت اضغط «إلغاء الربط» هنا، أو احذف صلاحية «CaseOrder» من إعدادات حسابك في Google أو Microsoft.</p>
    </section>
  );
}
