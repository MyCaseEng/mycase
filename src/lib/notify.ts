import "server-only";
// Notifications to members of the office (the bell): best effort — before update 0038 they are simply not kept.
import type { createClient } from "@/lib/supabase/server";

type Sb = Awaited<ReturnType<typeof createClient>>;
export type Notif = { id: string; text: string; link: string | null; case_id: string | null; created_at: string; read_at: string | null };

export async function notify(supabase: Sb, officeId: string, actorId: string, users: string[], text: string, caseId: string | null, link?: string) {
  const to = [...new Set(users)].filter((u) => u && u !== actorId);
  if (!to.length) return;
  await supabase.from("notifications").insert(to.map((user_id) => ({ office_id: officeId, user_id, case_id: caseId, text, link: link ?? (caseId ? `/cases/${caseId}` : null) })));
}

// the case as named in a notification: «الدعوى 1293 - 2026 …» / «ملف التحكيم …»
export async function caseName(supabase: Sb, caseId: string) {
  const { data } = await supabase.from("cases").select("case_no, case_type, kind").eq("id", caseId).maybeSingle();
  const no = data?.case_no ? `${String(data.case_no).trim()} ${data.case_type ?? ""}`.trim() : "بدون رقم";
  return data?.kind === "arbitration" ? `ملف التحكيم ${no}` : `الدعوى ${no}`;
}

export async function myNotifications(supabase: Sb, userId: string, officeId: string): Promise<Notif[]> {
  const { data, error } = await supabase.from("notifications").select("id, text, link, case_id, created_at, read_at").eq("user_id", userId).eq("office_id", officeId).order("created_at", { ascending: false }).limit(30);
  return error ? [] : ((data ?? []) as Notif[]);
}
