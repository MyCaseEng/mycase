"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";

// the bell was opened: its notifications are read
export async function markNotificationsRead() {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", ctx.userId).eq("office_id", ctx.officeId).is("read_at", null);
  revalidatePath("/", "layout");
}
