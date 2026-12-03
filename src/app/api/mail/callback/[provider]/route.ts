import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";
import { createAdminClient } from "@/lib/supabase/admin";
import { exchangeCode, isProvider, seal } from "@/lib/mail";

// Step 2: the provider sends the expert back here with a one-time code; the office mailbox is kept, encrypted.
export async function GET(req: NextRequest, rc: RouteContext<"/api/mail/callback/[provider]">) {
  const { provider } = await rc.params;
  const q = req.nextUrl.searchParams;
  const back = (mail: string) => {
    const u = new URL("/settings?tab=mail", req.nextUrl.origin);
    u.searchParams.set("mail", mail);
    const r = NextResponse.redirect(u);
    r.cookies.delete({ name: "mc-mail-state", path: "/api/mail" });
    return r;
  };
  const saved = req.cookies.get("mc-mail-state")?.value;
  if (!isProvider(provider) || !saved || saved !== `${provider}.${q.get("state")}`) return back("expired");
  if (q.get("error") || !q.get("code")) return back("cancel");

  const ctx = await getCtx();
  if (ctx.realRole !== "admin") return back("admin");

  const got = await exchangeCode(provider, q.get("code")!, `${req.nextUrl.origin}/api/mail/callback/${provider}`);
  if ("error" in got) {
    console.error("mail connect", provider, got.error);
    return back(got.error === "no_scope" ? "scope" : "fail");
  }
  const admin = createAdminClient();
  if (!admin) return back("fail");
  const { error } = await admin
    .from("office_mailbox")
    .upsert({ office_id: ctx.officeId, provider, email: got.email, token_enc: seal(got.refresh), connected_by: ctx.userId, updated_at: new Date().toISOString() });
  if (error) {
    console.error("mail save", error.message);
    return back(/relation|does not exist|schema cache/i.test(error.message) ? "nodb" : "fail");
  }
  const supabase = await createClient();
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: "ربط بريد الإرسال", detail: { name: got.email, side: ctx.mode } });
  return back("ok");
}
