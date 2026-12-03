import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { OFFICE_COOKIE, MODE_COOKIE, type Mode } from "@/lib/office-cookie";
import { createClient } from "@/lib/supabase/server";
import { TERMS_VERSION } from "@/lib/terms";
import { isStaffEmail } from "@/lib/staff";
import { officeSub, type OfficeSub, type Sub } from "@/lib/subscription";
import { todayStr } from "@/lib/format";

export type Role = "admin" | "manager" | "member" | "viewer";
export type Ctx = {
  userId: string;
  email: string;
  officeId: string;
  officeName: string;
  role: Role; // "viewer" for everyone while the subscription is read-only
  realRole: Role;
  displayName: string;
  sub: OfficeSub | null; // null until update 0022 exists
  // the expert has explored the platform for 24 hours and has not yet chosen the free trial or a subscription
  askStart: boolean;
  exploring: boolean; // first 24 hours, before that choice
  officeAgeDays: number;
  offices: { id: string; name: string }[]; // every office this account belongs to (for the office switcher)
  activities: Mode[]; // what the office practises (update 0032; before it: expertise)
  mode: Mode; // the side open now (an office with both switches between them)
};


// Current user + office for every page in the app. Joins pending invitations first.
// One office per user for now; an office switcher comes when someone belongs to two.
export const getCtx = cache(async (): Promise<Ctx> => {
  const supabase = await createClient();
  // getClaims verifies the session token locally (no round trip to the auth server on every page)
  const { data: cl } = await supabase.auth.getClaims();
  const claims = cl?.claims as { sub?: string; email?: string; user_metadata?: { terms_version?: string; must_change?: boolean } } | undefined;
  if (!claims?.sub) redirect("/login");
  const userId = claims.sub;
  const jar = await cookies();
  const chosen = jar.get(OFFICE_COOKIE)?.value;
  const wantMode = jar.get(MODE_COOKIE)?.value;
  const findMembers = () =>
    supabase
      .from("members")
      .select("*, offices(*)")
      .eq("user_id", userId)
      .eq("is_active", true)
      .order("created_at");
  const [mem, terms, joined] = await Promise.all([
    findMembers(),
    supabase.from("terms_acceptances").select("version").eq("user_id", userId).eq("version", TERMS_VERSION).maybeSingle(),
    // an office that invited this email joins the list (also for someone who already has an office)
    isStaffEmail(claims.email) ? Promise.resolve({ data: 0 }) : supabase.rpc("accept_invitations"),
  ]);
  let all = mem.data ?? [];
  if ((joined.data ?? 0) > 0) all = (await findMembers()).data ?? [];
  // the chosen office if this account still belongs to it, else the first one
  const m = all.find((x) => x.office_id === chosen) ?? all[0] ?? null;
  // a team account made by the expert starts with a temporary password
  if ((m as { must_change?: boolean } | null)?.must_change) redirect("/change-password");
  // the expert (office admin) accepts the terms once for the office; team members are covered by that.
  // Agreeing at sign-up counts, and is recorded here on the first visit.
  if (m?.role === "admin" && !terms.error && !terms.data) {
    if (claims.user_metadata?.terms_version === TERMS_VERSION) await supabase.rpc("accept_terms", { p_version: TERMS_VERSION });
    else redirect("/accept-terms");
  }
  // a member whose office was suspended by the platform owner still sees their membership, but not the office
  if (m && !m.offices) redirect("/suspended");
  // a stopped team account has nothing else to open
  if (!m && isStaffEmail(claims.email)) redirect("/suspended");
  if (!m) {
    // the platform owner may have no office of their own: send them to the platform dashboard
    const { data: owner } = await supabase.rpc("is_platform_admin");
    redirect(owner ? "/platform" : "/welcome");
  }
  const office = m.offices as unknown as { name: string; created_at: string; activities?: string[] | null } | null;
  const activities = ((office?.activities?.length ? office.activities : ["expertise"]) as Mode[]).filter((x) => x === "expertise" || x === "arbitration");
  const mode: Mode = activities.includes(wantMode as Mode) ? (wantMode as Mode) : activities[0] ?? "expertise";
  const { data: sr, error: se } = await supabase.from("subscriptions").select("*").eq("office_id", m.office_id).maybeSingle();
  // trial_started comes with update 0025: before it, nobody is asked to choose
  const notChosen = !se && !!sr && "trial_started" in sr && !sr.trial_started && !sr.paid_until;
  const ageH = office?.created_at ? (Date.now() - Date.parse(office.created_at)) / 3600000 : 99;
  const sub = se || !sr ? null : officeSub(sr as Sub, todayStr());
  // after the subscription ends: read + export, then view only (the database enforces the same rules)
  const role = sub?.phase === "export" || sub?.phase === "view" ? "viewer" : (m.role as Role);
  return {
    userId,
    email: claims.email ?? "",
    officeId: m.office_id,
    officeName: office?.name ?? "",
    role,
    realRole: m.role as Role,
    displayName: m.display_name,
    sub,
    askStart: notChosen && m.role === "admin" && ageH >= 24,
    exploring: notChosen && ageH < 24,
    officeAgeDays: Math.floor(ageH / 24),
    offices: all
      .filter((x) => x.offices)
      .map((x) => ({ id: x.office_id as string, name: (x.offices as unknown as { name: string }).name })),
    activities: activities.length ? activities : ["expertise"],
    mode,
  };
});

export const ROLE_LABEL: Record<Role, string> = { admin: "الخبير", manager: "مدير المكتب", member: "موظف", viewer: "موظف" };
// the office owner's title follows what the office practises
export const ownerTitle = (activities: string[]) =>
  activities.includes("expertise") && activities.includes("arbitration") ? "الخبير المحكّم" : activities.includes("arbitration") ? "المحكّم" : "الخبير";
export const roleLabel = (role: Role, activities: string[]) => (role === "admin" ? ownerTitle(activities) : ROLE_LABEL[role]);
