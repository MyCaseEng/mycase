"use client";
// The name in the top bar opens this menu:
//  - my offices: one account that belongs to several offices switches between them (server cookie);
//  - my accounts on this device: several separate logins (like Gmail), kept in this browser only.
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { switchOffice } from "@/app/(app)/switch-actions";

type Saved = { id: string; email: string; name: string; access_token: string; refresh_token: string };
const KEY = "co-accounts";

function load(): Saved[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as Saved[];
  } catch {
    return [];
  }
}
function store(list: Saved[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}
// keep the current account's latest tokens (the server refreshes them in the cookie)
async function saveCurrent(name: string): Promise<Saved[]> {
  const { data } = await createClient().auth.getSession();
  const s = data.session;
  const list = load();
  if (!s) return list;
  const me: Saved = { id: s.user.id, email: s.user.email ?? "", name, access_token: s.access_token, refresh_token: s.refresh_token };
  const next = [me, ...list.filter((a) => a.id !== me.id)].slice(0, 6);
  store(next);
  return next;
}

export default function AccountSwitcher({
  user,
  offices,
  officeId,
  canCreateOffice,
  signOut,
}: {
  user: { id: string; name: string; role: string; email: string };
  offices: { id: string; name: string }[];
  officeId: string;
  canCreateOffice: boolean;
  signOut: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [accounts, setAccounts] = useState<Saved[]>([]);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    saveCurrent(user.name).then(setAccounts);
  }, [user.name]);

  const others = accounts.filter((a) => a.id !== user.id);

  async function toAccount(a: Saved) {
    setBusy(a.id);
    await saveCurrent(user.name);
    const { error } = await createClient().auth.setSession({ access_token: a.access_token, refresh_token: a.refresh_token });
    if (error) {
      const left = load().filter((x) => x.id !== a.id);
      store(left);
      setAccounts(left);
      setBusy("");
      alert(`انتهت جلسة ${a.email} على هذا الجهاز. أضفه من جديد بكلمة مروره.`);
      return;
    }
    window.location.assign("/"); // eslint-disable-line @next/next/no-location-assign-relative-destination
  }

  async function addAccount() {
    setBusy("add");
    await saveCurrent(user.name);
    window.location.assign("/login?add=1"); // eslint-disable-line @next/next/no-location-assign-relative-destination
  }

  function forget(a: Saved) {
    const left = load().filter((x) => x.id !== a.id);
    store(left);
    setAccounts(left);
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-right hover:bg-background"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand">{user.name.trim().slice(0, 1) || "؟"}</span>
        <span className="hidden text-xs leading-tight sm:block">
          <span className="block font-semibold text-foreground">{user.name}</span>
          <span className="text-muted">{user.role}</span>
        </span>
        <svg viewBox="0 0 24 24" className="size-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute left-0 top-full z-50 mt-2 w-80 rounded-xl border border-line bg-white p-2 text-sm shadow-xl">
            <div className="px-2.5 pb-2 pt-1.5">
              <div className="font-semibold">{user.name}</div>
              <div className="text-xs text-muted" dir="ltr">
                {user.email}
              </div>
            </div>

            {/* offices of this account */}
            <div className="border-t border-line pt-2">
              <div className="px-2.5 pb-1 text-xs font-semibold text-muted">مكاتبي</div>
              {offices.map((o) => (
                <form key={o.id} action={switchOffice.bind(null, o.id)}>
                  <button
                    disabled={o.id === officeId}
                    onClick={() => setBusy(o.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-right hover:bg-background disabled:cursor-default disabled:hover:bg-transparent"
                  >
                    <span className="truncate">{o.name}</span>
                    {o.id === officeId ? <span className="text-brand">✓</span> : busy === o.id ? <span className="text-xs text-muted">…</span> : null}
                  </button>
                </form>
              ))}
              {canCreateOffice && (
                <a href="/welcome?new=1" className="block rounded-lg px-2.5 py-2 text-brand hover:bg-background">
                  + إنشاء مكتب آخر
                </a>
              )}
            </div>

            {/* other logins kept on this device */}
            <div className="mt-1 border-t border-line pt-2">
              <div className="px-2.5 pb-1 text-xs font-semibold text-muted">حسابات أخرى على هذا الجهاز</div>
              {others.length === 0 && <div className="px-2.5 py-1 text-xs text-muted">لا توجد. أضف حسابًا آخر لتنتقل إليه دون إعادة الدخول.</div>}
              {others.map((a) => (
                <div key={a.id} className="flex items-center gap-1 rounded-lg hover:bg-background">
                  <button onClick={() => toAccount(a)} disabled={!!busy} className="min-w-0 flex-1 px-2.5 py-2 text-right">
                    <div className="truncate font-medium">{a.name}</div>
                    <div className="truncate text-xs text-muted" dir="ltr">
                      {busy === a.id ? "جارٍ الانتقال…" : a.email}
                    </div>
                  </button>
                  <button onClick={() => forget(a)} title="إزالته من هذا الجهاز" aria-label={`إزالة ${a.email} من هذا الجهاز`} className="me-1 rounded-md px-2 py-1 text-muted hover:text-red-700">
                    ×
                  </button>
                </div>
              ))}
              <button onClick={addAccount} disabled={!!busy} className="block w-full rounded-lg px-2.5 py-2 text-right text-brand hover:bg-background">
                {busy === "add" ? "لحظة…" : "+ إضافة حساب آخر"}
              </button>
              <p className="px-2.5 pb-1 text-[11px] leading-snug text-muted">تُحفظ الحسابات في هذا المتصفح فقط. لا تُضف حسابات على جهاز يستخدمه غيرك.</p>
            </div>

            <form action={signOut} className="mt-1 border-t border-line pt-1">
              <button onClick={() => forget({ id: user.id } as Saved)} className="w-full rounded-lg px-2.5 py-2 text-right text-red-700 hover:bg-red-50">
                تسجيل الخروج
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
