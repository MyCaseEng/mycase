import { Suspense } from "react";
import { notFound } from "next/navigation";
import GuideShell, { isSignedIn } from "@/components/guide-shell";
import { GuideNav, GuideTaskView } from "@/components/guide-view";
import { GUIDE, sideOfTask, type GuideTask } from "@/lib/guide";

export function generateStaticParams() {
  return GUIDE.map((g) => ({ id: g.id }));
}

export async function generateMetadata({ params }: PageProps<"/guide/[id]">) {
  const { id } = await params;
  return { title: GUIDE.find((g) => g.id === id)?.title ?? "دليل المستخدم" };
}

// One task of the public guide, with the previous and next tasks
export default async function GuideTaskPage({ params }: PageProps<"/guide/[id]">) {
  const { id } = await params;
  const g = GUIDE.find((x) => x.id === id);
  if (!g) notFound();
  return (
    <GuideShell>
      <Suspense fallback={<GuideTaskView g={g} signedIn={false} />}><Task g={g} /></Suspense>
      <GuideNav id={g.id} base="/guide" side={sideOfTask(g)} />
    </GuideShell>
  );
}

async function Task({ g }: { g: GuideTask }) {
  return <GuideTaskView g={g} signedIn={await isSignedIn()} />;
}
