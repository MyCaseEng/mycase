"use client";
// «دليل التواصل»: search by name, phone or email; filter by category; add / edit; and where each body appears in the files.
import { useActionState, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { CONTACT_CATS, normName, type Contact } from "@/lib/contacts";
import { Field, Modal, Msg, inputCls } from "@/components/ui";
import Confirm2 from "@/components/confirm2";
import { deleteContact, importFromCases, saveContact, type CRes } from "./actions";

export type Appearance = { caseId: string; label: string; as: string };
type Missing = { name: string; category: string; address: string | null; phone: string | null; email: string | null };

export default function ContactsView({ contacts, appearances, missing, ready, canWrite, canDelete }: { contacts: Contact[]; appearances: Record<string, Appearance[]>; missing: Missing[]; ready: boolean; canWrite: boolean; canDelete: boolean }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [edit, setEdit] = useState<Contact | "new" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<CRes>(null);
  const counts = useMemo(() => Object.fromEntries(CONTACT_CATS.map((k) => [k, contacts.filter((x) => x.category === k).length])), [contacts]);
  const list = useMemo(() => {
    const s = normName(q);
    const digits = q.replace(/\D/g, "");
    return contacts.filter(
      (x) =>
        (!cat || x.category === cat) &&
        (!s ||
          normName(x.name).includes(s) ||
          normName(x.person ?? "").includes(s) ||
          (x.email ?? "").toLowerCase().includes(q.trim().toLowerCase()) ||
          (digits.length >= 3 && ((x.phone ?? "").replace(/\D/g, "").includes(digits) || (x.person_phone ?? "").replace(/\D/g, "").includes(digits))))
    );
  }, [contacts, q, cat]);
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-sm transition ${on ? "bg-brand font-semibold text-white" : "border border-line bg-white hover:border-brand"}`;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-bold">دليل التواصل</h1>
        {canWrite && ready && (
          <button onClick={() => setEdit("new")} className="rounded-lg bg-ink px-4 py-2 font-semibold text-white hover:bg-ink-hover">
            + جهة جديدة
          </button>
        )}
      </div>
      <p className="text-sm text-muted">مكاتب المحاماة والشركات والاستشاريون والجهات الحكومية والخاصة والمختبرات التي يتعامل معها المكتب، في الخبرة والتحكيم معاً.</p>
      {!ready && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">دليل التواصل يحتاج تشغيل تحديث قاعدة البيانات 0036 مرة واحدة.</p>}

      {ready && canWrite && missing.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gold/40 bg-gold-soft p-3 text-sm">
          <span className="flex-1">
            في دعاوى المكتب وملفات التحكيم <b>{missing.length}</b> جهة (أطراف ووكلاء) غير موجودة في الدليل، ببياناتها المسجّلة.
          </span>
          <button disabled={pending} onClick={() => start(async () => setMsg(await importFromCases(missing)))} className="rounded-lg bg-ink px-4 py-1.5 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            {pending ? "جارٍ الإضافة…" : "إضافتها إلى الدليل"}
          </button>
        </div>
      )}
      <Msg res={msg} />

      {ready && (
        <>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الهاتف أو البريد أو اسم الشخص…" className="w-full rounded-xl border border-line bg-white px-4 py-2.5 outline-none focus:border-brand" />
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setCat("")} className={chip(!cat)}>الكل ({contacts.length})</button>
            {CONTACT_CATS.filter((k) => counts[k]).map((k) => (
              <button key={k} onClick={() => setCat(cat === k ? "" : k)} className={chip(cat === k)}>
                {k} ({counts[k]})
              </button>
            ))}
          </div>
          {!contacts.length ? (
            <p className="rounded-2xl border border-dashed border-line bg-white p-10 text-center text-sm text-muted">الدليل فارغ بعد. أضف جهة، أو أضف جهات الدعاوى من الشريط أعلاه.</p>
          ) : !list.length ? (
            <p className="text-sm text-muted">لا نتائج.</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-white">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-background text-right text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">الجهة</th>
                    <th className="px-3 py-2 font-medium">التصنيف</th>
                    <th className="px-3 py-2 font-medium">الهاتف</th>
                    <th className="px-3 py-2 font-medium">البريد الإلكتروني</th>
                    <th className="px-3 py-2 font-medium">العنوان</th>
                    <th className="px-3 py-2 font-medium">في الملفات</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((x) => {
                    const ap = appearances[normName(x.name)] ?? [];
                    return (
                      <FragmentRow key={x.id} x={x} ap={ap} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} onEdit={canWrite ? () => setEdit(x) : undefined} />
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {edit && <EditModal c={edit === "new" ? null : edit} canDelete={canDelete} onClose={() => setEdit(null)} />}
    </div>
  );
}

function FragmentRow({ x, ap, open, onToggle, onEdit }: { x: Contact; ap: Appearance[]; open: boolean; onToggle: () => void; onEdit?: () => void }) {
  return (
    <>
      <tr className="border-t border-line align-top hover:bg-background/60">
        <td className="px-3 py-2.5">
          <div className="font-semibold">{x.name}</div>
          {x.person && (
            <div className="text-xs text-muted">
              {x.person}
              {x.person_phone && (
                <>
                  {" · "}
                  <span dir="ltr">{x.person_phone}</span>
                </>
              )}
            </div>
          )}
          {x.note && <div className="text-xs text-muted">{x.note}</div>}
        </td>
        <td className="px-3 py-2.5 text-muted">{x.category}</td>
        <td className="px-3 py-2.5" dir="ltr">
          {x.phone ? <a href={`tel:${x.phone.replace(/\s/g, "")}`} className="hover:text-brand">{x.phone}</a> : "—"}
        </td>
        <td className="px-3 py-2.5" dir="ltr">
          {x.email ? <a href={`mailto:${x.email}`} className="text-brand hover:underline">{x.email}</a> : "—"}
        </td>
        <td className="px-3 py-2.5 text-muted">{x.address || "—"}</td>
        <td className="px-3 py-2.5">
          {ap.length ? (
            <button onClick={onToggle} className="text-brand hover:underline">
              {ap.length} {ap.length === 1 ? "ملف" : "ملفات"} {open ? "▴" : "▾"}
            </button>
          ) : (
            <span className="text-muted">—</span>
          )}
        </td>
        <td className="px-3 py-2.5 text-left">
          {onEdit && (
            <button onClick={onEdit} aria-label="تعديل" className="text-muted hover:text-brand">
              ✎
            </button>
          )}
        </td>
      </tr>
      {open && ap.length > 0 && (
        <tr className="bg-background/50">
          <td colSpan={7} className="px-6 py-2">
            <ul className="space-y-1 text-sm">
              {ap.map((a, i) => (
                <li key={i}>
                  <Link href={`/cases/${a.caseId}`} className="font-medium text-brand hover:underline">{a.label}</Link> <span className="text-muted">— {a.as}</span>
                </li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}

function EditModal({ c, canDelete, onClose }: { c: Contact | null; canDelete: boolean; onClose: () => void }) {
  const [, start] = useTransition();
  const [res, action, pending] = useActionState<CRes, FormData>(async (s, f) => {
    const r = await saveContact(c?.id ?? null, s, f);
    if (r?.ok) onClose();
    return r;
  }, null);
  return (
    <Modal title={c ? `تعديل: ${c.name}` : "جهة جديدة"} onClose={onClose} width="max-w-2xl">
      <form action={action} className="grid gap-3 sm:grid-cols-2">
        <Field label="اسم الجهة *" wide>
          <input name="name" required defaultValue={c?.name ?? ""} className={inputCls} />
        </Field>
        <Field label="التصنيف">
          <select name="category" defaultValue={c?.category ?? "شركة مقاولات"} className={inputCls}>
            {CONTACT_CATS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="الهاتف">
          <input name="phone" dir="ltr" defaultValue={c?.phone ?? ""} className={inputCls + " text-right"} />
        </Field>
        <Field label="البريد الإلكتروني">
          <input name="email" type="email" dir="ltr" defaultValue={c?.email ?? ""} className={inputCls + " text-right"} />
        </Field>
        <Field label="العنوان">
          <input name="address" defaultValue={c?.address ?? ""} className={inputCls} />
        </Field>
        <Field label="الشخص المسؤول">
          <input name="person" defaultValue={c?.person ?? ""} className={inputCls} />
        </Field>
        <Field label="هاتف الشخص المسؤول">
          <input name="person_phone" dir="ltr" defaultValue={c?.person_phone ?? ""} className={inputCls + " text-right"} />
        </Field>
        <Field label="ملاحظة" wide>
          <input name="note" defaultValue={c?.note ?? ""} className={inputCls} />
        </Field>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={pending} className="rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            حفظ
          </button>
          <Msg res={res} />
          <span className="flex-1" />
          {c && canDelete && <Confirm2 label="حذف من الدليل" confirmLabel="تأكيد الحذف" onConfirm={() => start(async () => { await deleteContact(c.id); onClose(); })} />}
        </div>
      </form>
    </Modal>
  );
}
