import "server-only";
// «دليل التواصل» fills itself: every party and lawyer saved in a file is added to the office's directory if it is
// not there yet, and an entry already there gets the phone, email or address it was missing. Never blocks the save.
import type { SupabaseClient } from "@supabase/supabase-js";
import { guessCategory, normName } from "@/lib/contacts";

type P = { name?: string | null; kind?: string | null; phone?: string | null; email?: string | null; address?: string | null; lawyer?: string | null; lawyer_phone?: string | null; lawyer_email?: string | null };

export async function addToDirectory(supabase: SupabaseClient, officeId: string, parties: P[]) {
  try {
    const want = new Map<string, { name: string; category: string; phone: string | null; email: string | null; address: string | null }>();
    const put = (name: string | null | undefined, v: { category: string; phone?: string | null; email?: string | null; address?: string | null }) => {
      const n = (name ?? "").trim();
      const k = normName(n);
      if (!k) return;
      const prev = want.get(k);
      want.set(k, { name: prev?.name ?? n, category: prev?.category ?? v.category, phone: prev?.phone || v.phone || null, email: prev?.email || v.email || null, address: prev?.address || v.address || null });
    };
    for (const p of parties) {
      put(p.name, { category: guessCategory(p.name ?? "", { kind: p.kind }), phone: p.phone, email: p.email, address: p.address });
      if (p.lawyer) put(p.lawyer, { category: "مكتب محاماة", phone: p.lawyer_phone, email: p.lawyer_email });
    }
    if (!want.size) return;
    const { data, error } = await supabase.from("contacts").select("id, name, phone, email, address").eq("office_id", officeId);
    if (error) return; // update 0036 not run yet
    const have = new Map((data ?? []).map((x) => [normName(x.name), x]));
    for (const [k, v] of want) {
      const h = have.get(k);
      if (!h) {
        await supabase.from("contacts").insert({ ...v, office_id: officeId });
        continue;
      }
      const fill: Record<string, string> = {};
      if (!h.phone && v.phone) fill.phone = v.phone;
      if (!h.email && v.email) fill.email = v.email;
      if (!h.address && v.address) fill.address = v.address;
      if (Object.keys(fill).length) await supabase.from("contacts").update({ ...fill, updated_at: new Date().toISOString() }).eq("id", h.id);
    }
  } catch {
    // the directory is a convenience: a failure here never stops saving the file
  }
}
