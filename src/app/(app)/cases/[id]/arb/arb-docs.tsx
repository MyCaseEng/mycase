"use client";
// The arbitrator's documents: each opens in the preview, filled from the file, editable before the Word file is made.
import { useState } from "react";
import type { Case, Ev, Party } from "@/lib/cases";
import { refText, showRef, type Ref } from "@/lib/refs";
import type { OfficeInfo } from "@/lib/docs";
import { arbForm, type ArbDocOpts } from "@/lib/arb-forms";
import { hearingsOf, itemsOf, POST_KIND, SIDE, type ArbCase, type ArbItem } from "@/lib/arb";
import DocEditor, { type EditorJob } from "../../doc-editor";
import { logDoc } from "../../doc-actions";
import { issueRef } from "../../../refs/actions";
import { fmtD, normRole } from "@/lib/format";
import { Field, Modal, inputCls } from "@/components/ui";
import { panel } from "./register";

type Need = "party" | "ev" | "order" | "advance" | "expert" | "post" | "text" | "disclosure";
export type ArbDoc = { kind: string; label: string; cat: string; needs: Need[]; evTypes?: string[]; hint: string };
export const ARB_DOCS: ArbDoc[] = [
  { kind: "arb_accept", label: "قبول المهمة والإفصاح", cat: "إقرار قبول المهمة والإفصاح", needs: ["party", "disclosure"], hint: "المادة 11(3)" },
  { kind: "arb_notice", label: "إخطار الأطراف", cat: "إخطار الأطراف", needs: ["party", "text"], hint: "تشكيل الهيئة أو أي إخطار" },
  { kind: "arb_invite", label: "دعوة لاجتماع تمهيدي", cat: "دعوة لاجتماع تمهيدي", needs: ["party", "ev"], evTypes: ["اجتماع تمهيدي"], hint: "مع جدول الأعمال" },
  { kind: "arb_prelim", label: "محضر الاجتماع التمهيدي", cat: "محضر اجتماع تمهيدي", needs: ["ev"], evTypes: ["اجتماع تمهيدي"], hint: "المادة 24(4)" },
  { kind: "arb_order", label: "أمر إجرائي", cat: "أمر إجرائي", needs: ["order"], hint: "مع الجدول الزمني" },
  { kind: "arb_tor", label: "وثيقة المهمة", cat: "وثيقة المهمة", needs: [], hint: "الأطراف والهيئة والاتفاق والمسائل" },
  { kind: "arb_hearing", label: "إخطار بموعد جلسة", cat: "إخطار بموعد جلسة", needs: ["party", "ev"], evTypes: ["جلسة استماع", "معاينة"], hint: "المادة 24(3)" },
  { kind: "arb_minutes", label: "محضر جلسة", cat: "محضر جلسة تحكيم", needs: ["ev"], evTypes: ["جلسة استماع", "معاينة"], hint: "المادة 24(4)" },
  { kind: "arb_advance", label: "طلب مقدّم الأتعاب", cat: "طلب مقدم الأتعاب", needs: ["advance"], hint: "لكل طرف" },
  { kind: "arb_expert", label: "قرار تعيين خبير", cat: "قرار تعيين خبير", needs: ["expert"], hint: "المادة 26" },
  { kind: "arb_close", label: "قرار إقفال باب المرافعة", cat: "قرار إقفال باب المرافعة", needs: [], hint: "يبدأ منه حساب مهلة الحكم" },
  { kind: "arb_award", label: "حكم التحكيم", cat: "حكم تحكيم", needs: [], hint: "بكل بيانات المادة 31" },
  { kind: "arb_award_notice", label: "تسليم نسخة الحكم", cat: "إخطار بالحكم", needs: ["party"], hint: "المادة 31(8)" },
  { kind: "arb_correction", label: "قرار تصحيح أو تفسير", cat: "قرار تصحيح أو تفسير", needs: ["post"], hint: "المادة 32" },
];

export type DocRequest = { kind: string; preset?: { party?: string; ev?: string; order?: string; advance?: string; expert?: string; post?: string } };

