"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { createClient as createSupabaseJs } from "@supabase/supabase-js";
import { LogoFull } from "@/components/logo";
import { TERMS_VERSION } from "@/lib/terms";
import { isStaffId, toAuthEmail } from "@/lib/staff";
import { OfficeFields, TermsBox } from "@/app/welcome/form";

type Mode = "signin" | "signup" | "forgot";

const AUTH_ERRORS: Record<string, string> = {
  "Invalid login credentials": "البريد أو كلمة المرور غير صحيحة.",
  "Email not confirmed": "لم يُؤكَّد البريد بعد. افتح رسالة التأكيد في بريدك.",
  "User already registered": "هذا البريد مسجّل من قبل. استخدم تسجيل الدخول.",
};
const arError = (m: string) =>
  AUTH_ERRORS[m] ||
  (m.toLowerCase().includes("rate limit") ? "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة." : m);

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [rawEmail, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // from the account menu: "add another account" (the current one stays saved on this device)
  const [adding, setAdding] = useState(false);
  // arriving from an email link that did not work (expired, already used, or opened elsewhere)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (new URLSearchParams(window.location.search).has("add")) setAdding(true);
    if (new URLSearchParams(window.location.search).get("error") === "link") {
      setMsg({ ok: false, text: "الرابط منتهي أو استُخدم من قبل. اطلب رابطًا جديدًا من «نسيت كلمة المرور؟»." });
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    // phones (Arabic keyboards, autofill) can slip in invisible direction marks or spaces
    const email = rawEmail.normalize("NFKC").replace(/[\s\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "");
    const isMail = /^[^@]+@[^@]+\.[^@]+$/.test(email);
    const supabase = createClient();
    const origin = window.location.origin;
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: toAuthEmail(email), password });
        if (error) throw error;
        router.replace("/");
        router.refresh();
        return;
      }
      if (mode === "signup") {
        if (!isMail) throw new Error("اكتب بريدًا إلكترونيًا صحيحًا. معرّفات الفريق يُنشئها مدير المكتب.");
        if (password.length < 8) throw new Error("كلمة المرور 8 أحرف على الأقل.");
        if (password !== confirm) throw new Error("كلمتا المرور غير متطابقتين.");
        if (!agree) throw new Error("يلزم الموافقة على شروط الاستخدام لإنشاء الحساب.");
        // the office details travel with the account; the first visit creates the office from them
        const f = new FormData(e.currentTarget as HTMLFormElement);
        const office = Object.fromEntries(["name", "country", "specialty", "reg", "display"].map((k) => [k, String(f.get(k) ?? "").trim()]));
        if (!office.name || !office.display) throw new Error("اكتب اسم المكتب واسم الخبير.");
        const { data, error } = await supabase.auth.signUp({
          email: email.toLowerCase(),
          password,
          options: { emailRedirectTo: `${origin}/auth/callback`, data: { terms_version: TERMS_VERSION, office } },
        });
        if (error) throw error;
        if (data.session) {
          router.replace("/welcome");
          router.refresh();
          return;
        }
        setMsg({ ok: true, text: "أُرسلت رسالة تأكيد إلى بريدك. افتحها واضغط الرابط، ثم سجّل الدخول، ويُجهَّز مكتبك تلقائيًا." });
      }
      if (mode === "forgot") {
        if (isStaffId(email)) {
          setMsg({ ok: true, text: "حسابات الفريق يعيد تعيين كلمة مرورها مدير المكتب من صفحة «الفريق». تواصل معه." });
          return;
        }
        if (!isMail) throw new Error("اكتب بريدك الإلكتروني كاملًا، مثل name@gmail.com");
        // "implicit" links carry the session in the link itself, so they open in any browser
        // (the Gmail app, another phone); the default one-time code works only in this browser.
        const linkClient = createSupabaseJs(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
          auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        const { error } = await linkClient.auth.resetPasswordForEmail(email.toLowerCase(), {
          redirectTo: `${origin}/reset-password`,
        });
        if (error) throw error;
        setMsg({ ok: true, text: "إن كان البريد مسجّلاً فستصلك رسالة لتعيين كلمة مرور جديدة." });
      }
    } catch (err) {
      setMsg({ ok: false, text: arError((err as Error).message) });
    } finally {
      setBusy(false);
    }
  }

  const title = { signin: "تسجيل الدخول", signup: "إنشاء حساب", forgot: "استعادة كلمة المرور" }[mode];

  const sub = {
    signin: "أهلًا بعودتك. ادخل إلى مكتبك.",
    signup: "أنشئ حسابك ومكتبك في خطوة واحدة.",
    forgot: "اكتب بريدك، وسنرسل لك رابطًا لتعيين كلمة مرور جديدة.",
  }[mode];

  return (
    <main className="grid min-h-dvh flex-1 bg-[#141414] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:bg-white">
      {/* the form (right side in Arabic). On phones the whole page is black, with white fields. */}
      <section className="flex items-center justify-center px-6 py-10 text-white sm:px-10 lg:text-[#141414] max-lg:[&_.text-muted]:text-white/70 max-lg:[&_input]:bg-white max-lg:[&_input]:text-[#141414] max-lg:[&_select]:bg-white max-lg:[&_select]:text-[#141414] max-lg:[&_.bg-background]:text-[#141414]">
        <div className={`w-full ${mode === "signup" ? "max-w-md" : "max-w-sm"}`}>
          <div className="mb-10 flex justify-center text-white lg:hidden">
            <LogoFull width={230} />
          </div>
          <h1 className="text-2xl font-bold">{adding && mode === "signin" ? "إضافة حساب آخر" : title}</h1>
          <p className="mt-1.5 text-sm text-white/65 lg:text-neutral-600">
            {adding && mode === "signin" ? "ادخل بالحساب الآخر، ويبقى حسابك الحالي محفوظًا في قائمة الحسابات." : sub}
          </p>
          {adding && (
            <Link href="/" className="mt-2 inline-block text-sm font-semibold underline-offset-4 hover:underline">
              ← رجوع إلى حسابي
            </Link>
          )}

          <form onSubmit={submit} noValidate className="mt-7 space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-white/80 lg:text-neutral-700">{mode === "signin" ? "البريد الإلكتروني أو معرّف الدخول" : "البريد الإلكتروني"}</span>
              <input
                type="text"
                inputMode="email"
                required
                dir="ltr"
                autoCapitalize="none"
                autoComplete={mode === "signin" ? "username" : "email"}
                placeholder={mode === "signin" ? "name@gmail.com  أو  ahmed@qat123" : undefined}
                value={rawEmail}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full h-11 rounded-xl border border-neutral-300 bg-white px-3.5 outline-none transition focus:border-[#141414] focus:ring-2 focus:ring-white/30 lg:focus:ring-black/10"
              />
            </label>
            {mode !== "forgot" && (
              <label className="block">
                <span className="text-sm font-medium text-white/80 lg:text-neutral-700">كلمة المرور</span>
                <input
                  type="password"
                  required
                  dir="ltr"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full h-11 rounded-xl border border-neutral-300 bg-white px-3.5 outline-none transition focus:border-[#141414] focus:ring-2 focus:ring-white/30 lg:focus:ring-black/10"
                />
              </label>
            )}
            {mode === "signup" && (
              <>
                <label className="block">
                  <span className="text-sm font-medium text-white/80 lg:text-neutral-700">تأكيد كلمة المرور</span>
                  <input
                    type="password"
                    required
                    dir="ltr"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className={`mt-1 w-full h-11 rounded-xl border px-3.5 outline-none transition focus:border-[#141414] focus:ring-2 focus:ring-white/30 lg:focus:ring-black/10 ${confirm && confirm !== password ? "border-red-400" : "border-neutral-300"}`}
                  />
                  {confirm && confirm !== password && <span className="text-xs text-red-700">كلمتا المرور غير متطابقتين.</span>}
                </label>
                <div className="space-y-3 border-t border-line pt-3">
                  <b className="text-sm">بيانات المكتب</b>
                  <OfficeFields />
                </div>
                <TermsBox checked={agree} onChange={setAgree} />
              </>
            )}
            {msg && (
              <p className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>
                {msg.text}
              </p>
            )}
            <button
              disabled={busy}
              className="h-11 w-full rounded-xl bg-white font-semibold text-[#141414] transition hover:bg-neutral-200 disabled:opacity-60 lg:bg-[#141414] lg:text-white lg:hover:bg-black"
            >
              {busy ? "لحظة…" : title}
            </button>
          </form>
          <div className="mt-6 flex flex-wrap justify-between gap-2 text-sm">
            {mode !== "signin" && (
              <button onClick={() => { setMode("signin"); setMsg(null); }} className="font-semibold underline-offset-4 hover:underline">
                عندي حساب، تسجيل الدخول
              </button>
            )}
            {mode !== "signup" && (
              <button onClick={() => { setMode("signup"); setMsg(null); }} className="font-semibold underline-offset-4 hover:underline">
                إنشاء حساب جديد
              </button>
            )}
            {mode === "signin" && (
              <button onClick={() => { setMode("forgot"); setMsg(null); }} className="text-white/65 underline-offset-4 hover:underline lg:text-neutral-600">
                نسيت كلمة المرور؟
              </button>
            )}
          </div>
          <Link href="/guide" className="mt-6 block rounded-lg border border-white/20 p-2.5 text-center text-sm font-medium hover:underline lg:border-line">
            ما هي المنصة وكيف تعمل؟ دليل المستخدم بالصور ←
          </Link>
          <div className="mt-3 flex justify-center gap-4 text-xs text-white/60 lg:text-neutral-500">
            <Link href="/terms" className="hover:underline">شروط الاستخدام</Link>
            <Link href="/privacy" className="hover:underline">سياسة الخصوصية · Privacy</Link>
          </div>
        </div>
      </section>

      {/* the identity panel (left side, large screens) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#141414] p-14 text-white lg:flex">
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-40 size-[520px] rounded-full border border-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-24 size-[360px] rounded-full border border-white/10" />
        <span />
        <div className="relative flex flex-col items-center">
          <LogoFull width={360} />
          <ul className="mt-14 space-y-4 text-[15px] text-white/85">
            {["كل دعاوى المكتب وملفاتها في مكان واحد", "المواعيد والمهل والأمانات تحت عينك", "خطابات ومحاضر وحافظة مستندات بنقرة واحدة"].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full border border-white/30 text-xs">✓</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div dir="ltr" className="relative text-center text-xs tracking-[0.25em] text-white/45">CASE-ORDER.COM</div>
      </aside>
    </main>
  );
}
