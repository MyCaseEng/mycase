"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LogoFull } from "@/components/logo";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // The reset link from the email puts the session in the address (#access_token=…).
  // Store it, then clean the address so the token is not left in the history.
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const access_token = h.get("access_token");
    const refresh_token = h.get("refresh_token");
    if (h.get("error")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMsg("الرابط منتهي أو استُخدم من قبل. اطلب رابطًا جديدًا من «نسيت كلمة المرور؟» في صفحة الدخول.");
    }
    if (access_token && refresh_token) {
      createClient()
        .auth.setSession({ access_token, refresh_token })
        .then(({ error }) => error && setMsg("الرابط منتهي. اطلب رابطًا جديدًا من صفحة الدخول."));
    }
    if (window.location.hash) history.replaceState(null, "", window.location.pathname);
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setMsg("كلمة المرور 8 أحرف على الأقل.");
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg("تعذّر الحفظ. افتح رابط الاستعادة من بريدك مرة أخرى، أو اطلب رابطًا جديدًا.");
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-[#141414] px-6 py-10 text-white">
      <div className="w-full max-w-sm">
        <div className="mb-10 flex justify-center">
          <LogoFull width={230} />
        </div>
        <form onSubmit={save} className="space-y-4">
          <h1 className="text-2xl font-bold">كلمة مرور جديدة</h1>
          <p className="text-sm text-white/65">اكتب كلمة المرور الجديدة (8 أحرف على الأقل).</p>
          <input
            type="password"
            dir="ltr"
            autoComplete="new-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            className="h-11 w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-[#141414] outline-none focus:ring-2 focus:ring-white/30"
          />
          {msg && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{msg}</p>}
          <button disabled={busy} className="h-11 w-full rounded-xl bg-white font-semibold text-[#141414] hover:bg-neutral-200 disabled:opacity-60">
            {busy ? "لحظة…" : "حفظ كلمة المرور"}
          </button>
        </form>
      </div>
    </main>
  );
}