export default function ArbDocs({ c, a, items, refs, prefix, office, canWrite, req, setReq }: { c: Case; a: ArbCase; items: ArbItem[]; refs: Ref[]; prefix: string; office: OfficeInfo; canWrite: boolean; req: DocRequest | null; setReq: (r: DocRequest | null) => void }) {
  const [job, setJob] = useState<EditorJob | null>(null);
  const issued = (cat: string) => refs.filter((r) => r.category === cat && r.status === "فعال");
  return (
    <section id="docs" className={panel}>
      <h2 className="mb-1 font-semibold">مستندات ونماذج المحكّم</h2>
      <p className="mb-3 text-sm text-muted">كل نموذج يُملأ من بيانات الملف، وتعاينه وتعدّل أي فقرة فيه قبل تنزيله بصيغة Word، ويصدر له رقم مرجعي.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ARB_DOCS.map((d) => {
          const done = issued(d.cat);
          return (
            <button key={d.kind} onClick={() => setReq({ kind: d.kind })} className="rounded-xl border border-line p-3 text-right transition hover:border-brand">
              <div className="text-sm font-semibold">{d.label}</div>
              <div className="text-xs text-muted">{d.hint}</div>
              {done.length > 0 && <div className="mt-1 text-xs text-brand">{done.length === 1 ? showRef(refText(done[0], prefix)) : `صدر ${done.length} مستندات`}</div>}
            </button>
          );
        })}
      </div>
      {req && <Chooser c={c} a={a} items={items} office={office} req={req} canWrite={canWrite} onClose={() => setReq(null)} onOpen={(j) => { setReq(null); setJob(j); }} />}
      {job && <DocEditor job={job} onClose={() => setJob(null)} />}
    </section>
  );
}

