import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { authUrl, isProvider, providerReady } from "@/lib/mail";
import { getCtx } from "@/lib/office";

// Step 1 of connecting the office mailbox (the expert only): off to the provider's own sign-in page.
export async function GET(req: NextRequest, rc: RouteContext<"/api/mail/connect/[provider]">) {
  const { provider } = await rc.params;
  const back = new URL("/settings?tab=mail", req.nextUrl.origin);
  const ctx = await getCtx();
  if (ctx.realRole !== "admin") {
    back.searchParams.set("mail", "admin");
    return NextResponse.redirect(back);
  }
  if (!isProvider(provider) || !providerReady(provider)) {
    back.searchParams.set("mail", "off");
    return NextResponse.redirect(back);
  }
  const state = randomBytes(18).toString("base64url");
  const res = NextResponse.redirect(authUrl(provider, `${req.nextUrl.origin}/api/mail/callback/${provider}`, state));
  res.cookies.set("mc-mail-state", `${provider}.${state}`, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/mail", maxAge: 600 });
  return res;
}
