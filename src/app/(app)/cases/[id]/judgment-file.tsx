"use client";
// The preliminary judgment kept with the case (PDF): open it, or upload it once; it is then attached to the letters' emails.
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { caseFiles, fileUrl, logCaseFile } from "../file-actions";

export default function JudgmentFile({ caseId, canWrite, label = "الحكم التمهيدي" }: { caseId: string; canWrite: boolean; label?: string }) {
  const [st, setSt] = useState<{ folder: string; path: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    caseFiles(caseId).then((r) => setSt({ folder: r.folder, path: r.judgment?.path ?? null }), () => setSt(null));
  }, [caseId]);
  if (!st) return null;
  function pick() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f || !st) return;
      if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") return setErr("الملف يجب أن يكون PDF.");
      setBusy(true);
      setErr("");
      const path = `${st.folder}/judgment.pdf`;
      const { error } = await createClient().storage.from("case-files").upload(path, f, { contentType: "application/pdf", upsert: true });
      setBusy(false);
      if (error) return setErr(error.message);
      setSt({ ...st, path });
      await logCaseFile(caseId, `حفظ ${label} (PDF) مع الملف`);
    };
    input.click();
  }
  return (
    <span className="inline-flex items-center gap-1">
      {st.path ? (
        <>
          <button onClick={async () => { const u = await fileUrl(st.path!); if (u) window.open(u, "_blank"); }} className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-background">
            ⚖ {label} (PDF)
          </button>
          {canWrite && (
            <button onClick={pick} disabled={busy} title="استبدال الملف" className="px-1 text-xs text-muted hover:text-brand">
              {busy ? "…" : "استبدال"}
            </button>
          )}
        </>
      ) : (
        canWrite && (
          <button onClick={pick} disabled={busy} className="rounded-lg border border-dashed border-brand/50 px-3 py-1.5 text-sm text-brand hover:border-brand">
            {busy ? "جارٍ الرفع…" : `+ ${label} (PDF)`}
          </button>
        )
      )}
      {err && <span className="text-xs text-red-700">{err}</span>}
    </span>
  );
}
