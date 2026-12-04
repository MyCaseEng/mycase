"use client";
// An arbitration file: the stages, the alerts, the data, the tribunal, the registers, the documents and the award.
import { useState, useTransition } from "react";
import Link from "next/link";
import type { Case, Ev, Member, Note, Party } from "@/lib/cases";
import type { Ref } from "@/lib/refs";
import { ARB_OFFICE_PLACE, sideLabel, type OfficeInfo } from "@/lib/docs";
import { arbSignRole } from "@/lib/arb-forms";
import {
  APPOINTED_BY, ARB_CATS, ARB_EVENT_TYPES, AWARD_KIND, MEMBER_ROLE, MY_ROLE, NOTICE_METHOD, POST_KIND, SIDE,
  addDays, annulmentEnd, arbAlerts, awardChecks, awardDeadline, checkOk, coversAll, currentStage, findConflicts, hearingsOf, itemsOf, noticeFor,
  openSuspension, pendingChallenge, secretaryTasks, stages, type ArbAlert, type ArbCase, type ArbItem, type ConflictHit,
} from "@/lib/arb";
import { fmtD, dayDiff, days, normRole, todayStr } from "@/lib/format";
import { Field, Modal, Msg, inputCls } from "@/components/ui";
import Confirm2 from "@/components/confirm2";
import ArchivePanel from "../archive";
import { SideCard, PartyModal, TeamPanel, NotesPanel } from "../view";
import { SourceFileLink } from "../update-pdf";
import EventMail from "../event-mail";
import { saveEvent, deleteEvent, trashCase, type Res as CaseRes } from "../../actions";
import { saveArb, saveArbForm, saveItem, conflictCheck, type Res } from "../../arb-actions";
import Register, { QuickButton, btn, chip, panel, type RegisterCfg } from "./register";
import ArbDocs, { type DocRequest } from "./arb-docs";

type P = { c: Case; a: ArbCase; items: ArbItem[]; members: Member[]; notes: Note[]; refs: Ref[]; prefix: string; office: OfficeInfo; canWrite: boolean; canAssign: boolean; isExpert: boolean; allCases: Case[] };

const sideOpts: [string, string][] = [["claimant", "المحتكم"], ["respondent", "المحتكم ضده"], ["both", "الطرفان"], ["tribunal", "هيئة التحكيم"]];
const d = (v?: string | null) => (v ? fmtD(v) : "—");

export default function ArbView(p: P) {
  const { c, a, items, refs, canWrite } = p;
  const [docReq, setDocReq] = useState<DocRequest | null>(null);
  const refCats = refs.filter((r) => r.status === "فعال").flatMap((r) => [r.category, ...(r.event_id && /محضر/.test(r.category) ? [`محضر:${r.event_id}`] : [])]);
  const st = stages(c, a, items, refCats);
  const cur = currentStage(st);
  const alerts = arbAlerts(c, a, items, refCats).sort((x, y) => (x.level === y.level ? 0 : x.level === "red" ? -1 : 1));
  const dl = awardDeadline(a, items);
  const doc = (kind: string, preset?: DocRequest["preset"]) => {
    setDocReq({ kind, preset });
    setTimeout(() => document.getElementById("docs")?.scrollIntoView({ behavior: "smooth" }), 50);
  };
  // one-click notice to every party, today, by e-mail: the record that protects the award (Art. 33(2)(b))
  const notifyAll = (about: string, title: string) => saveItem(c.id, { kind: "notice", title, party: "both", d1: todayStr(), data: { about, method: "البريد الإلكتروني" } });

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/cases" className="text-sm text-muted hover:text-brand">
        → ملفات التحكيم
      </Link>

      <Header {...p} dl={dl} />
      <StageBar st={st} cur={cur.key} />
      {alerts.length > 0 && <AlertList alerts={alerts} />}

      <DataPanel {...p} />
      <AcceptPanel {...p} doc={doc} />
      <TribunalPanel {...p} doc={doc} />
      <PartiesPanel c={c} canWrite={canWrite} />
      <EventsPanel c={c} a={a} office={p.office} items={items} refCats={refCats} canWrite={canWrite} doc={doc} notifyAll={notifyAll} />
      <Register cfg={stepsCfg(a)} items={items} caseId={c.id} canWrite={canWrite} />
      <Register cfg={subsCfg(c.id)} items={items} caseId={c.id} canWrite={canWrite} />
      <Register cfg={ordersCfg(items, doc, notifyAll)} items={items} caseId={c.id} canWrite={canWrite} />
      <Register cfg={noticesCfg(c, items)} items={items} caseId={c.id} canWrite={canWrite} />
      <Register cfg={expertsCfg(c.id, doc)} items={items} caseId={c.id} canWrite={canWrite} />
      <Register cfg={advancesCfg(a, doc)} items={items} caseId={c.id} canWrite={canWrite} />
      <ArbDocs c={c} a={a} items={items} refs={refs} prefix={p.prefix} office={p.office} canWrite={canWrite} req={docReq} setReq={setDocReq} />
      <AwardPanel {...p} dl={dl} doc={doc} />
      <PostPanel {...p} doc={doc} />
      <TasksPanel c={c} a={a} items={items} refCats={refCats} canWrite={canWrite} />
      <ArchivePanel c={c} refs={refs} members={p.members} prefix={p.prefix} canWrite={canWrite} cats={ARB_CATS} title="أرشيف ملف التحكيم" />
      <TeamPanel c={c} members={p.members} canWrite={p.canAssign} arb={{ secretary: a.secretary_name, save: (name) => saveArb(c.id, { secretary_name: name, secretary_consent_at: null }, "تعيين أمين سر الهيئة") }} />
      <NotesPanel c={c} notes={p.notes} members={p.members} canWrite={canWrite} />
      {p.isExpert && (
        <section className={panel}>
          <h2 className="mb-3 font-semibold">إجراءات الملف</h2>
          <form action={trashCase.bind(null, c.id)} id="trash" />
          <Confirm2 label="حذف ملف التحكيم" confirmLabel="تأكيد الحذف" onConfirm={() => (document.getElementById("trash") as HTMLFormElement).requestSubmit()} />
        </section>
      )}
    </div>
  );
}

/* ---------------- header, stages, alerts ---------------- */
function Header({ c, a, dl }: P & { dl: ReturnType<typeof awardDeadline> }) {
  const p1 = c.parties.filter((x) => x.side === 1).map((x) => x.name).join("، ");
  const p2 = c.parties.filter((x) => x.side === 2).map((x) => x.name).join("، ");
  const left = dl.date ? dayDiff(dl.date) : null;
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-64 flex-1">
          <div className="text-xs text-muted">{a.arb_type === "institutional" ? `تحكيم مؤسسي — ${a.institution ?? ""}${a.inst_case_no ? " · رقم المركز " + a.inst_case_no : ""}` : "تحكيم حر"}</div>
          <h1 className="mt-1 text-2xl font-bold">التحكيم رقم {c.case_no ?? "—"}</h1>
          <p className="mt-1 text-sm">
            <b>{p1 || "—"}</b> <span className="text-muted">ضد</span> <b>{p2 || "—"}</b>
          </p>
          <p className="mt-1 text-sm text-muted">
            صفتك: {MY_ROLE[a.my_role]} · الهيئة: {a.tribunal_size === 1 ? "محكّم منفرد" : `${a.tribunal_size} محكّمين`}
            {a.seat ? ` · المقر: ${a.seat}` : ""}
          </p>
        </div>
        <div className={`min-w-56 rounded-xl border p-3 text-center ${a.award_date ? "border-emerald-200 bg-emerald-50" : left != null && left <= 5 ? "border-red-200 bg-red-50" : "border-line bg-background"}`}>
          <div className="text-xs text-muted">{a.award_date ? "صدر الحكم" : "مهلة إصدار الحكم"}</div>
          <div className="mt-1 text-xl font-bold tabular-nums">{a.award_date ? fmtD(a.award_date) : dl.date ? fmtD(dl.date) : "لم تبدأ بعد"}</div>
          {!a.award_date && left != null && <div className={`text-sm ${left < 0 ? "font-semibold text-red-700" : "text-muted"}`}>{left < 0 ? `انقضت منذ ${days(left)}` : left === 0 ? "تنتهي اليوم" : `باقٍ ${days(left)}`}</div>}
          <div className="mt-1 text-[11px] leading-4 text-muted">{a.award_date ? AWARD_KIND[a.award_kind ?? "final"] : dl.basis}</div>
        </div>
      </div>
    </section>
  );
}

