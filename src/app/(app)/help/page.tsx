import GuideIndex from "@/components/guide-view";

export const metadata = { title: "دليل المستخدم" };

// The guide inside the platform (with the same top bar); the public copy for visitors is at /guide
export default function Help() {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">دليل المستخدم</h1>
        <p className="text-muted">اختر المهمة التي تريدها؛ تُفتح وحدها بخطواتها المرقمة وصورتها. وإن احتجت مساعدة أخرى فزر «الدعم» في أعلى الصفحة.</p>
      </div>
      <GuideIndex base="/help" />
      <p className="text-center text-xs text-muted">الصور من نسخة تجريبية ببيانات وهمية.</p>
    </div>
  );
}
