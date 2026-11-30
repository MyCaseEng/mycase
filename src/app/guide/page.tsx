import GuideShell from "@/components/guide-shell";
import GuideIndex from "@/components/guide-view";
import { BRAND } from "@/lib/brand";

export const metadata = { title: "دليل المستخدم" };

// The public guide index, readable before signing in
export default function GuidePage() {
  return (
    <GuideShell>
      <div>
        <h1 className="text-2xl font-bold">دليل المستخدم</h1>
        <p className="text-muted">{BRAND.name}، {BRAND.tagline}: تدير بها دعاوى الخبرة من وصول الحكم التمهيدي إلى تسليم التقرير للمحكمة. اختر المهمة التي تريدها؛ تُفتح وحدها بخطواتها وصورتها:</p>
      </div>
      <GuideIndex />
      <p className="text-center text-xs text-muted">الصور من نسخة تجريبية ببيانات وهمية.</p>
    </GuideShell>
  );
}
