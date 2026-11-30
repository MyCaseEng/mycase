// Turns a filled form into a Word file: the office's own template if it uploaded one, else the platform's standard form.
import { buildDocx, bufToB64, unzipDocx, type DocEntry } from "@/lib/docx";
import { accentSwap, type Filled } from "@/lib/forms";
import { getTemplate } from "./doc-actions";

export type LoadedForm = { ents: DocEntry[]; swap: Record<string, string>; own: boolean };
const cache = new Map<string, Promise<LoadedForm>>();

export function loadForm(kind: string, src: string | null, country?: string, standardOnly = false): Promise<LoadedForm> {
  const key = `${kind}|${src ?? ""}|${country ?? ""}|${standardOnly}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const t = standardOnly ? { standard: true as const } : await getTemplate(kind, src);
      if ("b64" in t) return { ents: await unzipDocx(t.b64), swap: {}, own: true };
      const res = await fetch(`/forms/${kind}.docx`);
      if (!res.ok) throw new Error("تعذّر تحميل النموذج القياسي، أعد المحاولة.");
      return { ents: await unzipDocx(bufToB64(await res.arrayBuffer())), swap: accentSwap(country), own: false };
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

export async function makeForm(f: Filled, src: string | null, country?: string): Promise<Blob> {
  const t = await loadForm(f.kind, src, country);
  return buildDocx(t.ents, f.vars, { lists: f.lists, swap: t.swap }).blob;
}
