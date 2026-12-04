import { getCtx } from "@/lib/office";
import { createClient } from "@/lib/supabase/server";
import { listCases, kindOf } from "@/lib/cases";
import { guessCategory, normName, type Contact } from "@/lib/contacts";
import { normCaseNo, normRole } from "@/lib/format";
import ContactsView, { type Appearance } from "./view";

// «دليل التواصل»: one directory for the whole office (expertise and arbitration).
export default async function ContactsPage() {
  const ctx = await getCtx();
  const supabase = await createClient();
  const [{ data, error }, cases] = await Promise.all([
    supabase.from("contacts").select("*").eq("office_id", ctx.officeId).order("name"),
    listCases(ctx.officeId),
  ]);
  const contacts = (data ?? []) as Contact[];
  // where each name appears in the files: as a party, or as a party's lawyer
  const seen = new Map<string, Appearance[]>();
  const found = new Map<string, { name: string; category: string; address: string | null; phone: string | null; email: string | null }>();
  for (const c of cases.filter((x) => !x.is_sample)) { // the sample files' invented names stay out
    const label = `${c.case_no ? normCaseNo(c.case_no) : "بدون رقم"}${kindOf(c) === "arbitration" ? " (تحكيم)" : c.case_type ? " " + c.case_type : ""}`;
    for (const p of c.parties) {
      const entries: [string, string, boolean, string | null, string | null, string | null][] = [[p.name, normRole(p.role), false, p.phone, p.email, p.address ?? null]];
      if (p.lawyer) entries.push([p.lawyer, `وكيل ${normRole(p.role)}`, true, p.lawyer_phone, p.lawyer_email, null]);
      for (const [name, as, lawyer, phone, email, address] of entries) {
        const k = normName(name);
        if (!k) continue;
        seen.set(k, [...(seen.get(k) ?? []), { caseId: c.id, label, as }]);
        const prev = found.get(k);
        found.set(k, {
          name: prev?.name ?? name.trim(),
          category: prev?.category ?? guessCategory(name, { lawyer, kind: lawyer ? null : p.kind }),
          address: prev?.address || address || null,
          phone: prev?.phone || phone || null,
          email: prev?.email || email || null,
        });
      }
    }
  }
  const have = new Set(contacts.map((x) => normName(x.name)));
  const missing = [...found.entries()].filter(([k]) => !have.has(k)).map(([, v]) => v);
  return (
    <ContactsView
      contacts={contacts}
      appearances={Object.fromEntries(seen)}
      missing={missing}
      ready={!error}
      canWrite={ctx.role !== "viewer"}
      canDelete={ctx.role === "admin" || ctx.role === "manager"}
    />
  );
}
