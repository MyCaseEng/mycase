"use client";
// «ورق المكتب الرسمي»: one Word file with the office's header and footer (name, logo, watermark, address); every
// standard form, of the expert and of the arbitrator, is printed on it. An own template for a form still wins.
import { useRef, useState, useTransition } from "react";
import Confirm2 from "@/components/confirm2";
import { fmtD } from "@/lib/format";
import { uploadTemplate, deleteTemplate } from "./template-actions";

export default function LetterheadRow({ item, isAdmin, legacy }: { item: { fileName: string | null; updatedAt: string | null } | null; isAdmin: boolean; legacy: number }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return (
    <section className="space-y-2 rounded-xl border-2 border-brand/30 bg-white p-5">
      <h2 className="font-semibold">ورق المكتب الرسمي (الترويسة)</h2>
      <p className="text-sm leading-7 text-muted">
        ملف Word فيه ترويسة مكتبك وتذييله فقط (الاسم والشعار والعلامة المائية والعنوان والهاتف)، وصفحته فارغة. ترفعه مرة واحدة، فتُطبع عليه كل النماذج القياسية للخبير والمحكّم: الترويسة والتذييل من ورقك، والمحتوى من المنصة. وتُستعمل ترويسة الصفحة الأولى من ملفك لكل الصفحات.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {item ? (
          <span className="flex-1 text-green-700">✓ {item.fileName} · {fmtD(item.updatedAt)}</span>
        ) : (
          <span className="flex-1 text-muted">لم يُرفع بعد: النماذج تُطبع بترويسة المنصة.</span>
        )}
        {isAdmin && (
          <>
            <input
              ref={input}
              type="file"
              accept=".docx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const fd = new FormData();
                fd.set("file", f);
                start(async () => setErr(await uploadTemplate("letterhead", null, fd)));
                e.target.value = "";
              }}
            />
            <button disabled={pending} onClick={() => input.current?.click()} className="rounded-lg border border-line px-3 py-1.5 hover:border-brand disabled:opacity-60">
              {pending ? "جارٍ الرفع…" : item ? "استبدال" : "رفع ورق المكتب (Word)"}
            </button>
            {item && <Confirm2 label="حذف" confirmLabel="تأكيد" onConfirm={() => start(() => deleteTemplate("letterhead", null))} />}
          </>
        )}
      </div>
      {legacy > 0 && (
        <p className="rounded-lg bg-amber-50 p-2 text-xs leading-6 text-amber-900">
          رُفع ورق المكتب نفسه مكان {legacy} من النماذج أدناه. المنصة تعامله كورق للمكتب فتعمل النماذج، والأنسب رفعه هنا مرة واحدة ثم «العودة للقياسي» في تلك النماذج.
        </p>
      )}
      {err && <p className="text-xs text-red-700">{err}</p>}
    </section>
  );
}