function StageBar({ st, cur }: { st: ReturnType<typeof stages>; cur: string }) {
  return (
    <section className={panel}>
      <h2 className="mb-3 font-semibold">مراحل التحكيم</h2>
      <ol className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {st.map((s, i) => (
          <li key={s.key} className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-sm ${s.key === cur ? "border-brand bg-brand-soft" : s.done ? "border-emerald-200 bg-emerald-50/60" : "border-line"}`}>
            <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${s.done ? "bg-emerald-600 text-white" : s.key === cur ? "bg-brand text-white" : "bg-background text-muted"}`}>{s.done ? "✓" : i + 1}</span>
            <span>
              <span className={s.key === cur ? "font-semibold" : ""}>{s.label}</span>
              {s.law && <span className="block text-[11px] text-muted">{s.law}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function AlertList({ alerts }: { alerts: ArbAlert[] }) {
  return (
    <section className="space-y-1.5">
      {alerts.map((x) => (
        <a key={x.key} href={x.anchor ? `#${x.anchor}` : undefined} className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm ${x.level === "red" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"}`}>
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${x.level === "red" ? "bg-red-600" : "bg-amber-500"}`} />
          <span className={`rounded-md px-1.5 text-xs ${x.level === "red" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>{x.kind}</span>
          <span className="min-w-40 flex-1">{x.text}</span>
        </a>
      ))}
    </section>
  );
}

/* ---------------- the file's data ---------------- */
function DataPanel({ c, a, canWrite }: P) {
  const [edit, setEdit] = useState(false);
  const row = (l: string, v: React.ReactNode) => (
    <div className="flex gap-2 py-1 text-sm">
      <span className="w-40 shrink-0 text-muted">{l}</span>
      <span className="flex-1">{v || "—"}</span>
    </div>
  );
  return (
    <section id="data" className={panel}>
      <div className="mb-2 flex items-center gap-3">
        <h2 className="flex-1 font-semibold">بيانات التحكيم</h2>
        {c.source_file && <SourceFileLink caseId={c.id} />}
        {canWrite && (
          <button onClick={() => setEdit(true)} className="rounded-lg bg-ink px-4 py-1.5 text-sm font-semibold text-white hover:bg-ink-hover">
            ✎ تعديل البيانات
          </button>
        )}
      </div>
      <div className="grid gap-x-8 md:grid-cols-2">
        <div>
          {row("بدء الإجراءات", a.request_date ? `${fmtD(a.request_date)} (تسلّم المحتكم ضده الطلب — المادة 21)` : null)}
          {row("موضوع النزاع", a.subject ?? c.mission)}
          {row("قيمة المطالبة", a.claim_amount != null ? `${Number(a.claim_amount).toLocaleString("en-US")} ${a.currency ?? ""}` : null)}
          {row("مقر التحكيم", a.seat)}
          {row("اللغة", a.language)}
          {row("القانون الواجب التطبيق", a.law)}
          {row("القواعد الإجرائية", a.rules)}
          {row("التفويض بالصلح", a.amiable ? "نعم، بتفويض صريح (المادة 28(3))" : "لا")}
        </div>
        <div>
          {row("مستند اتفاق التحكيم", [a.agreement_ref, a.agreement_date ? fmtD(a.agreement_date) : ""].filter(Boolean).join(" — "))}
          <div className="py-1 text-sm">
            <span className="text-muted">نص اتفاق التحكيم</span>
            <p className={`mt-1 whitespace-pre-wrap rounded-lg p-2 leading-6 ${a.agreement_text ? "bg-background" : "bg-amber-50 text-amber-900"}`}>{a.agreement_text || "لم يُحفظ بعد. يُشترط أن يكون مكتوباً (المادة 7(3))، ويُرفق بالحكم."}</p>
          </div>
          {row("أمين السر", a.secretary_name ? `${a.secretary_name}${a.secretary_consent_at ? " — وافق الأطراف " + fmtD(a.secretary_consent_at) : " — لم تُسجَّل موافقة الأطراف"}` : null)}
          {row("وثيقة المهمة", a.tor_signed_at ? `وُقّعت ${fmtD(a.tor_signed_at)}` : null)}
        </div>
      </div>
      {edit && <EditArbModal c={c} a={a} onClose={() => setEdit(false)} />}
    </section>
  );
}

function EditArbModal({ c, a, onClose }: { c: Case; a: ArbCase; onClose: () => void }) {
  const [res, setRes] = useState<Res>(null);
  const [pending, start] = useTransition();
  const [type, setType] = useState(a.arb_type);
  return (
    <Modal title="تعديل بيانات التحكيم" onClose={onClose} width="max-w-3xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          start(async () => {
            const r = await saveArbForm(c.id, null, f);
            setRes(r);
            if (r?.ok) onClose();
          });
        }}
        className="grid gap-3 sm:grid-cols-2"
      >
        <ArbFields a={a} type={type} setType={setType} />
        <input type="hidden" name="amiable_box" value="1" />
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={pending} className="rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            حفظ
          </button>
          <Msg res={res} />
        </div>
      </form>
    </Modal>
  );
}

// shared with the «new arbitration» form
export function ArbFields({ a, type, setType, creating }: { a?: Partial<ArbCase>; type: string; setType: (v: "adhoc" | "institutional") => void; creating?: boolean }) {
  return (
    <>
      <Field label="نوع التحكيم">
        <select name="arb_type" value={type} onChange={(e) => setType(e.target.value as "adhoc" | "institutional")} className={inputCls}>
          <option value="adhoc">تحكيم حر (يتفق عليه الأطراف مباشرة)</option>
          <option value="institutional">تحكيم مؤسسي (عبر مركز تحكيم)</option>
        </select>
      </Field>
      {type === "institutional" ? (
        <>
          <Field label="مركز التحكيم *">
            <input name="institution" defaultValue={a?.institution ?? ""} list="centers" className={inputCls} />
            <datalist id="centers">
              <option value="مركز قطر الدولي للتوفيق والتحكيم" />
              <option value="غرفة التجارة الدولية (ICC)" />
            </datalist>
          </Field>
          <Field label="رقم القضية لدى المركز">
            <input name="inst_case_no" defaultValue={a?.inst_case_no ?? ""} className={inputCls} />
          </Field>
        </>
      ) : (
        <Field label="جهة التعيين والمساعدة المتفق عليها (إن وُجدت)">
          <input name="institution" defaultValue={a?.institution ?? ""} placeholder="وإلا فالمحكمة المختصة (المادة 6)" className={inputCls} />
        </Field>
      )}
      <Field label="القواعد الإجرائية">
        <input name="rules" defaultValue={a?.rules ?? ""} placeholder={type === "institutional" ? "قواعد المركز" : "ما يتفق عليه الأطراف، وإلا ما تراه الهيئة (المادة 19)"} className={inputCls} />
      </Field>
      <Field label="عدد المحكّمين">
        <select name="tribunal_size" defaultValue={String(a?.tribunal_size ?? 1)} className={inputCls}>
          <option value="1">محكّم منفرد</option>
          <option value="3">ثلاثة محكّمين</option>
          <option value="5">خمسة محكّمين</option>
        </select>
        <span className="mt-1 block text-xs text-muted">عند عدم الاتفاق يكونون ثلاثة، والعدد الزوجي يبطل التحكيم (المادة 10).</span>
      </Field>
      <Field label="صفتك في هذا التحكيم">
        <select name="my_role" defaultValue={a?.my_role ?? "sole"} className={inputCls}>
          {Object.entries(MY_ROLE).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="تاريخ تسلّم المحتكم ضده طلب التحكيم">
        <input type="date" name="request_date" defaultValue={a?.request_date ?? ""} className={inputCls} />
        <span className="mt-1 block text-xs text-muted">منه تبدأ إجراءات التحكيم ما لم يتفق الأطراف على غير ذلك (المادة 21).</span>
      </Field>
      <Field label="مقر التحكيم">
        <input name="seat" defaultValue={a?.seat ?? ""} list="seats" placeholder="مثال: الدوحة، دولة قطر" className={inputCls} />
        <datalist id="seats">
          <option value="الدوحة، دولة قطر" />
        </datalist>
        <span className="mt-1 block text-xs text-muted">يُذكر في الحكم، ويُعدّ صادراً فيه (المادة 31(3)).</span>
      </Field>
      <Field label="لغة التحكيم">
        <input name="language" defaultValue={a?.language ?? ""} list="langs" placeholder="العربية ما لم يتفق الأطراف على غيرها" className={inputCls} />
        <datalist id="langs">
          <option value="العربية" />
          <option value="الإنجليزية" />
          <option value="العربية والإنجليزية" />
        </datalist>
      </Field>
      <Field label="القانون الواجب التطبيق على الموضوع">
        <input name="law" defaultValue={a?.law ?? ""} list="laws" placeholder="مثال: القانون القطري" className={inputCls} />
        <datalist id="laws">
          <option value="القانون القطري" />
        </datalist>
      </Field>
      <Field label="موضوع النزاع" wide>
        <input name="subject" defaultValue={a?.subject ?? ""} placeholder="مثال: مستحقات عقد مقاولة من الباطن لأعمال الواجهات" className={inputCls} />
      </Field>
      <Field label="قيمة المطالبة">
        <input name="claim_amount" inputMode="decimal" dir="ltr" defaultValue={a?.claim_amount ?? ""} className={inputCls + " text-right"} />
      </Field>
      <Field label="العملة">
        <input name="currency" defaultValue={a?.currency ?? ""} list="currencies" placeholder="مثال: ر.ق" className={inputCls} />
        <datalist id="currencies">
          {["ر.ق", "دولار أمريكي", "يورو", "ر.س", "د.إ"].map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      </Field>
      {creating && (
        <Field label="مهلة إصدار الحكم المتفق عليها (أيام)">
          <input name="award_term_days" type="number" min={1} defaultValue={a?.award_term_days ?? ""} placeholder="إن نصّ عليها الاتفاق أو قواعد المركز" className={inputCls} />
          <span className="mt-1 block text-xs text-muted">من بدء الإجراءات. إن تُركت فارغة فالمهلة شهر من إقفال باب المرافعة (المادة 31(5)).</span>
        </Field>
      )}
      <Field label="مستند اتفاق التحكيم">
        <input name="agreement_ref" defaultValue={a?.agreement_ref ?? ""} placeholder="مثال: البند 20 من عقد المقاولة المؤرخ…" className={inputCls} />
      </Field>
      {creating && a?.agreement_date && <input type="hidden" name="agreement_date" value={a.agreement_date} />}
      {!creating && (
        <Field label="تاريخ اتفاق التحكيم">
          <input type="date" name="agreement_date" defaultValue={a?.agreement_date ?? ""} className={inputCls} />
        </Field>
      )}
      <Field label="نص اتفاق التحكيم كما ورد" wide>
        <textarea name="agreement_text" rows={4} defaultValue={a?.agreement_text ?? ""} className={inputCls + " leading-7"} />
        <span className="mt-1 block text-xs text-muted">يجب أن يكون الاتفاق مكتوباً وإلا كان باطلاً (المادة 7(3))، ويُرفق بالحكم (المادة 31(3)) وبطلب التنفيذ (المادة 34(2)).</span>
      </Field>
      {!creating && (
        <>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="amiable" defaultChecked={!!a?.amiable} className="size-4 accent-[var(--brand)]" />
            فوّض الأطراف الهيئة صراحةً بالصلح (الفصل وفق قواعد العدالة والإنصاف — المادة 28(3))
          </label>
          <Field label="أمين سر الهيئة (إن عُيّن)">
            <input name="secretary_name" defaultValue={a?.secretary_name ?? ""} className={inputCls} />
            <span className="mt-1 block text-xs text-muted">إن كان من موظفي المكتب فاختره من «فريق الإدارة والتواصل»؛ واكتبه هنا إن كان من خارج المكتب.</span>
          </Field>
          <Field label="تاريخ موافقة الأطراف على أمين السر">
            <input type="date" name="secretary_consent_at" defaultValue={a?.secretary_consent_at ?? ""} className={inputCls} />
          </Field>
          <Field label="تاريخ توقيع وثيقة المهمة">
            <input type="date" name="tor_signed_at" defaultValue={a?.tor_signed_at ?? ""} className={inputCls} />
          </Field>
        </>
      )}
    </>
  );
}

/* ---------------- conflicts, acceptance, disclosure ---------------- */
function AcceptPanel({ c, a, canWrite, allCases, doc }: P & { doc: (k: string) => void }) {
  const [hits, setHits] = useState<ConflictHit[] | null>(null);
  const [pending, start] = useTransition();
  const names = c.parties.flatMap((x) => [x.name, x.lawyer ?? ""]).filter(Boolean);
  const local = findConflicts(names, allCases, c.id);
  return (
    <section id="accept" className={panel}>
      <h2 className="mb-1 font-semibold">فحص التعارض، والقبول، والإفصاح</h2>
      <p className="mb-3 text-sm text-muted">قبل القبول: يُفصح المحكّم كتابةً عن أي ظرف قد يثير شكوكاً حول استقلاله أو حياده، ويستمر هذا الواجب طوال الإجراءات (المادة 11(3)). ويجوز رد المحكّم لهذه الأسباب (المادة 12).</p>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-line p-3">
          <div className="mb-1 text-sm font-semibold">1. فحص التعارض</div>
          <p className="text-xs text-muted">يبحث في كل دعاوى المكتب، خبرةً وتحكيماً، عن أسماء الأطراف ومحاميهم.</p>
          <div className="mt-2 text-sm">
            {(hits ?? local).length ? (
              <ul className="space-y-1">
                {(hits ?? local).slice(0, 8).map((h, i) => (
                  <li key={i} className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
                    «{h.who}» {h.as} في {h.kind}:{" "}
                    <Link href={`/cases/${h.caseId}`} className="underline">
                      {h.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <span className={chip(true)}>لا تطابق في دعاوى المكتب</span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button disabled={pending} onClick={() => start(async () => setHits(await conflictCheck(names, c.id)))} className={btn}>
              إعادة الفحص
            </button>
            {canWrite &&
              (a.conflict_checked_at ? (
                <span className={chip(true)}>✓ وُثّق {fmtD(a.conflict_checked_at)}</span>
              ) : (
                <QuickButton label="توثيق: راجعت النتيجة" onClick={() => saveArb(c.id, { conflict_checked_at: todayStr(), conflict_note: (hits ?? local).map((h) => `${h.who} — ${h.label}`).join("؛ ") || "لا تطابق" }, "توثيق فحص التعارض")} />
              ))}
          </div>
        </div>
        <DateBox caseId={c.id} k="accepted_at" label="2. قبول المهمة كتابةً" v={a.accepted_at} canWrite={canWrite} hint="المادة 11(3): القبول يكون كتابةً." />
        <div className="rounded-xl border border-line p-3">
          <div className="mb-1 text-sm font-semibold">3. الإفصاح</div>
          <p className="text-xs text-muted">{a.disclosure_note ? a.disclosure_note : "لا شيء يُفصح عنه، ما لم تكتب غير ذلك في النموذج."}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button onClick={() => doc("arb_accept")} className={btn}>
              نموذج القبول والإفصاح
            </button>
            {canWrite && (a.disclosure_at ? <span className={chip(true)}>✓ أُرسل {fmtD(a.disclosure_at)}</span> : <QuickButton label="سجّل: أُرسل اليوم" onClick={() => saveArb(c.id, { disclosure_at: todayStr(), accepted_at: a.accepted_at ?? todayStr() }, "تسجيل إرسال القبول والإفصاح")} />)}
          </div>
        </div>
      </div>
    </section>
  );
}

function DateBox({ caseId, k, label, v, canWrite, hint }: { caseId: string; k: keyof ArbCase; label: string; v: string | null; canWrite: boolean; hint?: string }) {
  const [val, setVal] = useState(v ?? "");
  const [pending, start] = useTransition();
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="mb-1 text-sm font-semibold">{label}</div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <div className="mt-2 flex items-center gap-2">
        <input type="date" value={val} disabled={!canWrite} onChange={(e) => setVal(e.target.value)} className="rounded-lg border border-line px-2 py-1 text-sm" />
        {canWrite && val !== (v ?? "") && (
          <button disabled={pending} onClick={() => start(async () => { await saveArb(caseId, { [k]: val || null } as Partial<ArbCase>); })} className="rounded-lg bg-ink px-3 py-1 text-sm font-semibold text-white">
            حفظ
          </button>
        )}
        {v && val === v && <span className={chip(true)}>✓</span>}
      </div>
    </div>
  );
}

/* ---------------- the tribunal ---------------- */
function TribunalPanel({ c, a, items, canWrite, doc }: P & { doc: (k: string) => void }) {
  const members = itemsOf(items, "member");
  const cfg: RegisterCfg = {
    kind: "member",
    sort: (x, y) => ["chair", "sole", "co"].indexOf(x.party ?? "co") - ["chair", "sole", "co"].indexOf(y.party ?? "co") || (x.d1 ?? "").localeCompare(y.d1 ?? ""),
    title: "أعضاء هيئة التحكيم",
    anchor: "tribunal-members",
    addLabel: "محكّم",
    empty: a.tribunal_size === 1 ? "محكّم منفرد: سجّل بياناته هنا (الاسم والجنسية والصفة والعنوان) لتظهر في الحكم." : "لم يُسجَّل أي عضو بعد.",
    fields: [
      { k: "title", label: "الاسم", req: true },
      { k: "party", label: "الصفة في الهيئة", type: "select", options: Object.entries(MEMBER_ROLE) },
      { k: "data.appointed_by", label: "جهة التعيين", type: "select", options: Object.entries(APPOINTED_BY) },
      { k: "d1", label: "تاريخ التعيين", type: "date" },
      { k: "data.nationality", label: "الجنسية" },
      { k: "data.profession", label: "الصفة المهنية" },
      { k: "data.address", label: "العنوان", wide: true },
      { k: "data.email", label: "البريد الإلكتروني", dir: "ltr" },
      { k: "data.accepted_at", label: "تاريخ قبوله كتابةً", type: "date" },
      { k: "data.disclosed_at", label: "تاريخ إفصاحه", type: "date" },
      { k: "data.is_me", label: "هذا أنا (صاحب المكتب)", type: "check" },
    ],
    row: (m) => (
      <div>
        <b>{m.title}</b> <span className="text-muted">— {MEMBER_ROLE[m.party ?? ""] ?? "محكّم"}</span>
        <div className="text-xs text-muted">
          {[m.data.nationality, m.data.profession, m.data.appointed_by ? "عيّنه: " + (APPOINTED_BY[m.data.appointed_by as string] ?? "") : "", m.d1 ? "في " + fmtD(m.d1) : ""].filter(Boolean).join(" · ")}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          <span className={chip(!!m.data.accepted_at || !!m.data.is_me)}>{m.data.accepted_at ? "قَبِل " + fmtD(m.data.accepted_at as string) : m.data.is_me ? "أنت" : "القبول غير مسجّل"}</span>
          <span className={chip(!!m.data.disclosed_at || !!m.data.is_me)}>{m.data.disclosed_at ? "أفصح " + fmtD(m.data.disclosed_at as string) : m.data.is_me ? "إفصاحك في الأعلى" : "الإفصاح غير مسجّل"}</span>
        </div>
      </div>
    ),
  };
  const chCfg: RegisterCfg = {
    kind: "challenge",
    title: "متابعة طلبات رد المحكّمين",
    anchor: "challenges",
    law: "المادتان 12 و13",
    intro: "يقدّمه أحد الطرفين ضد محكّم، كتابةً مسبَّباً إلى الهيئة، خلال 15 يوماً من علمه بتشكيلها أو بأسباب الرد. هنا تسجّل الطلب الوارد إلى الهيئة ومآله. وتوقف الهيئة الإجراءات حتى يُفصل فيه (المادة 13).",
    addLabel: "متابعة طلب رد المحكّم",
    empty: "لا توجد طلبات رد.",
    fields: [
      { k: "title", label: "المحكّم المطلوب رده", req: true },
      { k: "party", label: "مقدّم الطلب", type: "select", options: sideOpts.slice(0, 2) },
      { k: "d1", label: "تاريخ تقديم الطلب", type: "date", req: true },
      { k: "data.reason", label: "الأسباب", type: "textarea" },
      { k: "data.by", label: "جهة الفصل", type: "select", options: [["tribunal", "تنحّى المحكّم أو وافق الطرف الآخر"], ["authority", "الجهة المتفق عليها"], ["court", "المحكمة المختصة"]] },
      { k: "done_at", label: "تاريخ الفصل", type: "date" },
      { k: "data.result", label: "النتيجة", type: "select", options: [["", "—"], ["rejected", "رُفض الطلب"], ["accepted", "قُبل الرد، ويُعيَّن بديل (المادة 15)"], ["recused", "تنحّى المحكّم"]] },
    ],
    row: (x) => (
      <div>
        رد <b>{x.title}</b> — من {SIDE[x.party ?? ""] ?? "طرف"} في {d(x.d1)}
        <span className={`ms-2 ${chip(!!x.done_at)}`}>{x.done_at ? `فُصل ${fmtD(x.done_at)}` : "منظور — الإجراءات موقوفة"}</span>
      </div>
    ),
  };
  return (
    <>
      <section id="tribunal" className={panel}>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="flex-1 font-semibold">تشكيل هيئة التحكيم</h2>
          <button onClick={() => doc("arb_notice")} className={btn}>
            إخطار الأطراف بالتشكيل
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-line p-3 text-sm">
            <div className="font-semibold">{a.tribunal_size === 1 ? "محكّم منفرد" : `${a.tribunal_size} محكّمين`}</div>
            <p className="mt-1 text-xs leading-5 text-muted">
              {a.tribunal_size === 1
                ? "إن لم يتفق الطرفان خلال 30 يوماً من طلب أحدهما، يُعيّنه المركز أو الجهة المتفق عليها أو المحكمة المختصة (المادة 11(5)(أ))."
                : "يعيّن كل طرف محكّماً، ويختار المحكّمان الثالث؛ ومن تأخر 30 يوماً يُعيَّن عنه (المادة 11(5)(ب))."}
            </p>
            <div className="mt-2">
              <span className={chip(members.length >= a.tribunal_size)}>
                المسجّل {members.length} من {a.tribunal_size}
              </span>
            </div>
          </div>
          <DateBox caseId={c.id} k="constituted_at" label="تاريخ اكتمال تشكيل الهيئة" v={a.constituted_at} canWrite={canWrite} hint="منه تبدأ مهلة طلب الرد (15 يوماً من العلم بالتشكيل)." />
          <div className="rounded-xl border border-line p-3 text-sm">
            <div className="font-semibold">الإخطار بالتشكيل</div>
            {coversAll(noticeFor(items, "constitution")) ? (
              <span className={`mt-2 inline-block ${chip(true)}`}>✓ أُخطر كل الأطراف</span>
            ) : canWrite ? (
              <div className="mt-2">
                <QuickButton label="سجّل: أُخطر الطرفان اليوم بالبريد" onClick={() => saveItem(c.id, { kind: "notice", title: "تشكيل هيئة التحكيم", party: "both", d1: todayStr(), data: { about: "constitution", method: "البريد الإلكتروني" } })} />
              </div>
            ) : (
              <span className={`mt-2 inline-block ${chip(false)}`}>لم يُسجَّل</span>
            )}
          </div>
        </div>
      </section>
      <Register cfg={cfg} items={items} caseId={c.id} canWrite={canWrite} />
      <Register cfg={chCfg} items={items} caseId={c.id} canWrite={canWrite} />
    </>
  );
}

/* ---------------- parties ---------------- */
function PartiesPanel({ c, canWrite }: { c: Case; canWrite: boolean }) {
  const [party, setParty] = useState<Party | "new" | null>(null);
  const side = (s: 1 | 2) => c.parties.filter((p) => p.side === s).sort((x, y) => x.sort - y.sort);
  return (
    <section id="parties" className={panel}>
      <div className="mb-3 flex items-center gap-3">
        <h2 className="flex-1 font-semibold">الأطراف ووكلاؤهم</h2>
        {canWrite && (
          <button onClick={() => setParty("new")} className={btn}>
            + طرف
          </button>
        )}
      </div>
      <p className="mb-3 text-xs text-muted">العنوان والبريد ضروريان: إليهما تُرسل الإخطارات وتُعد مستلَمة (المادة 4)، ويذكر الحكم أسماء الأطراف وعناوينهم (المادة 31(3)).</p>
      <div className="grid gap-3 md:grid-cols-2">
        <SideCard title="المحتكم" ps={side(1)} onEdit={setParty} canWrite={canWrite} />
        <SideCard title="المحتكم ضده" ps={side(2)} onEdit={setParty} canWrite={canWrite} />
      </div>
      {c.parties.filter((p) => p.side !== 3 && !p.address).length > 0 && (
        <p className="mt-2 text-xs text-amber-800">ينقص عنوان: {c.parties.filter((p) => p.side !== 3 && !p.address).map((p) => p.name).join("، ")}</p>
      )}
      {party && <PartyModal caseId={c.id} p={party === "new" ? null : party} onClose={() => setParty(null)} arb />}
    </section>
  );
}

/* ---------------- meetings, hearings, inspections ---------------- */
function EventsPanel({ c, a, office, items, refCats, canWrite, doc, notifyAll }: { c: Case; a: ArbCase; office: OfficeInfo; items: ArbItem[]; refCats: string[]; canWrite: boolean; doc: (k: string, p?: DocRequest["preset"]) => void; notifyAll: (about: string, title: string) => Promise<unknown> }) {
  const [edit, setEdit] = useState<Ev | "new" | null>(null);
  const [mail, setMail] = useState<Ev | null>(null);
  const sign = `${arbSignRole(a)} / ${office.expertName || "المحكّم"}`;
  const evs = hearingsOf(c).sort((x, y) => (x.date + (x.time ?? "")).localeCompare(y.date + (y.time ?? "")));
  const t = todayStr();
  return (
    <section id="hearings" className={panel}>
      <div className="mb-2 flex items-center gap-3">
        <h2 className="flex-1 font-semibold">الاجتماعات والجلسات</h2>
        <span className="text-xs text-muted">المادة 24</span>
        {canWrite && (
          <button onClick={() => setEdit("new")} className={btn}>
            + موعد
          </button>
        )}
      </div>
      <p className="mb-3 text-sm text-muted">يُخطر كل طرف بكل اجتماع أو جلسة أو معاينة قبل موعدها بوقت كافٍ، ويُحرر لكل جلسة محضر تُسلَّم نسخة منه لكل طرف.</p>
      {!evs.length && <p className="text-sm text-muted">لا مواعيد بعد. ابدأ بالاجتماع التمهيدي.</p>}
      <ul className="divide-y divide-line">
        {evs.map((e) => {
          const notified = coversAll(noticeFor(items, `ev:${e.id}`));
          const minutes = refCats.includes(`محضر:${e.id}`);
          const past = e.date < t;
          const isPrelim = e.type === "اجتماع تمهيدي";
          return (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
              <span className={`w-28 shrink-0 rounded-md px-1.5 py-0.5 text-center text-xs ${isPrelim ? "bg-gold-soft text-gold" : e.type === "معاينة" ? "bg-emerald-50 text-emerald-800" : e.type === "مداولة" ? "bg-slate-100 text-slate-700" : "bg-brand-soft text-brand"}`}>{e.type}</span>
              <span className={`w-40 shrink-0 tabular-nums ${past ? "text-muted" : "font-semibold"}`}>
                {fmtD(e.date)}
                {e.time ? " · " + e.time.slice(0, 5) : ""}
              </span>
              <span className="min-w-32 flex-1 text-muted">
                {e.place}
                {e.map_url && (
                  <a href={e.map_url} target="_blank" rel="noopener noreferrer" className="ms-2 whitespace-nowrap text-xs text-brand hover:underline">
                    📍 {/zoom|teams|meet\.google/i.test(e.map_url) ? "رابط الاجتماع" : "الموقع على الخريطة"}
                  </a>
                )}
              </span>
              {e.type !== "مداولة" && (
                <>
                  <button onClick={() => setMail(e)} title="إيميل الموعد للأطراف: مراجعة ثم إرسال" className="rounded-md border border-line px-2 py-0.5 text-xs hover:border-brand">
                    ✉ إيميل
                  </button>
                  {canWrite ? <QuickButton label="سجّل: أُخطر الطرفان" done={notified} onClick={() => notifyAll(`ev:${e.id}`, `${e.type} ${fmtD(e.date)}`)} /> : <span className={chip(notified)}>{notified ? "أُخطر الطرفان" : "الإخطار غير مسجّل"}</span>}
                  <button onClick={() => doc(isPrelim ? "arb_invite" : "arb_hearing", { ev: e.id })} className="text-xs text-brand hover:underline">
                    {isPrelim ? "خطاب الدعوة" : "خطاب الإخطار"}
                  </button>
                  <button onClick={() => doc(isPrelim ? "arb_prelim" : "arb_minutes", { ev: e.id })} className={`text-xs hover:underline ${minutes ? "text-emerald-700" : past ? "text-amber-800" : "text-brand"}`}>
                    {minutes ? "✓ المحضر" : "المحضر"}
                  </button>
                </>
              )}
              {canWrite && (
                <button onClick={() => setEdit(e)} aria-label="تعديل" className="text-muted hover:text-brand">
                  ✎
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {edit && <EventModal c={c} e={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {mail && <EventMail c={c} e={mail} office={office} arb={{ sign }} onClose={() => setMail(null)} />}
    </section>
  );
}

function EventModal({ c, e, onClose }: { c: Case; e: Ev | null; onClose: () => void }) {
  const [res, setRes] = useState<CaseRes>(null);
  const [pending, start] = useTransition();
  return (
    <Modal title={e ? "تعديل الموعد" : "موعد جديد"} onClose={onClose}>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          const f = new FormData(ev.currentTarget);
          start(async () => {
            const r = await saveEvent(c.id, e?.id ?? null, null, f);
            setRes(r);
            if (r?.ok) onClose();
          });
        }}
        className="grid gap-3 sm:grid-cols-2"
      >
        <Field label="النوع">
          <select name="type" defaultValue={e?.type ?? (hearingsOf(c).some((x) => x.type === "اجتماع تمهيدي") ? "جلسة استماع" : "اجتماع تمهيدي")} className={inputCls}>
            {ARB_EVENT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="التاريخ">
          <input type="date" name="date" required defaultValue={e?.date ?? ""} className={inputCls} />
        </Field>
        <Field label="الساعة">
          <input type="time" name="time" defaultValue={e?.time?.slice(0, 5) ?? ""} className={inputCls} />
        </Field>
        <Field label="المدعوون">
          <select name="invited" defaultValue={e?.invited ?? "all"} className={inputCls}>
            <option value="all">الطرفان</option>
            <option value="1">{sideLabel(c, 1)} فقط</option>
            <option value="2">{sideLabel(c, 2)} فقط</option>
          </select>
        </Field>
        <Field label="المكان (اكتبه، أو اختر «مقر المكتب»)" wide>
          <input name="place" list="arb-places" defaultValue={e?.place ?? ""} placeholder="مثل: موقع المشروع - لوسيل" className={inputCls} />
          <datalist id="arb-places">
            <option value={ARB_OFFICE_PLACE} />
          </datalist>
        </Field>
        <Field label="رابط الموقع الجغرافي (اختياري): الصق رابط خرائط Google، أو رابط Zoom أو Teams للجلسة عن بُعد" wide>
          <input name="map_url" dir="ltr" defaultValue={e?.map_url ?? ""} placeholder="https://maps.app.goo.gl/…" className={inputCls} />
        </Field>
        <Field label="الغرض / ملاحظة" wide>
          <input name="note" defaultValue={e?.note ?? ""} placeholder="مثال: سماع الشهود ومرافعة الطرفين" className={inputCls} />
        </Field>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={pending} className="rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            حفظ
          </button>
          <Msg res={res} />
          <span className="flex-1" />
          {e && <Confirm2 label="حذف" confirmLabel="تأكيد الحذف" onConfirm={() => start(async () => { await deleteEvent(c.id, e.id); onClose(); })} />}
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- registers ---------------- */
function stepsCfg(a: ArbCase): RegisterCfg {
  return {
    kind: "step",
    title: "الجدول الزمني للإجراءات",
    anchor: "steps",
    law: "المواد 19 و23 و25",
    intro: "مواعيد بيان الدعوى والدفاع والردود والمستندات وقوائم الشهود، كما يحددها الأمر الإجرائي. إن لم يقدّم المحتكم بيان دعواه دون عذر مقبول تنهي الهيئة الإجراءات، وإن لم يقدّم المحتكم ضده دفاعه تستمر الإجراءات (المادة 25).",
    addLabel: "موعد إجرائي",
    empty: a.constituted_at ? "لم يُسجَّل الجدول الزمني بعد." : "يُسجَّل بعد تشكيل الهيئة والاجتماع التمهيدي.",
    fields: [
      { k: "title", label: "الإجراء", req: true, hint: "مثال: تقديم بيان الدعوى ومستنداته" },
      { k: "party", label: "على من", type: "select", options: sideOpts },
      { k: "d1", label: "الموعد", type: "date", req: true },
      { k: "data.brief", label: "هذا موعد مذكرة (بيان دعوى، دفاع، رد، تعقيب)", type: "check" },
      { k: "done_at", label: "تاريخ الإنجاز", type: "date", hint: "يُترك فارغاً حتى يُنجز" },
      { k: "data.note", label: "ملاحظة", wide: true },
    ],
    defaults: { data: { brief: true } } as Partial<ArbItem>,
    row: (s) => {
      const dd = s.d1 ? dayDiff(s.d1) : null;
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 tabular-nums">{d(s.d1)}</span>
          <b className="font-medium">{s.title}</b>
          {s.party && <span className="text-xs text-muted">({SIDE[s.party] ?? s.party})</span>}
          {s.done_at ? <span className={chip(true)}>أُنجز {fmtD(s.done_at)}</span> : dd != null && dd < 0 ? <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-xs text-red-800">انقضى منذ {days(dd)}</span> : dd != null && dd <= 3 ? <span className={chip(false)}>{dd === 0 ? "اليوم" : `بعد ${days(dd)}`}</span> : null}
        </div>
      );
    },
  };
}

function subsCfg(caseId: string): RegisterCfg {
  return {
    kind: "submission",
    title: "سجل المذكرات والمستندات",
    anchor: "subs",
    law: "المادتان 18 و24(5)",
    intro: "كل مذكرة أو مستند يقدّمه طرف تُرسل نسخة منه إلى الطرف الآخر، ويُمكَّن من الرد عليه. هذا السجل دليلك على المساواة بين الطرفين إن طُعن في الحكم.",
    addLabel: "مذكرة",
    empty: "لم تُسجَّل مذكرات بعد.",
    fields: [
      { k: "title", label: "المذكرة / المستند", req: true, hint: "مثال: بيان الدعوى، مذكرة الدفاع، مذكرة الرد، قائمة الشهود" },
      { k: "party", label: "مقدّمها", type: "select", options: sideOpts.slice(0, 2) },
      { k: "d1", label: "تاريخ الاستلام", type: "date", req: true },
      { k: "data.copied", label: "أُرسلت نسخة منها إلى الطرف الآخر", type: "check" },
      { k: "d2", label: "مهلة رد الطرف الآخر", type: "date" },
      { k: "data.no_reply", label: "قررت الهيئة أنها لا تحتاج رداً (مع ذكر السبب في الملاحظة)", type: "check" },
      { k: "data.pages", label: "عدد المستندات / الصفحات" },
      { k: "data.note", label: "ملاحظة", wide: true },
    ],
    row: (s) => (
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 tabular-nums">{d(s.d1)}</span>
          <b className="font-medium">{s.title}</b>
          <span className="text-xs text-muted">من {SIDE[s.party ?? ""] ?? "طرف"}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          {s.data.copied ? (
            <span className={chip(true)}>نسخة للطرف الآخر ✓</span>
          ) : (
            <QuickButton label="سجّل: أُرسلت نسخة للطرف الآخر" onClick={() => saveItem(caseId, { ...s, data: { ...s.data, copied: true } })} />
          )}
          <span className={chip(!!s.d2 || !!s.data.no_reply)}>{s.d2 ? `مهلة الرد ${fmtD(s.d2)}` : s.data.no_reply ? "لا تحتاج رداً" : "مهلة الرد غير محددة"}</span>
        </div>
      </div>
    ),
  };
}

function ordersCfg(items: ArbItem[], doc: (k: string, p?: DocRequest["preset"]) => void, notifyAll: (about: string, title: string) => Promise<unknown>): RegisterCfg {
  const next = itemsOf(items, "order").length + 1;
  return {
    kind: "order",
    title: "الأوامر الإجرائية",
    anchor: "orders",
    law: "المادتان 19 و29",
    intro: "الأمر الإجرائي رقم 1 يصدر عادةً بعد الاجتماع التمهيدي بالجدول الزمني وقواعد السير في الإجراءات، ويُخطر به كل الأطراف.",
    addLabel: "أمر إجرائي",
    empty: "لم يصدر أي أمر إجرائي بعد.",
    defaults: { data: { no: String(next) } } as Partial<ArbItem>,
    fields: [
      { k: "data.no", label: "رقم الأمر", req: true },
      { k: "d1", label: "تاريخ الصدور", type: "date", req: true },
      { k: "title", label: "موضوعه", req: true, hint: "مثال: الجدول الزمني وقواعد الإجراءات" },
      { k: "data.body", label: "القرارات (قرار في كل سطر)", type: "textarea" },
    ],
    row: (o) => (
      <div className="flex flex-wrap items-center gap-2">
        <b>رقم {String(o.data.no ?? "")}</b>
        <span className="tabular-nums text-muted">{d(o.d1)}</span>
        <span>{o.title}</span>
      </div>
    ),
    actions: (o) => (
      <>
        <QuickButton label="سجّل: أُخطر الطرفان" done={coversAll(noticeFor(items, `order:${o.id}`))} onClick={() => notifyAll(`order:${o.id}`, `الأمر الإجرائي رقم ${o.data.no ?? ""}`)} />
        <button onClick={() => doc("arb_order", { order: o.id })} className="text-xs text-brand hover:underline">
          النموذج
        </button>
      </>
    ),
  };
}

function noticesCfg(c: Case, items: ArbItem[]): RegisterCfg {
  const about: [string, string][] = [
    ["", "إخطار عام"],
    ["constitution", "تشكيل هيئة التحكيم"],
    ...hearingsOf(c).map((e) => [`ev:${e.id}`, `${e.type} ${fmtD(e.date)}`] as [string, string]),
    ...itemsOf(items, "order").map((o) => [`order:${o.id}`, `الأمر الإجرائي رقم ${o.data.no ?? ""}`] as [string, string]),
    ["close", "إقفال باب المرافعة"],
    ["award", "حكم التحكيم"],
  ];
  const aboutLabel = (k: unknown) => about.find((x) => x[0] === k)?.[1] ?? "";
  return {
    kind: "notice",
    title: "سجل الإخطارات",
    anchor: "notices",
    law: "المادتان 4 و33(2)(ب)",
    intro: "من أسباب بطلان الحكم ألا يُخطر طرفٌ إخطاراً صحيحاً بتعيين محكّم أو بإجراءات التحكيم. سجّل كل إخطار: لمن، ومتى، وبأي وسيلة. البريد الإلكتروني يُعدّ مستلَماً يوم إرساله ما لم ترد رسالة خطأ، وما يُرسل بعد السادسة مساءً يُحسب في اليوم التالي (المادة 4).",
    addLabel: "إخطار",
    empty: "لم يُسجَّل أي إخطار بعد.",
    fields: [
      { k: "data.about", label: "موضوع الإخطار", type: "select", options: about },
      { k: "title", label: "البيان", hint: "مثال: دعوة للجلسة الأولى، إرسال مذكرة الدفاع" },
      { k: "party", label: "إلى", type: "select", options: [["both", "كل الأطراف"], ["claimant", "المحتكم"], ["respondent", "المحتكم ضده"]] },
      { k: "d1", label: "تاريخ الإرسال", type: "date", req: true },
      { k: "data.time", label: "الساعة (إن أُرسل بعد السادسة مساءً)" },
      { k: "data.method", label: "الوسيلة", type: "select", options: NOTICE_METHOD.map((m) => [m, m] as [string, string]) },
      { k: "data.proof", label: "دليل الاستلام", hint: "مثال: رد آلي بالاستلام، توقيع المستلم، رقم الشحنة" },
    ],
    defaults: { party: "both", d1: todayStr(), data: { method: "البريد الإلكتروني" } } as Partial<ArbItem>,
    sort: (x, y) => (y.d1 ?? "").localeCompare(x.d1 ?? ""),
    row: (n) => (
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-24 tabular-nums">{d(n.d1)}</span>
        <b className="font-medium">{n.title || aboutLabel(n.data.about) || "إخطار"}</b>
        <span className="text-xs text-muted">
          إلى {n.party === "both" ? "كل الأطراف" : SIDE[n.party ?? ""] ?? "—"} · {String(n.data.method ?? "")}
          {n.data.proof ? " · " + String(n.data.proof) : ""}
        </span>
      </div>
    ),
  };
}

function expertsCfg(caseId: string, doc: (k: string, p?: DocRequest["preset"]) => void): RegisterCfg {
  return {
    kind: "expert",
    title: "خبراء الهيئة",
    anchor: "experts",
    law: "المادة 26",
    intro: "للهيئة تعيين خبير بمهمة وموعد محددين، وتُخطر الطرفين بذلك. تقريره يُرسل إلى كل طرف، ولكل طرف التعليق عليه ومناقشة الخبير.",
    addLabel: "خبير",
    empty: "لم تعيّن الهيئة خبيراً.",
    fields: [
      { k: "title", label: "اسم الخبير", req: true },
      { k: "d1", label: "تاريخ قرار التعيين", type: "date" },
      { k: "d2", label: "موعد إيداع التقرير", type: "date" },
      { k: "data.mandate", label: "المهمة (بند في كل سطر)", type: "textarea" },
      { k: "data.fees", label: "أتعابه ومن يتحملها" },
      { k: "done_at", label: "تاريخ إيداع التقرير", type: "date" },
      { k: "data.sent", label: "أُرسلت نسخة من التقرير لكل طرف", type: "check" },
    ],
    row: (x) => (
      <div>
        <b>{x.title}</b> <span className="text-xs text-muted">— عُيّن {d(x.d1)} · التقرير {x.done_at ? "أُودع " + fmtD(x.done_at) : "مستحق " + d(x.d2)}</span>
        {x.done_at && (
          <div className="mt-1">
            {x.data.sent ? <span className={chip(true)}>نسخة لكل طرف ✓</span> : <QuickButton label="سجّل: أُرسل التقرير للطرفين" onClick={() => saveItem(caseId, { ...x, data: { ...x.data, sent: true } })} />}
          </div>
        )}
      </div>
    ),
    actions: (x) => (
      <button onClick={() => doc("arb_expert", { expert: x.id })} className="text-xs text-brand hover:underline">
        قرار التعيين
      </button>
    ),
  };
}

function advancesCfg(a: ArbCase, doc: (k: string, p?: DocRequest["preset"]) => void): RegisterCfg {
  return {
    kind: "advance",
    title: "مقدّم الأتعاب والمصاريف",
    anchor: "advances",
    law: "المادة 31(4)",
    intro: "يحدد الحكم في النهاية مصاريف التحكيم وأتعابه والطرف الملزم بها وطريقة أدائها.",
    addLabel: "طلب سداد",
    empty: "لم يُطلب مقدّم أتعاب بعد.",
    fields: [
      { k: "party", label: "الطرف", type: "select", options: sideOpts.slice(0, 2) },
      { k: "data.amount", label: `المبلغ (${a.currency ?? "ر.ق"})`, type: "number", req: true },
      { k: "d1", label: "تاريخ الطلب", type: "date" },
      { k: "d2", label: "آخر موعد للسداد", type: "date" },
      { k: "data.how", label: "طريقة السداد", hint: "مثال: تحويل إلى حساب المركز / المكتب" },
      { k: "done_at", label: "تاريخ السداد", type: "date" },
      { k: "data.paid", label: "المبلغ المسدَّد", type: "number" },
    ],
    row: (x) => (
      <div className="flex flex-wrap items-center gap-2">
        <b>{SIDE[x.party ?? ""] ?? "طرف"}</b>
        <span className="tabular-nums">{Number(x.data.amount ?? 0).toLocaleString("en-US")} {a.currency ?? "ر.ق"}</span>
        <span className="text-xs text-muted">مطلوب حتى {d(x.d2)}</span>
        <span className={chip(!!x.done_at)}>{x.done_at ? `سُدّد ${fmtD(x.done_at)}` : "لم يُسدَّد"}</span>
      </div>
    ),
    actions: (x) => (
      <button onClick={() => doc("arb_advance", { advance: x.id })} className="text-xs text-brand hover:underline">
        خطاب الطلب
      </button>
    ),
  };
}

/* ---------------- the award ---------------- */
function AwardPanel({ c, a, items, canWrite, doc, dl }: P & { dl: ReturnType<typeof awardDeadline>; doc: (k: string) => void }) {
  const [pending, start] = useTransition();
  const checks = awardChecks(c, a, items);
  const okAll = checks.every((k) => checkOk(k, a));
  const sus = openSuspension(items);
  const ch = pendingChallenge(items);
  const toggle = (key: string, v: boolean) => start(async () => { await saveArb(c.id, { checklist: { ...(a.checklist ?? {}), [key]: v } }, "تحديث قائمة التحقق قبل الحكم"); });
  const susCfg: RegisterCfg = {
    kind: "suspension",
    title: "وقف الإجراءات",
    anchor: "suspensions",
    law: "المادتان 27(1) و31(7)",
    intro: "إذا عرضت مسألة أولية تخرج عن ولاية الهيئة، أو طُعن بتزوير مستند، أو انتظرت الهيئة مساعدة المحكمة في الإثبات، تُوقف الإجراءات ويُوقف معها سريان مهلة الحكم. أيام الوقف تُضاف إلى المهلة تلقائياً.",
    addLabel: "وقف",
    empty: "لم تُوقف الإجراءات.",
    fields: [
      { k: "title", label: "السبب", req: true },
      { k: "d1", label: "من تاريخ", type: "date", req: true },
      { k: "d2", label: "إلى تاريخ (اتركه فارغاً ما دام الوقف مستمراً)", type: "date" },
    ],
    row: (x) => (
      <div>
        {x.title} — من {d(x.d1)} {x.d2 ? "إلى " + fmtD(x.d2) : <span className={chip(false)}>مستمر</span>}
      </div>
    ),
  };
  return (
    <>
      <section id="award" className={panel}>
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <h2 className="flex-1 font-semibold">إقفال المرافعة وإصدار الحكم</h2>
          <span className="text-xs text-muted">المادة 31</span>
          <button onClick={() => doc("arb_close")} className={btn}>
            قرار الإقفال
          </button>
          <button onClick={() => doc("arb_award")} className={btn}>
            هيكل الحكم
          </button>
          <button onClick={() => doc("arb_award_notice")} className={btn}>
            خطاب تسليم الحكم
          </button>
        </div>
        <div className="mb-4 grid gap-3 rounded-xl bg-background p-3 text-sm md:grid-cols-3">
          <div>
            <div className="text-xs text-muted">آخر موعد لإصدار الحكم</div>
            <div className="text-lg font-bold tabular-nums">{dl.date ? fmtD(dl.date) : "—"}</div>
            <div className="text-xs text-muted">{dl.basis}</div>
          </div>
          <div className="text-xs leading-5 text-muted md:col-span-2">
            يصدر الحكم خلال المدة التي اتفق عليها الأطراف، فإن لم يتفقوا فخلال شهر من انتهاء الإجراءات (إقفال باب المرافعة)، وللهيئة أن تمدّه بما لا يزيد على شهر، ولا يزيد على ذلك إلا باتفاق الأطراف (المادة 31(5)).
            {(a.extension_days ?? 0) > 30 && <b className="block text-amber-800">التمديد أكثر من شهر: احفظ موافقة الأطراف المكتوبة عليه.</b>}
            {sus && <b className="block text-amber-800">المهلة موقوفة الآن: {sus.title}.</b>}
            {ch && <b className="block text-red-700">طلب رد منظور: الإجراءات موقوفة (المادة 13(1)).</b>}
          </div>
        </div>
        <AwardForm c={c} a={a} canWrite={canWrite} />
        <h3 className="mb-2 mt-5 font-semibold">قائمة التحقق قبل التوقيع على الحكم</h3>
        <p className="mb-2 text-xs text-muted">مبنية على بيانات الحكم الإلزامية (المادة 31) وأسباب البطلان (المادة 33). البنود المعلَّمة «تلقائي» تتحقق منها المنصة من سجلات الملف؛ والباقي تؤكده بنفسك. القرار القانوني للهيئة.</p>
        <ul className="space-y-1.5">
          {checks.map((k) => {
            const ok = checkOk(k, a);
            return (
              <li key={k.key} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${ok ? "border-emerald-200 bg-emerald-50/50" : k.auto === false ? "border-red-200 bg-red-50/60" : "border-line"}`}>
                {k.auto != null ? (
                  <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded text-xs ${k.auto ? "bg-emerald-600 text-white" : "bg-red-600 text-white"}`}>{k.auto ? "✓" : "!"}</span>
                ) : (
                  <input type="checkbox" disabled={!canWrite || pending} checked={!!a.checklist?.[k.key]} onChange={(e) => toggle(k.key, e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand)]" />
                )}
                <span className="flex-1">
                  {k.label}
                  <span className="ms-1 text-xs text-muted">— {k.law}</span>
                  {k.auto != null && <span className="ms-1 text-xs text-muted">(تلقائي{k.auto ? "" : ": راجع السجلات"})</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <p className={`mt-2 text-sm font-semibold ${okAll ? "text-emerald-700" : "text-amber-800"}`}>{okAll ? "✓ اكتملت قائمة التحقق." : "لم تكتمل قائمة التحقق بعد."}</p>
      </section>
      <Register cfg={susCfg} items={items} caseId={c.id} canWrite={canWrite} />
    </>
  );
}

function AwardForm({ c, a, canWrite }: { c: Case; a: ArbCase; canWrite: boolean }) {
  const [res, setRes] = useState<Res>(null);
  const [pending, start] = useTransition();
  const fields: [keyof ArbCase, string, "date" | "number" | "select", string?][] = [
    ["closed_at", "تاريخ إقفال باب المرافعة", "date"],
    ["award_deadline", "مهلة الحكم المتفق عليها (تاريخ)", "date", "إن اتفق الأطراف على تاريخ"],
    ["award_term_days", "أو: المدة المتفق عليها بالأيام من بدء الإجراءات", "number"],
    ["extension_days", "تمديد المهلة (أيام)", "number", "حتى 30 يوماً بقرار الهيئة؛ وأكثر باتفاق الأطراف"],
    ["award_date", "تاريخ صدور الحكم", "date"],
    ["award_kind", "نوع الحكم", "select"],
    ["award_signed_at", "تاريخ اكتمال التوقيعات", "date"],
    ["award_delivered_at", "تاريخ تسليم آخر طرف نسخته الموقّعة", "date", "خلال 15 يوماً من الصدور (المادة 31(8))"],
    ["ministry_sent_at", "تاريخ إرسال النسخة الإلكترونية إلى الوزارة", "date", "خلال أسبوعين من الصدور (المادة 31(11))"],
  ];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => setRes(await saveArbForm(c.id, null, f)));
      }}
      className="grid gap-3 sm:grid-cols-3"
    >
      {fields.map(([k, label, type, hint]) => (
        <Field key={k} label={label}>
          {type === "select" ? (
            <select name={k} disabled={!canWrite} defaultValue={(a[k] as string) ?? ""} className={inputCls}>
              <option value="">—</option>
              {Object.entries(AWARD_KIND).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          ) : (
            <input name={k} type={type === "date" ? "date" : "text"} inputMode={type === "number" ? "numeric" : undefined} disabled={!canWrite} defaultValue={(a[k] as string | number | null) ?? ""} className={inputCls} />
          )}
          {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
        </Field>
      ))}
      {canWrite && (
        <div className="flex items-center gap-3 sm:col-span-3">
          <button disabled={pending} className="rounded-lg bg-ink px-6 py-2 font-semibold text-white hover:bg-ink-hover disabled:opacity-60">
            حفظ
          </button>
          <Msg res={res} />
        </div>
      )}
    </form>
  );
}

/* ---------------- after the award ---------------- */
function PostPanel({ c, a, items, canWrite, doc }: P & { doc: (k: string, p?: DocRequest["preset"]) => void }) {
  const recv = a.award_delivered_at;
  const reqEnd = recv ? addDays(recv, 7) : null;
  const annEnd = annulmentEnd(a);
  const cfg: RegisterCfg = {
    kind: "post",
    title: "ما بعد الحكم: التصحيح والتفسير والحكم الإضافي والبطلان والتنفيذ",
    anchor: "post",
    law: "المواد 32 إلى 35",
    addLabel: "طلب أو دعوى",
    empty: "لا توجد طلبات بعد الحكم.",
    fields: [
      { k: "title", label: "النوع", type: "select", options: Object.entries(POST_KIND) },
      { k: "party", label: "مقدّمه", type: "select", options: sideOpts.slice(0, 2) },
      { k: "d1", label: "تاريخ التقديم", type: "date", req: true },
      { k: "d2", label: "موعد الفصل", type: "date", hint: "طلبات المادة 32: خلال 7 أيام من تسلّمها، وتمدَّد بمثلها عند الضرورة" },
      { k: "data.court", label: "المحكمة ورقم الدعوى (للبطلان أو التنفيذ)" },
      { k: "data.grounds", label: "الأسباب أو الطلبات", type: "textarea" },
      { k: "done_at", label: "تاريخ الفصل", type: "date" },
      { k: "data.result", label: "النتيجة", wide: true },
    ],
    row: (x) => (
      <div>
        <b>{POST_KIND[x.title ?? ""]?.split(" — ")[0] ?? x.title}</b> <span className="text-xs text-muted">— من {SIDE[x.party ?? ""] ?? "طرف"} في {d(x.d1)}{x.data.court ? " · " + String(x.data.court) : ""}</span>
        <div className="mt-1">
          <span className={chip(!!x.done_at)}>{x.done_at ? `فُصل ${fmtD(x.done_at)}${x.data.result ? ": " + String(x.data.result) : ""}` : x.d2 ? `يُفصل فيه حتى ${fmtD(x.d2)}` : "منظور"}</span>
        </div>
      </div>
    ),
    actions: (x) =>
      ["correction", "interpretation", "additional"].includes(x.title ?? "") ? (
        <button onClick={() => doc("arb_correction", { post: x.id })} className="text-xs text-brand hover:underline">
          نموذج القرار
        </button>
      ) : null,
  };
  return (
    <>
      <section className={panel}>
        <h2 className="mb-2 font-semibold">مواعيد ما بعد الحكم</h2>
        {!a.award_date ? (
          <p className="text-sm text-muted">تظهر هنا بعد صدور الحكم وتسليمه للأطراف.</p>
        ) : (
          <div className="grid gap-3 text-sm md:grid-cols-3">
            <Info title="طلبات التصحيح والتفسير والحكم الإضافي" body={reqEnd ? `حتى ${fmtD(reqEnd)} (7 أيام من التسلّم — المادة 32)` : "تبدأ من تاريخ تسليم الحكم"} warn={!!reqEnd && reqEnd >= todayStr()} />
            <Info title="دعوى البطلان" body={annEnd ? `حتى ${fmtD(annEnd)} (شهر من التسلّم، أو من قرار التصحيح أو التفسير — المادة 33(4))` : "تبدأ من تاريخ تسليم الحكم"} warn={!!annEnd && annEnd >= todayStr()} />
            <Info title="طلب التنفيذ" body={annEnd ? `يُقبل بعد ${fmtD(annEnd)}، بعد انقضاء ميعاد دعوى البطلان (المادة 34(3))` : "بعد انقضاء ميعاد دعوى البطلان"} />
          </div>
        )}
        {a.award_date && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {a.archived_at ? (
              <span className={chip(true)}>أُرشف الملف {fmtD(a.archived_at)}</span>
            ) : (
              canWrite && <QuickButton label="أرشفة الملف (انتهت المواعيد)" onClick={() => saveArb(c.id, { archived_at: todayStr() }, "أرشفة ملف التحكيم")} />
            )}
          </div>
        )}
      </section>
      <Register cfg={cfg} items={items} caseId={c.id} canWrite={canWrite} />
    </>
  );
}
const Info = ({ title, body, warn }: { title: string; body: string; warn?: boolean }) => (
  <div className={`rounded-xl border p-3 ${warn ? "border-amber-200 bg-amber-50" : "border-line"}`}>
    <div className="font-semibold">{title}</div>
    <div className="mt-1 text-xs leading-5 text-muted">{body}</div>
  </div>
);

/* ---------------- the secretary's tasks ---------------- */
function TasksPanel({ c, a, items, refCats, canWrite }: { c: Case; a: ArbCase; items: ArbItem[]; refCats: string[]; canWrite: boolean }) {
  const [pending, start] = useTransition();
  const tasks = secretaryTasks(c, a, items, refCats);
  const st = stages(c, a, items, refCats);
  const manual = itemsOf(items, "task");
  const isDone = (k: string) => manual.find((m) => m.title === k && m.done_at);
  const doneCount = tasks.filter((t) => t.auto || isDone(t.key)).length;
  return (
    <section id="tasks" className={panel}>
      <div className="mb-2 flex items-center gap-3">
        <h2 className="flex-1 font-semibold">مهام أمانة السر</h2>
        <span className="text-sm text-muted">
          {doneCount} من {tasks.length}
        </span>
      </div>
      <p className="mb-3 text-sm text-muted">ما يتحقق من سجلات الملف يُعلَّم تلقائياً؛ وما عداه يعلّمه من أنجزه.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {st.map((s) => {
          const ts = tasks.filter((t) => t.stage === s.key);
          if (!ts.length) return null;
          return (
            <div key={s.key} className="rounded-xl border border-line p-3">
              <div className="mb-1 text-sm font-semibold">{s.label}</div>
              <ul className="space-y-1">
                {ts.map((t) => {
                  const m = manual.find((x) => x.title === t.key);
                  const done = !!t.auto || !!m?.done_at;
                  return (
                    <li key={t.key} className="flex items-start gap-2 text-sm">
                      {t.auto !== undefined && t.auto ? (
                        <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded bg-emerald-600 text-[10px] text-white">✓</span>
                      ) : (
                        <input
                          type="checkbox"
                          disabled={!canWrite || pending}
                          checked={done}
                          onChange={(e) => start(async () => { await saveItem(c.id, { id: m?.id, kind: "task", title: t.key, done_at: e.target.checked ? todayStr() : null, data: {} }); })}
                          className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
                        />
                      )}
                      <span className={done ? "text-muted line-through" : ""}>{t.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export const roleName = normRole;
