"use server";
// The files kept with a case in its private storage folder: the preliminary judgment, signed letters,
// and anything attached to an email. Paths always start with the office's own folder.
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/office";

export type StoredFile = { path: string; name: string; size: number };

export async function caseFiles(caseId: string): Promise<{ folder: string; judgment: StoredFile | null; signed: StoredFile[] }> {
  const ctx = await getCtx();
  const supabase = await createClient();
  const folder = `${ctx.officeId}/cases/${caseId}`;
  const [{ data: top }, { data: letters }] = await Promise.all([
    supabase.storage.from("case-files").list(folder, { limit: 100 }),
    supabase.storage.from("case-files").list(`${folder}/letters`, { limit: 200 }),
  ]);
  const size = (x: { metadata?: { size?: number } | null }) => Number(x.metadata?.size ?? 0);
  const j = (top ?? []).find((f) => f.name === "judgment.pdf");
  return {
    folder,
    judgment: j ? { path: `${folder}/judgment.pdf`, name: "الحكم التمهيدي.pdf", size: size(j) } : null,
    signed: (letters ?? []).filter((f) => f.name.endsWith(".pdf")).map((f) => ({ path: `${folder}/letters/${f.name}`, name: f.name, size: size(f) })),
  };
}

export async function logCaseFile(caseId: string, what: string) {
  const ctx = await getCtx();
  const supabase = await createClient();
  await supabase.from("activity").insert({ office_id: ctx.officeId, action: what, case_id: caseId, detail: { side: ctx.mode } });
}

export async function fileUrl(path: string): Promise<string | null> {
  const ctx = await getCtx();
  if (!path.startsWith(ctx.officeId + "/")) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("case-files").createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}
