import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LogoMark } from "@/components/logo";
import { BRAND } from "@/lib/brand";

// Frame of the public guide pages: the logo, and the sign-in or back-to-platform button
export default function GuideShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
          <Link href="/" className="flex items-center gap-2.5 text-[#141414]">
            <LogoMark size={34} />
            <span className="font-bold">{BRAND.name}</span>
          </Link>
          <Link href="/guide" className="text-sm text-muted hover:text-brand">دليل المستخدم</Link>
          <span className="ms-auto"><Suspense fallback={null}><Back /></Suspense></span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-6">{children}</main>
      <footer className="border-t border-line py-4 text-center text-xs text-muted">
        <Link href="/terms" className="hover:underline">شروط الاستخدام</Link>
        <span className="mx-2">·</span>
        <Link href="/privacy" className="hover:underline">سياسة الخصوصية · Privacy Policy</Link>
      </footer>
    </div>
  );
}

export async function isSignedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return !!data?.claims?.sub;
}
async function Back() {
  return (await isSignedIn())
    ? <Link href="/" className="rounded-lg bg-[#141414] px-4 py-1.5 text-sm font-semibold text-white">العودة إلى المنصة</Link>
    : <Link href="/login" className="rounded-lg bg-[#141414] px-4 py-1.5 text-sm font-semibold text-white">الدخول</Link>;
}
