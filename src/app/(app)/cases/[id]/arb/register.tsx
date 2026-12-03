"use client";
// One register of an arbitration file (tribunal, timetable, submissions, orders, notices…): a list with add / edit / delete.
// Each register is described by its fields; the rows say what matters at a glance.
import { useState, useTransition } from "react";
import type { ArbItem, ItemKind } from "@/lib/arb";
import { saveItem, deleteItem, type Res } from "../../arb-actions";
import { Field, Modal, Msg, inputCls } from "@/components/ui";
import Confirm2 from "@/components/confirm2";

export type FieldDef = {
  k: string; // title | party | d1 | d2 | done_at | data.<name>
  label: string;
  type?: "text" | "date" | "textarea" | "select" | "number" | "check";
  options?: [string, string][];
  wide?: boolean;
  req?: boolean;
  hint?: string;
  dir?: "ltr";
};
export type RegisterCfg = {
  kind: ItemKind;
  title: string;
  anchor: string;
  law?: string;
  intro?: React.ReactNode;
  addLabel: string;
  fields: FieldDef[];
  empty: string;
  defaults?: Partial<ArbItem>;
  row: (it: ArbItem) => React.ReactNode;
  actions?: (it: ArbItem) => React.ReactNode;
  sort?: (a: ArbItem, b: ArbItem) => number;
  extra?: React.ReactNode; // shown under the list (buttons, totals)
};

export const panel = "scroll-mt-24 rounded-2xl border border-line bg-white p-5";
export const btn = "rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-background";
export const chip = (ok: boolean) => `rounded-md px-1.5 py-0.5 text-xs ${ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`;

const get = (it: Partial<ArbItem> | null, k: string): unknown => {
  if (!it) return undefined;
  if (k.startsWith("data.")) return (it.data ?? {})[k.slice(5)];
  return (it as Record<string, unknown>)[k];
};

export default function Register({ cfg, items, caseId, canWrite }: { cfg: RegisterCfg; items: ArbItem[]; caseId: string; canWrite: boolean }) {
  const [edit, setEdit] = useState<ArbItem | "new" | null>(null);
  const list = items.filter((i) => i.kind === cfg.kind).sort(cfg.sort ?? ((a, b) => (a.d1 ?? a.created_at).localeCompare(b.d1 ?? b.created_at)));
  return (
    <section id={cfg.anchor} className={panel}>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">{cfg.title}</h2>
        {cfg.law && <span className="text-xs text-muted">{cfg.law}</span>}
        <span className="flex-1" />
        {canWrite && (
          <button onClick={() => setEdit("new")} className={btn}>
            + {cfg.addLabel}
          </button>
        )}
      </div>
      {cfg.intro && <div className="mb-3 text-sm leading-6 text-muted">{cfg.intro}</div>}
      {!list.length ? (
        <p className="text-sm text-muted">{cfg.empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((it) => (
            <li key={it.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5 text-sm">
              <div className="min-w-56 flex-1">{cfg.row(it)}</div>
              <div className="flex flex-wrap items-center gap-2">
                {cfg.actions?.(it)}
                {canWrite && (
                  <button onClick={() => setEdit(it)} aria-label="تعديل" className="text-muted hover:text-brand">
                    ✎
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {cfg.extra}
      {edit && <ItemModal cfg={cfg} it={edit === "new" ? null : edit} caseId={caseId} onClose={() => setEdit(null)} />}
    </section>
  );
}

export function ItemModal({ cfg, it, caseId, onClose }: { cfg: RegisterCfg; it: ArbItem | null; caseId: string; onClose: () => void }) {
  const [res, setRes] = useState<Res>(null);
  const [pending, start] = useTransition();
  const init = it ?? (cfg.defaults as ArbItem | undefined) ?? null;
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const item: Partial<ArbItem> & { kind: ItemKind } = { kind: cfg.kind, id: it?.id, data: { ...(it?.data ?? cfg.defaults?.data ?? {}) } };
    for (const d of cfg.fields) {
      const v = d.type === "check" ? f.get(d.k) === "on" : String(f.get(d.k) ?? "").trim();
      if (d.req && !v) return setRes({ ok: false, text: `اكتب «${d.label}».` });
      if (d.k.startsWith("data.")) item.data![d.k.slice(5)] = v === "" ? null : v;
      else (item as Record<string, unknown>)[d.k] = v === "" ? null : v;
    }
    start(async () => {
      const r = await saveItem(caseId, item);
      setRes(r);
      if (r?.ok) onClose();
    });
  }
  return (
    <Modal title={`${it ? "تعديل" : "إضافة"}: ${cfg.addLabel}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {cfg.fields.map((d) => {
          const v = get(init, d.k);
          const common = { name: d.k, className: inputCls, dir: d.dir };
          return d.type === "check" ? (
            <label key={d.k} className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name={d.k} defaultChecked={!!v} className="size-4 accent-[var(--brand)]" />
              {d.label}
              {d.hint && <span className="text-xs text-muted">— {d.hint}</span>}
            </label>
          ) : (
            <Field key={d.k} label={d.label + (d.req ? " *" : "")} wide={d.wide || d.type === "textarea"}>
              {d.type === "textarea" ? (
                <textarea {...common} rows={4} defaultValue={(v as string) ?? ""} className={inputCls + " leading-7"} />
              ) : d.type === "select" ? (
                <select {...common} defaultValue={(v as string) ?? d.options?.[0]?.[0] ?? ""}>
                  {d.options?.map(([val, l]) => (
                    <option key={val} value={val}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : (
                <input {...common} type={d.type === "date" ? "date" : "text"} inputMode={d.type === "number" ? "decimal" : undefined} defaultValue={(v as string) ?? ""} />
              )}
              {d.hint && <span className="mt-1 block text-xs text-muted">{d.hint}</span>}
            </Field>
          );
        })}
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={pending} className="rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            حفظ
          </button>
          <Msg res={res} />
          <span className="flex-1" />
          {it && (
            <Confirm2
              label="حذف"
              confirmLabel="تأكيد الحذف"
              onConfirm={() =>
                start(async () => {
                  await deleteItem(caseId, it.id, it.kind);
                  onClose();
                })
              }
            />
          )}
        </div>
      </form>
    </Modal>
  );
}

// a one-click record: «sent to all parties today by e-mail», «copy sent to the other party»…
export function QuickButton({ label, done, onClick, title }: { label: string; done?: boolean; onClick: () => Promise<unknown>; title?: string }) {
  const [pending, start] = useTransition();
  if (done) return <span className={chip(true)}>✓ {label.replace(/^سجّل: /, "")}</span>;
  return (
    <button type="button" title={title} disabled={pending} onClick={() => start(async () => { await onClick(); })} className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs text-amber-900 hover:border-brand disabled:opacity-60">
      {pending ? "لحظة…" : label}
    </button>
  );
}
