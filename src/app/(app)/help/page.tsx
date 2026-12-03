import GuideIndex from "@/components/guide-view";
import { getCtx } from "@/lib/office";
import { SIDE_TITLE } from "@/lib/guide";

export const metadata = { title: "دليل المستخدم" };

// The guide inside the platform (with the same top bar); the public copy for visitors is at /guide
export default async function Help() {
  const { mode } = await getCtx();
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{SIDE_TITLE[mode]}</h1>
        <p className="text-muted">اختر المهمة التي تريدها؛ تُفتح وحدها بخطواتها المرقمة وصورتها. وإن احتجت مساعدة أخرى فزر «الدعم» في أعلى الصفحة.</p>
      </div>
      <GuideIndex base="/help" side={mode} />
      <p className="text-center text-xs text-muted">الصور من نسخة تجريبية ببيانات وهمية.</p>
    </div>
  );
}
