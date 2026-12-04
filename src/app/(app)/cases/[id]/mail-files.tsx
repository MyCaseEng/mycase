"use client";
// The attachments of an email to a party: the letter made by the platform (Word), the signed letter (PDF),
// the preliminary judgment (PDF, kept once with the case) and any other PDF from the computer.
// Files are uploaded to the case's storage folder first; the server picks them up from there when sending,
// so a large attachment never has to pass through the page.
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { MailAtt } from "@/lib/docx";
import { bufToB64 } from "@/lib/docx";
import { caseFiles, logCaseFile, type StoredFile } from "../file-actions";

export type MailFile = { key: string; name: string; size: number; on: boolean } & ({ path: string } | { make: () => Promise<MailAtt> });
export const LIMIT_MB = 20; // Gmail takes 25 MB in all; the encoding adds about a third

const mb = (n: number) => (n ? (n / 1048576 < 0.1 ? "أقل من 0.1" : (n / 1048576).toFixed(1)) + " ميغابايت" : "");
const pdfOk = (f: File) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";

async function upload(path: string, f: File) {
  const { error } = await createClient().storage.from("case-files").upload(path, f, { contentType: "application/pdf", upsert: true });
  if (error) throw new Error(/mime|type/i.test(error.message) ? "الملف يجب أن يكون PDF." : error.message);
}

// the files as the server needs them: stored paths, and the made ones as small inline attachments
export async function forSending(files: MailFile[]) {
  const on = files.filter((f) => f.on);
  const made = await Promise.all(on.filter((f) => "make" in f).map((f) => (f as { make: () => Promise<MailAtt> }).make()));
  return { attachments: made, files: on.filter((f) => "path" in f).map((f) => ({ path: (f as { path: string }).path, name: f.name })) };
}
// the files as bytes, for an Outlook draft built in the browser
export async function allBytes(files: MailFile[]): Promise<MailAtt[]> {
  const sb = createClient();
  return Promise.all(
    files.filter((f) => f.on).map(async (f) => {
      if ("make" in f) return f.make();
      const { data, error } = await sb.storage.from("case-files").download(f.path);
      if (error || !data) throw new Error("تعذّر تحميل المرفق " + f.name);
      return { name: f.name, type: "application/pdf", b64: bufToB64(await data.arrayBuffer()) };
    })
  );
}

export default function MailFiles({ caseId, letterId, letterName, files, setFiles, judgmentOn = true, noJudgment = false }: { caseId: string; letterId?: string; letterName?: string; files: MailFile[]; setFiles: (f: (v: MailFile[]) => MailFile[]) => void; judgmentOn?: boolean; noJudgment?: boolean }) {
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [hasJudgment, setHasJudgment] = useState<boolean | null>(null);
  const add = (f: MailFile) => setFiles((v) => [...v.filter((x) => x.key !== f.key), f]);
  const signedKey = "signed";

  useEffect(() => {
    caseFiles(caseId).then((r) => {
      setFolder(r.folder);
      setHasJudgment(noJudgment ? null : !!r.judgment);
      if (r.judgment && !noJudgment) add({ key: "judgment", path: r.judgment.path, name: r.judgment.name, size: r.judgment.size, on: judgmentOn });
      const s = letterId ? r.signed.find((x: StoredFile) => x.path.endsWith(`/${letterId}.pdf`)) : undefined;
      if (s) {
        add({ key: signedKey, path: s.path, name: (letterName ?? "الكتاب") + " (موقّع).pdf", size: s.size, on: true });
        setFiles((v) => v.map((x) => (x.key === "word" ? { ...x, on: false } : x)));
      }
    }, () => setErr("تعذّر قراءة ملفات الدعوى."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId, letterId]);

  async function pick(kind: "signed" | "judgment" | "extra") {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f || !folder) return;
      setErr("");
      if (!pdfOk(f)) return setErr("الملف يجب أن يكون PDF.");
      if (f.size > 25 * 1048576) return setErr("الملف أكبر من 25 ميغابايت: أرسله برابط WeTransfer.");
      setBusy(kind);
      try {
        if (kind === "judgment") {
          await upload(`${folder}/judgment.pdf`, f);
          add({ key: "judgment", path: `${folder}/judgment.pdf`, name: "الحكم التمهيدي.pdf", size: f.size, on: true });
          setHasJudgment(true);
          await logCaseFile(caseId, "حفظ الحكم التمهيدي (PDF) مع الدعوى");
        } else if (kind === "signed" && letterId) {
          await upload(`${folder}/letters/${letterId}.pdf`, f);
          add({ key: signedKey, path: `${folder}/letters/${letterId}.pdf`, name: (letterName ?? "الكتاب") + " (موقّع).pdf", size: f.size, on: true });
          setFiles((v) => v.map((x) => (x.key === "word" ? { ...x, on: false } : x)));
          await logCaseFile(caseId, "حفظ الكتاب الموقّع (PDF)");
        } else {
          const path = `${folder}/mail/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.pdf`;
          await upload(path, f);
          add({ key: path, path, name: f.name, size: f.size, on: true });
        }
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        setBusy("");
      }
    };
    input.click();
  }

  const total = files.filter((f) => f.on).reduce((n, f) => n + f.size, 0);
  const signed = files.some((f) => f.key === signedKey);
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-line p-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="flex-1 font-medium">المرفقات</span>
        {total > 0 && <span className={`text-xs ${total > LIMIT_MB * 1048576 ? "font-semibold text-red-700" : "text-muted"}`}>المجموع: {mb(total)}</span>}
      </div>
      {files.map((f) => (
        <label key={f.key} className="flex items-center gap-2">
          <input type="checkbox" checked={f.on} onChange={(e) => setFiles((v) => v.map((x) => (x.key === f.key ? { ...x, on: e.target.checked } : x)))} />
          <span className="flex-1">📎 {f.name}</span>
          <span className="text-xs text-muted">{mb(f.size)}</span>
        </label>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        {letterId && (
          <button type="button" disabled={!!busy || !folder} onClick={() => pick("signed")} className="rounded-lg border border-line px-3 py-1 text-xs hover:border-brand disabled:opacity-50">
            {busy === "signed" ? "جارٍ الرفع…" : signed ? "استبدال الكتاب الموقّع (PDF)" : "+ إرفاق الكتاب الموقّع (PDF)"}
          </button>
        )}
        {hasJudgment === false && (
          <button type="button" disabled={!!busy || !folder} onClick={() => pick("judgment")} className="rounded-lg border border-dashed border-brand/50 px-3 py-1 text-xs text-brand hover:border-brand disabled:opacity-50">
            {busy === "judgment" ? "جارٍ الرفع…" : "+ رفع الحكم التمهيدي (PDF) — يُحفظ مع الدعوى"}
          </button>
        )}
        <button type="button" disabled={!!busy || !folder} onClick={() => pick("extra")} className="rounded-lg border border-line px-3 py-1 text-xs hover:border-brand disabled:opacity-50">
          {busy === "extra" ? "جارٍ الرفع…" : "+ ملف PDF آخر من جهازك"}
        </button>
      </div>
      {total > LIMIT_MB * 1048576 && <p className="text-xs text-red-700">المرفقات أكبر من {LIMIT_MB} ميغابايت، وقد يرفضها بريد المستلم. ألغِ بعضها وضع في النص رابط WeTransfer.</p>}
      {err && <p className="text-xs text-red-700">{err}</p>}
    </div>
  );
}
