import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: `سياسة الخصوصية · Privacy Policy · ${BRAND.name}` };

const CONTACT = "case-order@outlook.com";
const UPDATED = "2026.12.02";

// Public: required by Google and Microsoft for signing in with their accounts. Arabic first, then English.
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 p-6 md:p-10">
      <article dir="rtl" className="space-y-4 rounded-2xl border border-line bg-white p-6 text-justify leading-8 shadow-sm md:p-10">
        <div>
          <h1 className="text-2xl font-bold text-brand">سياسة الخصوصية لمنصة {BRAND.name}</h1>
          <p className="text-xs text-muted">آخر تحديث {UPDATED} · <a href="#en" className="underline">English version below</a></p>
        </div>
        <p>{BRAND.name} ({BRAND.domain}) منصة لإدارة أعمال مكاتب الخبرة القضائية والتحكيم: الدعاوى، والمواعيد، والمراسلات، والنماذج، والتقارير.</p>
        <h2 className="font-bold">1. البيانات التي نحفظها</h2>
        <ul className="list-disc space-y-1 pr-5 text-[15px]">
          <li>بيانات الحساب: الاسم والبريد الإلكتروني، وبيانات المكتب التي يكتبها الخبير (الاسم، العنوان، الهاتف، رقم القيد).</li>
          <li>بيانات العمل التي يُدخلها المكتب: الدعاوى وأطرافها، والمواعيد، والمراسلات، والملفات المرفوعة، وسجل النشاط.</li>
          <li>هذه البيانات ملك المكتب، ولا يراها إلا أعضاؤه المصرّح لهم.</li>
        </ul>
        <h2 className="font-bold">2. ربط Gmail أو Outlook</h2>
        <ul className="list-disc space-y-1 pr-5 text-[15px]">
          <li>الربط اختياري، ويقوم به كل مستخدم لبريده بنفسه من الإعدادات، ويسجّل الدخول في صفحة Google أو Microsoft نفسها، فلا تطّلع المنصة على كلمة المرور.</li>
          <li>نطلب صلاحية واحدة: <b>إرسال الإيميلات باسم المستخدم</b> (Gmail: gmail.send، وOutlook: Mail.Send)، مع معرفة عنوان البريد المربوط.</li>
          <li>لا تقرأ المنصة صندوق البريد ولا الرسائل الواردة ولا جهات الاتصال، ولا تحذف شيئاً.</li>
          <li>لا يُرسل أي إيميل إلا حين يضغط المستخدم «إرسال الآن» ويؤكّد. ونحفظ في سجل نشاط الدعوى تاريخ الإرسال والمرسل إليهم وأسماء المرفقات فقط.</li>
          <li>نحفظ رمز الوصول الذي يعطيه Google أو Microsoft مشفّراً، ونستعمله للإرسال فقط.</li>
          <li>يمكن إلغاء الربط في أي وقت من «الإعدادات ← البريد الإلكتروني ← إلغاء الربط»، فيُحذف الرمز فوراً، أو من إعدادات الأمان في حساب Google أو Microsoft.</li>
          <li>لا نبيع بيانات Google أو Microsoft ولا نشاركها مع أحد، ولا نستعملها للإعلانات، ولا لتدريب نماذج الذكاء الاصطناعي.</li>
        </ul>
        <h2 className="font-bold">3. الجهات التي تعالج البيانات نيابة عنا</h2>
        <ul className="list-disc space-y-1 pr-5 text-[15px]">
          <li>Vercel لتشغيل الموقع، وSupabase لقاعدة البيانات والملفات، وResend لإيميلات النظام (مثل استعادة كلمة المرور).</li>
          <li>حين يطلب المستخدم قراءة ملف دعوى آلياً، يُرسل الملف إلى Anthropic (Claude) لاستخراج البيانات فقط، ولا يُستعمل لتدريب النماذج.</li>
        </ul>
        <h2 className="font-bold">4. الاحتفاظ والحذف</h2>
        <ul className="list-disc space-y-1 pr-5 text-[15px]">
          <li>تبقى بيانات المكتب ما دام حسابه قائماً، وتُحفظ 90 يوماً بعد انتهاء الاشتراك ثم تُحذف، ويمكن طلب نسخة منها قبل ذلك.</li>
          <li>لطلب حذف حسابك أو بياناتك، راسلنا عبر «الدعم» داخل المنصة أو على {CONTACT}.</li>
        </ul>
        <h2 className="font-bold">5. التواصل</h2>
        <p className="text-[15px]">{CONTACT} · وانظر أيضاً <Link href="/terms" className="underline">شروط الاستخدام</Link>.</p>
      </article>

      <article id="en" dir="ltr" className="space-y-4 rounded-2xl border border-line bg-white p-6 text-left leading-7 shadow-sm md:p-10">
        <div>
          <h1 className="text-2xl font-bold text-brand">{BRAND.name} Privacy Policy</h1>
          <p className="text-xs text-muted">Last updated {UPDATED}</p>
        </div>
        <p>{BRAND.name} ({BRAND.domain}) is a web platform for judicial-expertise and arbitration offices to manage their cases, appointments, correspondence, standard forms and reports.</p>
        <h2 className="font-bold">1. Data we store</h2>
        <ul className="list-disc space-y-1 pl-5 text-[15px]">
          <li>Account data: name and email address, and the office details the expert enters (name, address, phone, registration number).</li>
          <li>Work data entered by the office: cases and their parties, appointments, correspondence, uploaded files and an activity log.</li>
          <li>This data belongs to the office and is visible only to its authorised members.</li>
        </ul>
        <h2 className="font-bold">2. Connecting Gmail or Outlook</h2>
        <ul className="list-disc space-y-1 pl-5 text-[15px]">
          <li>Connecting a mailbox is optional. Each user connects their own mailbox from Settings by signing in on Google&apos;s or Microsoft&apos;s own page; {BRAND.name} never sees the password.</li>
          <li>We request one permission: <b>send email on the user&apos;s behalf</b> (Gmail: <code>gmail.send</code>; Outlook: <code>Mail.Send</code>), plus the connected address.</li>
          <li>{BRAND.name} does not read the mailbox, incoming messages or contacts, and does not delete anything.</li>
          <li>An email is sent only when the user clicks &quot;Send now&quot; and confirms. The case activity log keeps only the date, recipients and attachment names.</li>
          <li>The access token issued by Google or Microsoft is stored encrypted and used only to send those emails.</li>
          <li>Users can disconnect at any time (Settings › Email › Disconnect), which deletes the token immediately, or revoke access from their Google or Microsoft account security settings.</li>
          <li>We do not sell or share Google or Microsoft user data, and do not use it for advertising or to train AI models.</li>
          <li>{BRAND.name}&apos;s use and transfer of information received from Google APIs adheres to the <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.</li>
        </ul>
        <h2 className="font-bold">3. Service providers</h2>
        <ul className="list-disc space-y-1 pl-5 text-[15px]">
          <li>Vercel (hosting), Supabase (database and file storage), Resend (system emails such as password reset).</li>
          <li>When a user asks the platform to read a case file automatically, the file is sent to Anthropic (Claude) only to extract the case details; it is not used to train models.</li>
        </ul>
        <h2 className="font-bold">4. Retention and deletion</h2>
        <ul className="list-disc space-y-1 pl-5 text-[15px]">
          <li>Office data is kept while the account is active and for 90 days after the subscription ends, then deleted; a copy can be requested before that.</li>
          <li>To delete your account or data, contact us through Support in the platform or at {CONTACT}.</li>
        </ul>
        <h2 className="font-bold">5. Contact</h2>
        <p className="text-[15px]">{CONTACT}</p>
      </article>
    </main>
  );
}
