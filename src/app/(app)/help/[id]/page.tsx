import { notFound, redirect } from "next/navigation";
import { getCtx } from "@/lib/office";
import { GuideNav, GuideTaskView } from "@/components/guide-view";
import { GUIDE, guideOf } from "@/lib/guide";

export async function generateMetadata({ params }: PageProps<"/help/[id]">) {
  const { id } = await params;
  return { title: GUIDE.find((g) => g.id === id)?.title ?? "دليل المستخدم" };
}

export default async function HelpTask({ params }: PageProps<"/help/[id]">) {
  const { id } = await params;
  const g = GUIDE.find((x) => x.id === id);
  if (!g) notFound();
  // inside the platform, each side reads its own guide only
  const { mode } = await getCtx();
  if (!guideOf(mode).some((x) => x.id === g.id)) redirect("/help");
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <GuideTaskView g={g} signedIn base="/help" side={mode} />
      <GuideNav id={g.id} base="/help" side={mode} />
    </div>
  );
}