function Chooser({ c, a, items, office, req, canWrite, onClose, onOpen }: { c: Case; a: ArbCase; items: ArbItem[]; office: OfficeInfo; req: DocRequest; canWrite: boolean; onClose: () => void; onOpen: (j: EditorJob) => void }) {
  const d = ARB_DOCS.find((x) => x.kind === req.kind)!;
  const parties = c.parties.filter((p) => p.side !== 3);
  const evs = hearingsOf(c).filter((e) => !d.evTypes || d.evTypes.includes(e.type)).sort((p, q) => p.date.localeCompare(q.date));
  const pick = <T extends { id: string }>(xs: T[], id?: string) => (id ? xs.find((x) => x.id === id) : xs.at(-1));
  const [party, setParty] = useState(req.preset?.party ?? "all");
  const [ev, setEv] = useState(req.preset?.ev ?? pick(evs)?.id ?? "");
  const orders = itemsOf(items, "order"), advances = itemsOf(items, "advance"), experts = itemsOf(items, "expert"), posts = itemsOf(items, "post");
  const [order, setOrder] = useState(req.preset?.order ?? pick(orders)?.id ?? "");
  const [adv, setAdv] = useState(req.preset?.advance ?? pick(advances)?.id ?? "");
  const [ex, setEx] = useState(req.preset?.expert ?? pick(experts)?.id ?? "");
  const [post, setPost] = useState(req.preset?.post ?? pick(posts)?.id ?? "");
  const [subject, setSubject] = useState(a.constituted_at ? "تشكيل هيئة التحكيم" : "");
  const [body, setBody] = useState(
    a.constituted_at
      ? `نُخطركم بتشكيل هيئة التحكيم بتاريخ ${fmtD(a.constituted_at)}${itemsOf(items, "member").length ? " من: " + itemsOf(items, "member").map((m) => m.title).join("، ") : ""}.\nولكل طرف أن يطلب رد أي محكّم كتابةً مع بيان الأسباب خلال خمسة عشر يوماً من علمه بتشكيل الهيئة أو بالظروف المبررة للرد (المادة 13(1)).`
      : ""
  );
  const [disc, setDisc] = useState(a.disclosure_note ?? "");
  const needs = new Set(d.needs);
  const missing =
    (needs.has("ev") && !evs.length && "أضف الموعد أولاً من «الجلسات والاجتماعات».") ||
    (needs.has("order") && !orders.length && "أضف الأمر الإجرائي أولاً من «الأوامر الإجرائية».") ||
    (needs.has("advance") && !advances.length && "أضف طلب مقدّم الأتعاب أولاً من «مقدّم الأتعاب».") ||
    (needs.has("expert") && !experts.length && "أضف الخبير أولاً من «خبراء الهيئة».") ||
    "";
  function go() {
    const p: Party | null = party === "all" ? null : parties.find((x) => x.id === party) ?? null;
    // only what this document is about (a hearing for the minutes, an order for the order…)
    const evObj: Ev | undefined = needs.has("ev") ? evs.find((x) => x.id === ev) : undefined;
    const opts: ArbDocOpts = {
      party: p,
      ev: evObj,
      order: needs.has("order") ? orders.find((x) => x.id === order) : undefined,
      advance: needs.has("advance") ? advances.find((x) => x.id === adv) : undefined,
      expert: needs.has("expert") ? experts.find((x) => x.id === ex) : undefined,
      post: needs.has("post") ? posts.find((x) => x.id === post) : undefined,
      subject,
      body: body.split("\n").map((x) => x.trim()).filter(Boolean),
      disclosure: disc.split("\n").map((x) => x.trim()).filter(Boolean),
    };
    const who = p ? " — " + p.name : party === "all" && needs.has("party") ? " — كل الأطراف" : "";
    const about = evObj ? ` ${evObj.type} ${fmtD(evObj.date)}` : opts.order ? ` رقم ${opts.order.data.no ?? ""}` : "";
    onOpen({
      title: d.label + about + who,
      sub: `${c.case_no ? "التحكيم رقم " + c.case_no : "التحكيم"} · ${d.hint}`,
      fileName: `${d.label}${about}${p ? " " + p.name.split(" ").slice(0, 3).join(" ") : ""} ${c.case_no ?? ""}`,
      kind: d.kind,
      src: null,
      country: office.country,
      standardOnly: true,
      build: (ref) => arbForm(d.kind, { c, a, items, office }, ref, opts),
      refLabel: d.cat,
      issue: canWrite ? () => issueRef(c.id, d.cat, d.label + about + who, evObj?.id ?? null) : undefined,
      log: (ref) => logDoc(c.id, `أنشأ ${d.label} (Word)`, (ref ? ref + " · " : "") + (about || who || d.label)),
    });
  }
  return (
    <Modal title={d.label} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        {needs.has("party") && (
          <Field label="المخاطَب" wide>
            <select value={party} onChange={(e) => setParty(e.target.value)} className={inputCls}>
              <option value="all">كل الأطراف (خطاب واحد)</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {normRole(p.role)}: {p.name}
                  {p.lawyer ? ` (عبر وكيله ${p.lawyer})` : ""}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-muted">لا يُرسل خطاب لطرف دون الآخر إلا لسبب: المساواة بين الطرفين (المادة 18). أصدر نسخة لكل طرف، أو خطاباً واحداً للجميع.</span>
          </Field>
        )}
        {needs.has("ev") && evs.length > 0 && (
          <Field label="الموعد" wide>
            <select value={ev} onChange={(e) => setEv(e.target.value)} className={inputCls}>
              {evs.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.type} — {fmtD(e.date)}
                  {e.time ? " " + e.time.slice(0, 5) : ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        {needs.has("order") && orders.length > 0 && (
          <Field label="الأمر الإجرائي" wide>
            <select value={order} onChange={(e) => setOrder(e.target.value)} className={inputCls}>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  رقم {String(o.data.no ?? "")} — {o.title ?? ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        {needs.has("advance") && advances.length > 0 && (
          <Field label="الطلب" wide>
            <select value={adv} onChange={(e) => setAdv(e.target.value)} className={inputCls}>
              {advances.map((o) => (
                <option key={o.id} value={o.id}>
                  {SIDE[o.party ?? ""] ?? "طرف"} — {String(o.data.amount ?? "")}
                </option>
              ))}
            </select>
          </Field>
        )}
        {needs.has("expert") && experts.length > 0 && (
          <Field label="الخبير" wide>
            <select value={ex} onChange={(e) => setEx(e.target.value)} className={inputCls}>
              {experts.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </select>
          </Field>
        )}
        {needs.has("post") && (
          <Field label="الطلب" wide>
            <select value={post} onChange={(e) => setPost(e.target.value)} className={inputCls}>
              <option value="">من تلقاء الهيئة (تصحيح خطأ مادي — المادة 32(2))</option>
              {posts.filter((o) => ["correction", "interpretation", "additional"].includes(o.title ?? "")).map((o) => (
                <option key={o.id} value={o.id}>
                  {POST_KIND[o.title ?? ""]?.split(" — ")[0]} — {SIDE[o.party ?? ""] ?? ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        {needs.has("text") && (
          <>
            <Field label="موضوع الإخطار" wide>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="مثال: تشكيل هيئة التحكيم" className={inputCls} />
            </Field>
            <Field label="نص الإخطار (فقرة في كل سطر)" wide>
              <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} className={inputCls + " leading-7"} />
            </Field>
          </>
        )}
        {needs.has("disclosure") && (
          <Field label="الإفصاح (ظرف في كل سطر؛ اتركه فارغاً إن لم يوجد ما يُفصح عنه)" wide>
            <textarea rows={4} value={disc} onChange={(e) => setDisc(e.target.value)} placeholder="مثال: سبق أن عُيّنت خبيراً في دعوى كان المحتكم طرفاً فيها سنة 2024." className={inputCls + " leading-7"} />
          </Field>
        )}
      </div>
      {missing ? <p className="mt-3 text-sm text-amber-800">{missing}</p> : null}
      <button disabled={!!missing} onClick={go} className="mt-4 rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-50">
        معاينة وتعديل ←
      </button>
    </Modal>
  );
}
