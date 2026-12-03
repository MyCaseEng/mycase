import GuideShell from "@/components/guide-shell";
import GuideIndex from "@/components/guide-view";
import { BRAND } from "@/lib/brand";
import { SIDE_TITLE } from "@/lib/guide";

export const metadata = { title: "دليل المستخدم" };

// The public guide index, readable before signing in
export default function GuidePage() {
  return (
    <GuideShell>
      <div>
        <h1 className="text-2xl font-bold">دليل المستخدم</h1>
        <p className="text-muted">{BRAND.name}، {BRAND.tagline}: تدير بها دعاوى الخبرة من وصول الحكم التمهيدي إلى تسليم التقرير للمحكمة، وملفات التحكيم من قيد الطلب إلى الحكم وما بعده. اختر المهمة التي تريدها؛ تُفتح وحدها بخطواتها وصورتها:</p>
      </div>
      <h2 className="pt-2 text-xl font-bold">{SIDE_TITLE.expertise}</h2>
      <GuideIndex side="expertise" />
      <h2 className="pt-6 text-xl font-bold">{SIDE_TITLE.arbitration}</h2>
      <GuideIndex side="arbitration" />
      <p className="text-center text-xs text-muted">الصور من نسخة تجريبية ببيانات وهمية.</p>
    </GuideShell>
  );
}
