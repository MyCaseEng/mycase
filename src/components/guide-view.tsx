import Link from "next/link";
import { STAGES, SIDE_TITLE, guideImg, guideOf, sideOfTask, stagesOf, tasksOf, type GuideTask, type Side } from "@/lib/guide";
import GuideIcon from "@/components/guide-icons";

// One task: numbered steps beside a picture carrying the same numbers
export function GuideTaskView({ g, signedIn, base = "/guide", side }: { g: GuideTask; signedIn: boolean; base?: string; side?: Side }) {
  const s = side ?? sideOfTask(g);
  // a shared task shows the stage of the guide it is read in
  const stage = STAGES.find((x) => x.side === s && (x.id === g.stage || g.also?.includes(x.id)))!;
  return (
    <div className="space-y-4">
      <div>
        <div className="text-sm text-muted"><Link href={base} className="hover:text-brand">{SIDE_TITLE[s]}</Link> ‹ {stage.title}</div>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><GuideIcon name={g.icon} size={22} /></span>
          <h1 className="flex-1 text-2xl font-bold">{g.title}</h1>
          <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">{g.who}</span>
          {signedIn && g.href && g.open && <Link href={g.href} className="rounded-lg border border-line bg-white px-3 py-1 text-sm hover:border-brand">افتح «{g.open}» ←</Link>}
        </div>
        <p className="mt-2 text-muted">{g.intro}</p>
      </div>
      <div className="grid items-start gap-6 rounded-2xl border border-line bg-white p-5 lg:grid-cols-[2fr_3fr]">
        <div>
          <GuideSteps g={g} />
          {g.notes?.map((n) => <p key={n} className="mt-4 rounded-lg bg-surface-2 p-3 text-sm text-muted">{n}</p>)}
        </div>
        <a href={guideImg(g.id)} target="_blank" className="block overflow-hidden rounded-xl border border-line bg-background" title="تكبير الصورة">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={guideImg(g.id)} alt={`صورة توضيحية: ${g.title}`} className="w-full" />
        </a>
      </div>
    </div>
  );
}

export function GuideSteps({ g }: { g: GuideTask }) {
  return (
    <ol className="space-y-3">
      {g.steps.map((s, i) => (
        <li key={i} className="flex gap-3 leading-7">
          <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-[#141414] text-sm font-bold text-white">{i + 1}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

// Previous / next task
export function GuideNav({ id, base, side }: { id: string; base: string; side: Side }) {
  const list = guideOf(side);
  const i = list.findIndex((g) => g.id === id);
  const prev = list[i - 1], next = list[i + 1];
  return (
    <nav className="flex flex-wrap items-center gap-3">
      {prev && <Link href={`${base}/${prev.id}`} className="rounded-lg border border-line bg-white px-3 py-2 text-sm hover:border-brand">→ {prev.title}</Link>}
      <Link href={base} className="mx-auto text-sm text-muted hover:text-brand">كل مهام الدليل</Link>
      {next && <Link href={`${base}/${next.id}`} className="rounded-lg border border-line bg-white px-3 py-2 text-sm hover:border-brand">{next.title} ←</Link>}
    </nav>
  );
}

// The guide index of one side (the expert's or the arbitrator's): its three stages as columns, their tasks as rows
export default function GuideIndex({ base = "/guide", side = "expertise" }: { base?: string; side?: Side }) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      {stagesOf(side).map((st) => (
        <section key={st.id} className="rounded-2xl border border-line bg-white p-5">
          <div className="text-xs font-semibold text-muted">المرحلة {st.n}</div>
          <h2 className="text-lg font-bold">{st.title}</h2>
          <p className="mb-2 text-sm text-muted">{st.who}</p>
          <ul>
            {tasksOf(st.id).map((g) => (
              <li key={g.id} className="border-t border-line/60">
                <Link href={`${base}/${g.id}`} className="flex items-start gap-3 py-3 hover:text-brand">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand"><GuideIcon name={g.icon} /></span>
                  <span><span className="block font-semibold">{g.title}</span><span className="block text-sm text-muted">{g.who}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
