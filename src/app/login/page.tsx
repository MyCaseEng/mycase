"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { createClient as createSupabaseJs } from "@supabase/supabase-js";
import { LogoFull } from "@/components/logo";
import { TERMS_VERSION } from "@/lib/terms";
import { isStaffId, toAuthEmail } from "@/lib/staff";
import { OfficeFields, TermsBox, type Door } from "@/app/welcome/form";
import { MODE_COOKIE } from "@/lib/office-cookie";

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
  // the two doors: «خبير» and «محكّم». Same accounts behind both; the door decides the sign-up questions
  // and which side (expertise or arbitration) opens first.
  const [door, setDoorState] = useState<Door | "any" | null>(null);
  const setDoor = (d: Door | "any" | null) => {
    setDoorState(d);
    try {
      if (d) localStorage.setItem("co-door", d);
      else localStorage.removeItem("co-door");
    } catch {}
  };
  useEffect(() => {
    try {
      const d = localStorage.getItem("co-door");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (d === "expert" || d === "arbitrator" || d === "any") setDoorState(d);
    } catch {}
  }, []);
  const openSide = () => {
    if (door === "expert" || door === "arbitrator")
      document.cookie = `${MODE_COOKIE}=${door === "arbitrator" ? "arbitration" : "expertise"}; path=/; max-age=31536000; samesite=lax; secure`;
  };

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
        openSide();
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
        const office = Object.fromEntries(["name", "country", "specialty", "reg", "display", "door", "also_arb", "also_exp", "profession", "arb_reg", "centers"].map((k) => [k, String(f.get(k) ?? "").trim()]));
        if (!office.name || !office.display) throw new Error(office.door === "arbitrator" ? "اكتب اسم المكتب واسم المحكّم." : "اكتب اسم المكتب واسم الخبير.");
        openSide();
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

  const title = { signin: door === "expert" ? "دخول الخبراء" : door === "arbitrator" ? "دخول المحكّمين" : "تسجيل الدخول", signup: door === "arbitrator" ? "إنشاء حساب محكّم" : door === "expert" ? "إنشاء حساب خبير" : "إنشاء حساب", forgot: "استعادة كلمة المرور" }[mode];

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
          <h1 className="text-2xl font-bold">{adding && mode === "signin" ? "إضافة حساب آخر" : !door ? "اختر بوابتك" : title}</h1>
          <p className="mt-1.5 text-sm text-white/65 lg:text-neutral-600">
            {adding && mode === "signin" ? "ادخل بالحساب الآخر، ويبقى حسابك الحالي محفوظًا في قائمة الحسابات." : !door ? "منصة الخبرة القضائية والتحكيم" : sub}
          </p>
          {adding && (
            <Link href="/" className="mt-2 inline-block text-sm font-semibold underline-offset-4 hover:underline">
              ← رجوع إلى حسابي
            </Link>
          )}

          {!door && !adding ? (
            <Doors onPick={setDoor} />
          ) : (
          <>
          {!adding && (
            <button type="button" onClick={() => { setDoor(null); setMode("signin"); setMsg(null); }} className="mt-2 text-sm text-white/70 underline-offset-4 hover:underline lg:text-neutral-600">
              → {door === "expert" ? "أنت في بوابة الخبراء" : door === "arbitrator" ? "أنت في بوابة المحكّمين" : "اختيار البوابة"}: تغيير
            </button>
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
                  {door === "any" || !door ? (
                    <div className="grid grid-cols-2 gap-2">
                      {(["expert", "arbitrator"] as Door[]).map((d) => (
                        <button key={d} type="button" onClick={() => setDoor(d)} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold">
                          {d === "expert" ? "أنا خبير" : "أنا محكّم"}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <OfficeFields key={door} door={door} />
                  )}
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
          </>
          )}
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
            {["كل دعاوى المكتب وملفات التحكيم في مكان واحد", "المواعيد والمهل القانونية تحت عينك", "خطابات ومحاضر وأوامر إجرائية بنقرة واحدة"].map((t) => (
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

// The first screen: two doors. Both lead to the same accounts; the door shapes the sign-up and opens its side first.
function Doors({ onPick }: { onPick: (d: Door | "any") => void }) {
  const card = (d: Door, title: string, sub: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => onPick(d)}
      className="group flex flex-col items-center gap-3 rounded-2xl border border-white/25 bg-white/5 p-6 text-center transition hover:border-white hover:bg-white/10 lg:border-line lg:bg-white lg:hover:border-[#141414] lg:hover:bg-neutral-50"
    >
      <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          {icon}
        </g>
      </svg>
      <span className="text-xl font-bold">{title}</span>
      <span className="text-sm text-white/65 lg:text-neutral-600">{sub}</span>
    </button>
  );
  return (
    <div className="mt-7 space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {card("expert", "خبير", "الخبرة القضائية أمام المحاكم واللجان", <><path d="M4 21V9l8-5 8 5v12" /><path d="M9 21v-6h6v6M8 11h8" /></>)}
        {card("arbitrator", "محكّم", "إدارة إجراءات التحكيم حتى الحكم", <><path d="M13.5 3.5l5 5M11 6l5 5M12.2 4.8 9 8l5 5 3.2-3.2" /><path d="M11.5 10.5 4 18a1.4 1.4 0 0 0 2 2l7.5-7.5" /><path d="M14 21h7" /></>)}
      </div>
      <p className="text-center text-sm text-white/65 lg:text-neutral-600">
        من يمارس الاثنين يدخل من أي بوابة، ويتنقل بينهما داخل المنصة.{" "}
        <button type="button" onClick={() => onPick("any")} className="font-semibold text-white underline-offset-4 hover:underline lg:text-[#141414]">
          لديّ حساب: تسجيل الدخول
        </button>
      </p>
    </div>
  );
}
