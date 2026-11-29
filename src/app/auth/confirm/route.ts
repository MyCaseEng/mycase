import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Landing point for links in the Supabase email templates (reset password, confirm sign-up).
// Unlike /auth/callback (a one-time code that only works in the same browser that asked for it),
// a token_hash works in any browser: the Gmail app, another phone, a computer.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = url.searchParams.get("next") || (type === "recovery" ? "/reset-password" : "/");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  if (token_hash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) return NextResponse.redirect(new URL(safeNext, url.origin));
  }
  return NextResponse.redirect(new URL("/login?error=link", url.origin));
}
