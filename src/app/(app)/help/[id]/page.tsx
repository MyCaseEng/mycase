import { notFound } from "next/navigation";
import { GuideNav, GuideTaskView } from "@/components/guide-view";
import { GUIDE } from "@/lib/guide";

export async function generateMetadata({ params }: PageProps<"/help/[id]">) {
  const { id } = await params;
  return { title: GUIDE.find((g) => g.id === id)?.title ?? "دليل المستخدم" };
}

export default async function HelpTask({ params }: PageProps<"/help/[id]">) {
  const { id } = await params;
  const g = GUIDE.find((x) => x.id === id);
  if (!g) notFound();
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <GuideTaskView g={g} signedIn base="/help" />
      <GuideNav id={g.id} base="/help" />
    </div>
  );
}
