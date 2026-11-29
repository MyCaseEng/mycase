"use server";
// Office switcher: an account that belongs to several offices chooses which one it works in.
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { OFFICE_COOKIE } from "@/lib/office-cookie";

export async function switchOffice(officeId: string) {
  const supabase = await createClient();
  const { data: cl } = await supabase.auth.getClaims();
  const uid = cl?.claims?.sub;
  if (!uid) redirect("/login");
  // only an office this account really belongs to
  const { data: m } = await supabase.from("members").select("office_id").eq("user_id", uid).eq("office_id", officeId).eq("is_active", true).maybeSingle();
  if (m) (await cookies()).set(OFFICE_COOKIE, officeId, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: true });
  redirect("/");
}
