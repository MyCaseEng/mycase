// The user guide: short tasks, each with its own page and a focused picture whose numbers match its steps.
// One source read by: the guide index, the task page, the "Start here" help window, and the pictures script (scripts/guide-shots.py).
export type Stage = "start" | "daily" | "report" | "arb-start" | "arb-work" | "arb-award";
export type Side = "expertise" | "arbitration";
export type IconName = "help" | "flag" | "user-plus" | "users" | "building" | "list" | "file" | "home" | "chart" | "plus" | "search" | "note" | "check" | "clock" | "calendar" | "coins" | "upload" | "folder" | "send" | "hash";
export type Shot = {
  path: string; clip: string; maxH?: number;
  fill?: [string, string][]; select?: [string, string | number][]; open?: string[]; click?: string[];
  mode?: "arbitration"; // the picture is taken on the arbitration side
  marks: string[];
};
export type GuideTask = { id: string; stage: Stage; also?: Stage[]; icon: IconName; title: string; who: string; intro: string; steps: string[]; notes?: string[]; href?: string; open?: string; shot: Shot };

// Two guides, kept apart: the expert's (expertise side) and the arbitrator's (arbitration side).
// A few office tasks (the team) belong to both and are listed in each.
export const STAGES: { id: Stage; side: Side; n: number; title: string; who: string }[] = [
  { id: "start", side: "expertise", n: 1, title: "البداية", who: "لمدير المكتب، مرة واحدة" },
  { id: "daily", side: "expertise", n: 2, title: "العمل اليومي", who: "للفريق، كل يوم" },
  { id: "report", side: "expertise", n: 3, title: "التقرير والتسليم", who: "عند إعداد التقرير وإيداعه" },
  { id: "arb-start", side: "arbitration", n: 1, title: "البداية", who: "للمحكّم، مرة واحدة" },
  { id: "arb-work", side: "arbitration", n: 2, title: "إدارة ملف التحكيم", who: "للمحكّم وأمين السر" },
  { id: "arb-award", side: "arbitration", n: 3, title: "الحكم وما بعده", who: "عند إقفال المرافعة وإصدار الحكم" },
];
export const SIDE_TITLE: Record<Side, string> = { expertise: "دليل الخبير", arbitration: "دليل المحكّم" };
export const stagesOf = (side: Side) => STAGES.filter((s) => s.side === side);
export const tasksOf = (stage: Stage) => [...GUIDE.filter((g) => g.stage === stage), ...GUIDE.filter((g) => g.also?.includes(stage))];
// the tasks of one guide, in order (a shared task appears in both)
export const guideOf = (side: Side) => stagesOf(side).flatMap((st) => tasksOf(st.id));
export const sideOfTask = (g: GuideTask): Side => STAGES.find((s) => s.id === g.stage)!.side;
export const guideImg = (id: string) => `/guide/${id}.webp`;

// the demo cases the pictures are taken from (fake data only)
const C1 = "/cases/00000000-0000-4000-8000-0000000000c1";
const SAMPLE = "/cases/00000000-0000-4000-8000-0000000000c6";
const ARB = "/cases/00000000-0000-4000-8000-0000000000a1";
const sec = (h: string) => `section:has(h2:has-text("${h}"))`;
const frm = (h: string) => `form:has(h2:has-text("${h}"))`;
const CARD = 'h1:has-text("بيانات الدعوى والأطراف") >> xpath=../..';
const DIALOG = "[role=dialog]";

export const GUIDE: GuideTask[] = [
  // ===== البداية =====
  {
    id: "create-office", stage: "start", icon: "flag", title: "إنشاء مكتبك", who: "مدير المكتب",
    intro: "بعد إنشاء حسابك تظهر صفحة «أهلاً بك في CaseOrder». املأ بيانات مكتبك:",
    steps: [
      "اسم المكتب كما يظهر في ترويسة المستندات.",
      "الدولة: تُختار مرة واحدة، فتظهر في الترويسة باسمها وعلمها، وتُكتب المبالغ بعملتها.",
      "نوع وتخصص الخبرة: هندسية، أو محاسبية، أو عقارية، أو غيرها.",
      "رقم قيد الخبير كما في شهادة القيد: يُطبع في الترويسة ويدخل في الرقم المرجعي.",
      "اسم الخبير: يُكتب تلقائيًا في توقيع كل الخطابات والمحاضر والتقارير.",
      "علّم الموافقة على شروط الاستخدام.",
      "«إنشاء المكتب»: يُنشأ مكتبك وتُضاف إليه دعوى نموذجية لتتعلّم عليها.",
    ],
    notes: ["يمكنك إنشاء أكثر من مكتب بالحساب نفسه، والتنقّل بينها من قائمة اسمك أعلى الصفحة."],
    shot: {
      path: "/welcome?new=1", clip: "form:has(input[name=reg])", maxH: 1100,
      fill: [["input[name=name]", "مكتب الخبرة الهندسية والتحكيم"], ["input[name=reg]", "1234"], ["input[name=display]", "م. سالم عبد الله"]],
      marks: ["input[name=name]", 'form button:has-text("دولة")', "select[name=specialty]", "input[name=reg]", "input[name=display]", "input[name=agree]", 'button:has-text("إنشاء المكتب")'],
    },
  },
  {
    id: "sample-case", stage: "start", icon: "file", title: "التعلّم على الدعوى النموذجية", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "دعوى ببيانات تجريبية أُضيفت لمكتبك لتجرّب كل شيء دون أن تخاف من الخطأ. افتحها من «الدعاوى»:",
    steps: [
      "الشارة تبيّن أنها دعوى نموذجية ببيانات تجريبية.",
      "عدّل بيانات أي طرف: الاسم، والوكيل، والبريد، والهاتف.",
      "أضف طرفًا ثالثًا إن وُجد (متدخل أو خصم مُدخل).",
      "عدّل بيانات الدعوى: الجهة، والدائرة، والتواريخ، والأمانة.",
    ],
    notes: ["تجوّل في أقسامها تحت هذه البطاقة: الأمانة، والمستندات، والأسئلة، والمواعيد، والحافظة.", "حين تنتهي احذفها من قسم «إجراءات الدعوى» في أسفل صفحتها."],
    shot: {
      path: SAMPLE, clip: CARD, maxH: 900,
      marks: ['text=دعوى نموذجية · بيانات تجريبية', `${CARD} >> button:has-text("✎") >> nth=0`, 'button:has-text("+ إضافة طرف")', 'button:has-text("✎ تعديل البيانات")'],
    },
  },
  {
    id: "office-data", stage: "start", icon: "building", title: "بيانات المكتب والترويسة", who: "مدير المكتب", href: "/settings", open: "الإعدادات",
    intro: "من «الإعدادات»، تبويب «بيانات المكتب». هذه البيانات تُطبع في ترويسة كل الخطابات والمحاضر والتقارير:",
    steps: [
      "اسم المكتب.",
      "اسم الخبير كما يوقّع في الخطابات والتقارير.",
      "رقم قيد الخبير.",
      "هاتف المكتب.",
      "بريد المكتب.",
      "العنوان: يُطبع في الترويسة، وفي المحاضر إن كان الاجتماع في مقر المكتب.",
      "«حفظ».",
    ],
    notes: ["الدولة ونوع الخبرة يُحدَّدان مرة واحدة عند إنشاء المكتب."],
    shot: {
      path: "/settings", clip: frm("بيانات المكتب"), maxH: 1100,
      marks: ["input[name=name]", "input[name=expert]", "input[name=expert_reg]", "input[name=phone]", "input[name=email]", "input[name=address]", `${frm("بيانات المكتب")} button:has-text("حفظ")`],
    },
  },
  {
    id: "ref-format", stage: "start", icon: "hash", title: "صيغة الرقم المرجعي", who: "مدير المكتب", href: "/settings?tab=refs", open: "الإعدادات",
    intro: "في «الإعدادات»، تبويب «الأرقام المرجعية»:",
    steps: [
      "صيغة الرقم المرجعي لصادر مكتبك، ويظهر تحتها مثال بالشكل النهائي.",
      "أزرار الإضافة: رقم القيد، ورمز المستند، والتسلسل، والسنة، ورقم الدعوى. اضغط ما تريد فيُضاف إلى الصيغة.",
      "«الصيغة القياسية» تعيد الصيغة المقترحة.",
      "«حفظ».",
    ],
    notes: ["التسلسل يبدأ من 001 مع كل سنة جديدة، والأرقام الصادرة سابقًا تبقى كما صدرت."],
    shot: {
      path: "/settings?tab=refs", clip: frm("الأرقام المرجعية"), maxH: 700,
      marks: ["input[name=refPattern]", 'button:has-text("+ رقم قيد الخبير")', 'button:has-text("الصيغة القياسية")', `${frm("الأرقام المرجعية")} button:has-text("حفظ")`],
    },
  },
  {
    id: "q-templates", stage: "start", icon: "file", title: "أسئلة الخبير ومهلة الرد", who: "مدير المكتب", href: "/settings?tab=templates", open: "الإعدادات",
    intro: "في «الإعدادات»، تبويب «نماذج الخبير (قوالب Word)»، أسفل الصفحة قسم «أسئلة الخبير»:",
    steps: [
      "مهلة الرد المقترحة بالأيام: تُكتب في خطاب الأسئلة وخطاب بدء المأمورية، وتعدّلها في كل خطاب.",
      "اسم قالب الأسئلة، مثل: مقاولات، إيجارات.",
      "أسئلة القالب: سؤال في كل سطر. تختاره لاحقًا عند إعداد خطابات الأسئلة داخل الدعوى.",
      "«حفظ».",
    ],
    shot: {
      path: "/settings?tab=templates", clip: frm("أسئلة الخبير"), maxH: 1100,
      marks: ["input[name=defaultReplyDays]", "input[name=tpl_name] >> nth=0", "textarea[name=tpl_body] >> nth=0", `${frm("أسئلة الخبير")} button:has-text("حفظ")`],
    },
  },
  {
    id: "word-templates", stage: "start", icon: "file", title: "قوالب Word الخاصة بمكتبك", who: "مدير المكتب", href: "/settings?tab=templates", open: "الإعدادات",
    intro: "تستعمل المنصة نماذجها القياسية تلقائيًا. وإن أردت صياغة مكتبك أو ترويسة جهة معيّنة، في «الإعدادات» تبويب «نماذج الخبير (قوالب Word)»:",
    steps: [
      "«تنزيل للاطلاع»: النموذج القياسي، لترى خاناته قبل أن تعدّ قالبك.",
      "«رفع قالب خاص بالمكتب»: ملف Word يحلّ محل النموذج القياسي في كل دعاوى مكتبك.",
      "قالب بترويسة جهة تكليف (مثل جمعية المهندسين): يُستعمل تلقائيًا لدعاوى تلك الجهة فقط.",
    ],
    shot: {
      path: "/settings?tab=templates", clip: sec("نماذج الخبير (قوالب Word)"), maxH: 620,
      marks: ['^a:has-text("تنزيل للاطلاع") >> nth=0', '^button:has-text("رفع قالب خاص بالمكتب") >> nth=0', `${sec("نماذج الخبير (قوالب Word)")} select >> nth=0`],
    },
  },
  {
    id: "add-member", stage: "start", also: ["arb-start"], icon: "user-plus", title: "إضافة عضو إلى الفريق", who: "مدير المكتب", href: "/settings?tab=team", open: "الإعدادات ‹ فريق العمل",
    intro: "مدير المكتب يُنشئ حسابات موظفيه بنفسه، دون حاجة إلى بريد إلكتروني. من «الإعدادات» ← تبويب «فريق العمل»:",
    steps: [
      "الاسم كما يظهر في الدعاوى والسجلات، مثل: م. أحمد.",
      "اسم الدخول بحروف لاتينية، فيصبح معرّف الدخول مثل ahmed@qat1234.",
      "الصفة: «موظف» يعمل على الدعاوى، و«مدير المكتب» يعمل عليها ويعيّن فريق كل دعوى أيضاً. الإعدادات والبريد وحذف الدعاوى والاشتراك تبقى للخبير وحده.",
      "«إنشاء الحساب»: تظهر كلمة مرور مؤقتة مرة واحدة؛ سلّمها للموظف، ويغيّرها عند أول دخول.",
    ],
    shot: {
      path: "/settings?tab=team", clip: sec("إضافة عضو إلى الفريق"), maxH: 520,
      fill: [["input[name=display]", "م. خالد السليطي"], ["input[name=user]", "khalid"]],
      marks: ["input[name=display]", "^input[name=user]", "^select[name=role]", '^button:has-text("إنشاء الحساب")'],
    },
  },
  {
    id: "manage-team", stage: "start", also: ["arb-start"], icon: "users", title: "إدارة الفريق", who: "مدير المكتب", href: "/settings?tab=team", open: "الإعدادات ‹ فريق العمل",
    intro: "في «الإعدادات» ← تبويب «فريق العمل»، بطاقة «أعضاء المكتب»، بجانب كل عضو:",
    steps: [
      "الصفة: «موظف» أو «مدير المكتب»، تغيّرها في أي وقت.",
      "«إيقاف»: يمنع الدخول بالحساب فورًا، وتبقى أعماله وسجلاته كما هي.",
      "«كلمة مرور جديدة»: إن نسي الموظف كلمة مروره.",
    ],
    notes: ["لكل دعوى يختار الخبير موظفي الإدارة والتواصل من قسم «فريق الإدارة والتواصل» في صفحتها، فيظهر عدد دعاوى كل موظف. الخبرة نفسها يؤديها الخبير."],
    shot: {
      path: "/settings?tab=team", clip: sec("أعضاء المكتب"), maxH: 600,
      marks: [`${sec("أعضاء المكتب")} select >> nth=0`, '^button:has-text("إيقاف") >> nth=0', '^button:has-text("كلمة مرور جديدة") >> nth=0'],
    },
  },

  // ===== العمل اليومي =====
  {
    id: "home", stage: "daily", icon: "home", title: "لوحة العمل اليومية", who: "الجميع", href: "/", open: "الصفحة الرئيسية",
    intro: "أول ما تراه كل يوم في «الصفحة الرئيسية»: ما يجب عمله الآن، مرتّبًا حسب الأولوية. ولكل سطر زر يأخذك إلى مكان معالجته:",
    steps: [
      "«متأخر، ابدأ به»: كل ما تجاوز موعده.",
      "«الردود التي لم تصل»: خطابات الأسئلة التي لم يكتمل ردّها، المتأخر منها أولًا.",
      "«يحتاج انتباهك»: تنبيهات قبل أن تتأخر، مثل اجتماع غدًا أو أمانة لم تُسجَّل.",
      "«المواعيد القادمة»: الاجتماعات والمعاينات والجلسات خلال 14 يومًا.",
      "«إخفاء»: يؤجّل التنبيه مدة تختارها، ويعود بعدها إن لم يُعالَج.",
    ],
    shot: {
      path: "/", clip: "main", maxH: 1500,
      marks: ['h2:has-text("متأخر")', 'h2:has-text("الردود التي لم تصل")', 'h2:has-text("يحتاج انتباهك")', 'h2:has-text("المواعيد القادمة")', 'button:has-text("إخفاء") >> nth=0'],
    },
  },
  {
    id: "lifecycle", stage: "daily", icon: "chart", title: "أين وصلت كل دعوى", who: "الجميع", href: "/", open: "الصفحة الرئيسية",
    intro: "في أسفل «الصفحة الرئيسية» قسم «دورة حياة الدعاوى»: كل دعوى في مرحلتها من المراحل السبع:",
    steps: [
      "اضغط العنوان لفتح القسم أو إغلاقه.",
      "عدد الدعاوى في كل مرحلة؛ اضغط مرحلة لتعرض دعاواها فقط.",
      "لكل دعوى: مرحلتها الحالية، والخطوة التالية، وما يحتاج انتباهك فيها.",
    ],
    shot: {
      path: "/", clip: "details", maxH: 900, open: ["details"],
      marks: ["details >> summary", "details button >> nth=0", "details a >> nth=0"],
    },
  },
  {
    id: "new-case", stage: "daily", icon: "plus", title: "إضافة دعوى من ملف PDF", who: "الجميع", href: "/cases/new", open: "دعوى جديدة",
    intro: "من «الدعاوى» اضغط «+ دعوى جديدة»:",
    steps: [
      "«استيراد من ملف PDF»: ارفع ملف الدعوى كاملًا، ولو كان الحكم التمهيدي في أي صفحة منه. تستخرج المنصة رقم الدعوى ونوعها والأطراف والمأمورية والجلسات والأمانة، فتراجعها وتصحّح ما يلزم قبل الحفظ.",
      "أو أدخل بيانات الدعوى يدويًا.",
    ],
    notes: ["إن كانت الدعوى مسجّلة مسبقًا تنبّهك المنصة. ولإضافة حكم جديد لدعوى موجودة استعمل «تحديث من PDF» في صفحتها."],
    shot: {
      path: "/cases/new", clip: "main", maxH: 420,
      marks: ['button:has-text("استيراد من ملف PDF")', 'button:has-text("أو أدخل الدعوى يدوياً")'],
    },
  },
  {
    id: "cases-list", stage: "daily", icon: "search", title: "البحث في الدعاوى وتصديرها", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "في «الدعاوى» كل دعاوى المكتب، مع الأطراف والفريق وحالة التقرير وموعد الجلسة:",
    steps: [
      "التبويبات: كل الدعاوى، أو النشطة، أو المسلّمة للمحكمة.",
      "البحث برقم الدعوى أو اسم طرف أو محامٍ أو قاضٍ.",
      "تصفية حسب جهة التكليف.",
      "«تصدير Excel»: القائمة كما تراها في ملف Excel.",
      "«+ دعوى جديدة».",
    ],
    shot: {
      path: "/cases", clip: "main", maxH: 900,
      marks: ['button:has-text("النشطة")', 'input[placeholder^="بحث"]', '^main select >> nth=0', '^button:has-text("تصدير Excel")', 'a:has-text("+ دعوى جديدة")'],
    },
  },
  {
    id: "case-data", stage: "daily", icon: "file", title: "بيانات الدعوى والأطراف", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "في أعلى صفحة كل دعوى تنبيهاتها، ثم بطاقة «بيانات الدعوى والأطراف»:",
    steps: [
      "✎ بجانب كل طرف: الاسم، والوكيل، والبريد، والهاتف. ومنها تُعبّأ الخطابات والبريد.",
      "«+ إضافة طرف» إن كان في الدعوى طرف ثالث.",
      "«✎ الجلسات»: موعد الجلسة القادمة، وما تقرّر في الجلسة السابقة.",
      "«✎ تعديل البيانات»: الجهة، والدائرة، والتواريخ، والأمانة، وقيمة المطالبة.",
    ],
    shot: {
      path: C1, clip: CARD, maxH: 900,
      marks: [`${CARD} >> button:has-text("✎") >> nth=0`, 'button:has-text("+ إضافة طرف")', 'button:has-text("✎ الجلسات")', 'button:has-text("✎ تعديل البيانات")'],
    },
  },
  {
    id: "questions", stage: "daily", icon: "send", title: "إرسال أسئلة الخبير للأطراف", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "داخل الدعوى، في قسم «أسئلة واستفسارات الخبير وردود الأطراف»، اضغط «+ إعداد خطابات الأسئلة»:",
    steps: [
      "اختر الأطراف: يُعدّ خطاب مستقل لكل طرف.",
      "تاريخ الخطاب.",
      "مهلة الرد بالأيام، فيُحسب آخر موعد للرد تلقائيًا.",
      "اختر قالب أسئلة جاهزًا من الإعدادات، أو اكتب الأسئلة.",
      "الأسئلة: سؤال في كل سطر.",
      "إصدار رقم مرجعي لكل خطاب من سجل المكتب.",
      "«إعداد الخطابات».",
    ],
    shot: {
      path: C1, clip: DIALOG, maxH: 1100, click: ['button:has-text("+ إعداد خطابات الأسئلة")'],
      marks: ["input[name=party] >> nth=0", "^input[name=letter_date]", "^input[name=days]", `^${DIALOG} select >> nth=0`, "textarea[name=questions]", "<input[name=with_ref]", 'button:has-text("إعداد الخطابات")'],
    },
  },
  {
    id: "replies", stage: "daily", icon: "check", title: "متابعة ردود الأطراف", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "بعد إعداد الخطابات يظهر سطر لكل طرف، فيه موعد الرد وحالته:",
    steps: [
      "«✓ تم الإرسال»: علّمه بعد إرسال الخطاب.",
      "«رد جزئي»: وصل جزء من الرد أو المستندات.",
      "«اكتمل الرد»: يُغلق التنبيه.",
      "📄 الخطاب بصيغة Word.",
      "✉ بريد جاهز يفتح في برنامج البريد وفيه الخطاب مرفقًا.",
      "✎ لتمديد المهلة أو تعديل الخطاب.",
    ],
    notes: ["الرد المتأخر يظهر في «الصفحة الرئيسية» حتى يُسجَّل أو تُمدَّد المهلة."],
    shot: {
      path: C1, clip: sec("أسئلة واستفسارات الخبير"), maxH: 600,
      marks: ['^button:has-text("✓ تم الإرسال") >> nth=0', '^button:has-text("رد جزئي") >> nth=0', '^button:has-text("اكتمل الرد") >> nth=0', '^button:has-text("📄") >> nth=0', '^button:has-text("✉") >> nth=0', `^${sec("أسئلة واستفسارات الخبير")} button:has-text("✎") >> nth=0`],
    },
  },
  {
    id: "events", stage: "daily", icon: "calendar", title: "إضافة اجتماع أو معاينة", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "داخل الدعوى، في قسم «المواعيد»، اضغط «+ موعد»:",
    steps: [
      "النوع: اجتماع أو معاينة.",
      "المدعوون: كل الأطراف أو طرف واحد.",
      "التاريخ.",
      "الوقت.",
      "المكان، مثل: مقر المكتب، أو موقع المشروع.",
      "رابط الموقع الجغرافي: الصق رابط خرائط Google (أو رابط Zoom للاجتماع عن بُعد)، فيصل للأطراف في بريد الدعوة، ويظهر في جدول المواعيد زرًا يفتح الخريطة.",
      "ملاحظة اختيارية.",
      "«حفظ».",
    ],
    notes: ["بعد الحفظ: «✉ إيميل» يجهّز دعوة الأطراف، ومحضر الموعد يُولَّد من «مستندات ونماذج الخبير»."],
    shot: {
      path: C1, clip: DIALOG, maxH: 900, click: ['button:has-text("+ موعد")'],
      fill: [["input[name=date]", "2026-12-08"], ["input[name=time]", "10:00"], ["input[name=place]", "موقع المشروع - لوسيل"], ["input[name=map_url]", "https://maps.app.goo.gl/AbCd1234"]],
      marks: ["select[name=type]", "select[name=invited]", "input[name=date]", "input[name=time]", "input[name=place]", "input[name=map_url]", "input[name=note]", `${DIALOG} button:has-text("حفظ")`],
    },
  },
  {
    id: "documents", stage: "daily", icon: "file", title: "توليد الخطابات والمحاضر (Word)", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "داخل الدعوى، في «مستندات ونماذج الخبير»، كل مستند يُولَّد ببيانات الدعوى وترويسة المكتب، من اليمين إلى اليسار:",
    steps: [
      "إخطار كل طرف ببدء المأمورية، ويظهر تحته رقمه المرجعي إن صدر.",
      "خطاب أسئلة واستفسارات الخبير لكل طرف.",
      "محضر كل اجتماع أو معاينة، بتاريخه ومكانه.",
      "كتب المحكمة: طلب تأجيل إيداع التقرير، أو إعادة تقدير الأمانة، أو كلاهما.",
    ],
    notes: ["اضغط أي مستند: تفتح معاينته أولًا، وتعدّل فيها ما تشاء قبل تنزيل ملف Word (انظر المهمة التالية)."],
    shot: {
      path: C1, clip: sec("مستندات ونماذج الخبير"), maxH: 700,
      marks: ['button:has-text("إخطار للمدعية") >> nth=0', 'button:has-text("أسئلة واستفسارات الخبير للمدعية")', 'button:has-text("محضر الاجتماع مع الأطراف")', 'button:has-text("طلب تأجيل موعد إيداع")'],
    },
  },
  {
    id: "edit-doc", stage: "daily", icon: "file", title: "معاينة أي نموذج وتعديله قبل التنزيل", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "كل نموذج قياسي (الإخطارات، الأسئلة، المحاضر، كتب المحكمة، التقرير، الحافظة المختصرة) يفتح أولًا في نافذة المعاينة:",
    steps: [
      "اضغط أي فقرة في الصفحة: يظهر نصها على اليمين، فعدّله كما تريد أو احذف الفقرة، ويبقى تنسيقها كما هو.",
      "عدّل الحقول المأخوذة من بيانات الدعوى (التاريخ، المخاطَب، الأطراف…): يتغير النص في الصفحة فورًا.",
      "الصفحة كما ستُطبع، بالترويسة والعلامة المائية. والحقول الناقصة تظهر باللون الأصفر.",
      "أسفل النافذة: ما ينقص من بيانات، ثم «إصدار رقم مرجعي ثم تنزيل Word» أو «تنزيل بدون رقم».",
    ],
    notes: ["التعديلات هنا للملف المنزَّل فقط ولا تغيّر بيانات الدعوى. و«↺ إرجاع النص الأصلي» يعيد الفقرة كما كانت."],
    shot: {
      path: C1, clip: DIALOG, maxH: 1000,
      click: ['button:has-text("أسئلة واستفسارات الخبير للمدعى عليها")', `${DIALOG} p[data-p]:has-text("نرجو مراعاة") >> nth=0`],
      marks: [`${DIALOG} textarea >> nth=0`, `${DIALOG} input >> nth=0`, `${DIALOG} p[data-p]:has-text("التاريخ:")`, `${DIALOG} button:has-text("تنزيل") >> nth=-1`],
    },
  },
  {
    id: "deposit", stage: "daily", icon: "coins", title: "تسجيل سداد الأمانة والأتعاب", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "داخل الدعوى، في قسم «الأمانة والأتعاب»، اضغط «+ تسجيل سداد الأمانة» حين يصلك إيصال المحكمة:",
    steps: [
      "الطرف الذي سدّد.",
      "المبلغ.",
      "تاريخ السداد.",
      "رقم الإيصال.",
      "صورة الإيصال أو ملفه.",
      "«حفظ»: يُحسب المسدَّد والباقي تلقائيًا في أعلى القسم.",
    ],
    notes: ["تنبّهك المنصة إن لم يُسجَّل سداد بعد ورود الدعوى، أو إن سُدّد جزء فقط. وعند صرف الأتعاب سجّلها من «+ تسجيل صرف الأتعاب»."],
    shot: {
      path: C1, clip: sec("الأمانة والأتعاب"), maxH: 1000, click: ['button:has-text("+ تسجيل سداد الأمانة")'],
      fill: [["input[name=receipt_no]", "TR-60214"]],
      marks: [`${sec("الأمانة والأتعاب")} select >> nth=0`, "input[name=amount]", "input[name=paid_on]", "input[name=receipt_no]", "input[name=file]", `${sec("الأمانة والأتعاب")} button:has-text("حفظ")`],
    },
  },
  {
    id: "schedule", stage: "daily", icon: "clock", title: "جدول المواعيد", who: "الجميع", href: "/schedule", open: "جدول المواعيد",
    intro: "في «جدول المواعيد» مواعيد كل الدعاوى يومًا بيوم:",
    steps: [
      "الاجتماعات والمعاينات القادمة.",
      "جلسات المحكمة في تبويب مستقل.",
      "«السابقة»: المواعيد التي مضت.",
    ],
    shot: {
      path: "/schedule", clip: "main", maxH: 700,
      marks: ['button:has-text("الاجتماعات والمعاينات")', 'button:has-text("الجلسات")', 'button:has-text("السابقة")'],
    },
  },
  {
    id: "support", stage: "daily", icon: "help", title: "طلب المساعدة من الدعم", who: "الجميع",
    intro: "زر «الدعم» في أعلى كل صفحة يصلك مباشرة بإدارة المنصة:",
    steps: [
      "النوع: مشكلة، أو اقتراح، أو استفسار، أو اشتراك.",
      "العنوان باختصار.",
      "التفاصيل. ويمكنك لصق صورة الشاشة مباشرة بـ Ctrl+V.",
      "إرفاق صورة أو ملف.",
      "«إرسال». والرد يظهر في النافذة نفسها.",
    ],
    notes: ["للاشتراك أو التجديد أو طلب نسخة من بيانات مكتبك راسلنا من هنا أيضًا."],
    shot: {
      path: "/", clip: DIALOG, maxH: 900, click: ['[aria-label="الدعم والمساعدة"]'],
      fill: [["input[name=subject]", "إضافة نموذج محضر تسليم موقع"]],
      marks: ["input[name=kind] >> nth=0", "input[name=subject]", "textarea[name=body]", 'button:has-text("إرفاق صورة أو ملف")', `${DIALOG} button:has-text("إرسال")`],
    },
  },

  // ===== التقرير والتسليم =====
  {
    id: "procedures", stage: "report", icon: "list", title: "إجراءات المأمورية لتقرير الخبرة", who: "الجميع", href: "/procedures", open: "إجراءات المأمورية",
    intro: "في «إجراءات المأمورية» القائمة المرقّمة لما قام به الخبير في الدعوى، تُبنى تلقائيًا من الإخطار والخطابات والمحاضر والردود:",
    steps: [
      "اختر الدعوى.",
      "ترقيم المستندات: حسب الطرف، أو حسب التسلسل الزمني.",
      "«+ إضافة إجراء» لم تسجّله المنصة.",
      "✎ لتعديل صياغة أي إجراء.",
      "⊘ لإخفاء ما لا يلزم في التقرير.",
      "«تصدير Word»: القائمة جاهزة لتُلصق في تقرير الخبرة.",
    ],
    shot: {
      path: "/procedures?case=00000000-0000-4000-8000-0000000000c1", clip: "main", maxH: 1000,
      marks: ["main select >> nth=0", "^main select >> nth=1", '^button:has-text("+ إضافة إجراء")', '^main button:has-text("✎") >> nth=0', '<main button:has-text("⊘") >> nth=0', '^button:has-text("تصدير Word")'],
    },
  },
  {
    id: "bundle", stage: "report", icon: "folder", title: "حافظة المستندات", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "داخل الدعوى، في «حافظة المستندات»: الفهرس المرتّب لما يُسلَّم للمحكمة مع التقرير:",
    steps: [
      "«أضِفها للفهرس»: تُضاف المستندات المعروفة من بيانات الدعوى تلقائيًا.",
      "▲▼ لترتيب المستندات داخل كل مجموعة.",
      "«+ إضافة مستند» لكل مستند قدّمه طرف.",
      "رابط الحافظة الكاملة (WeTransfer أو OneDrive أو Google Drive).",
      "«حفظ الرابط».",
      "«الحافظة المختصرة (Word)»: صفحة للفهرس، وصفحة للرابط مع رمز QR.",
    ],
    shot: {
      path: C1, clip: sec("حافظة المستندات"), maxH: 1250,
      marks: ['button:has-text("أضِفها للفهرس")', 'button:has-text("▲") >> nth=0', 'button:has-text("+ إضافة مستند")', 'input[placeholder^="https://we.tl"]', 'button:has-text("حفظ الرابط")', 'button:has-text("الحافظة المختصرة (Word)")'],
    },
  },
  {
    id: "final-files", stage: "report", icon: "upload", title: "رفع الملفات النهائية", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "في أسفل «حافظة المستندات»، بعد توقيع التقرير، ارفع ما أُودع فعلًا للمحكمة:",
    steps: [
      "التقرير الموقّع (PDF).",
      "الحافظة المختصرة (PDF).",
      "التقرير بصيغة Word، إن طُلب.",
    ],
    notes: ["تبقى هذه الملفات محفوظة في الدعوى، ويمكن فتحها أو استبدالها لاحقًا."],
    shot: {
      path: C1, clip: 'div:has(> div:text-is("الملف النهائي المودَع للمحكمة"))', maxH: 400,
      marks: ['label:has-text("رفع الملف") >> nth=0', 'label:has-text("رفع الملف") >> nth=1', 'label:has-text("رفع الملف") >> nth=2'],
    },
  },
  {
    id: "deliver", stage: "report", icon: "check", title: "تسليم التقرير للمحكمة", who: "الجميع", href: "/cases", open: "الدعاوى",
    intro: "داخل الدعوى، في قسم «إجراءات الدعوى»، اضغط «✓ تسليم التقرير للمحكمة»:",
    steps: [
      "تاريخ إيداع التقرير.",
      "«تأكيد التسليم»: تنتقل الدعوى إلى «المسلّمة للمحكمة»، وتتوقف تنبيهاتها.",
    ],
    notes: ["«تحديث من PDF» في القسم نفسه لإضافة حكم جديد في الدعوى، مثل إعادة المأمورية."],
    shot: {
      path: C1, clip: sec("إجراءات الدعوى"), maxH: 400, click: ['button:has-text("✓ تسليم التقرير للمحكمة")'],
      marks: [`${sec("إجراءات الدعوى")} input[type=date]`, 'button:has-text("تأكيد التسليم")'],
    },
  },
  {
    id: "refs", stage: "report", icon: "hash", title: "سجل الأرقام المرجعية", who: "الجميع", href: "/refs", open: "سجل الأرقام المرجعية",
    intro: "في «سجل الأرقام المرجعية» صادر المكتب كله، دون تكرار أو نسيان. تُصدر الأرقام تلقائيًا مع المستندات، أو يدويًا من هنا:",
    steps: [
      "نوع المستند.",
      "الدعوى، أو «بدون دعوى».",
      "وصف المستند.",
      "«إصدار»: يُعطى الرقم التالي في التسلسل.",
      "التصفية بالسنة والنوع والدعوى والموظف والحالة.",
      "البحث بالرقم أو الوصف أو الدعوى.",
      "«إلغاء»: الرقم لا يُحذف ولا يُعاد استخدامه، بل يُلغى ويبقى أثره.",
    ],
    shot: {
      path: "/refs", clip: "main", maxH: 1000,
      marks: ["select[name=category]", "select[name=case_id]", "^input[name=title]", '^main button:has-text("إصدار") >> nth=0', 'main select >> nth=2', 'input[placeholder^="بحث بالرقم"]', 'button:has-text("إلغاء") >> nth=0'],
    },
  },
  // ===== التحكيم =====
  {
    id: "arb-doors", stage: "arb-start", icon: "flag", title: "بوابتا الخبير والمحكّم", who: "الجميع", href: "/login", open: "صفحة الدخول",
    intro: "أول ما يظهر في case-order.com بابان. الحسابات واحدة خلفهما، والباب يحدد أسئلة إنشاء المكتب والجهة التي تُفتح أولاً:",
    steps: [
      "«خبير»: إنشاء مكتب خبرة كما هو، وفي آخره سؤال «هل تمارس التحكيم أيضاً؟».",
      "«محكّم»: محامٍ أو مهندس أو محاسب أو غيرهم، دون رقم قيد خبير، وفيه سؤال «هل أنت أيضاً خبير مقيّد؟».",
    ],
    notes: ["من يمارس الاثنين يجد أعلى الصفحة مفتاح «الخبرة | التحكيم»: لكل جهة صفحتها الرئيسية وملفاتها وتنبيهاتها، والحساب والفريق والبريد والاشتراك واحدة."],
    shot: { path: "/login", clip: "main section > div", maxH: 640, marks: ['button:has-text("خبير") >> nth=0', 'button:has-text("محكّم") >> nth=0'] },
  },
  {
    id: "arb-settings", stage: "arb-start", icon: "building", title: "تفعيل التحكيم وإعداداته", who: "صاحب المكتب", href: "/settings", open: "الإعدادات ‹ بيانات المكتب",
    intro: "مكتب الخبرة يضيف التحكيم من «الإعدادات» ← «بيانات المكتب» ← «نشاط المكتب». وبعد الحفظ تظهر في الصفحة نفسها خانات المحكّم:",
    steps: [
      "رقم قيد المحكّم، والصفة المهنية، ومراكز التحكيم المدرج فيها. يُطبع الاسم والصفة ورقم القيد في ترويسة نماذج التحكيم.",
      "مقر التحكيم ولغته والقانون الواجب التطبيق والعملة والمهل لا تُضبط هنا: تختلف من ملف لآخر، فتُحدَّد في كل ملف عند قيده حسب اتفاق التحكيم.",
      "«نماذج المحكّم (قوالب Word)»: تعمل النماذج القياسية تلقائيًا، ويمكنك رفع قالب مكتبك لأي نموذج فيحل محل القياسي.",
    ],
    shot: { path: "/settings", mode: "arbitration", clip: "form:has(input[name=arb_reg])", maxH: 900, marks: ["input[name=arb_reg]", "input[name=arb_profession]", "input[name=arb_centers]"] },
  },
  {
    id: "arb-new", stage: "arb-work", icon: "plus", title: "قيد طلب تحكيم وفحص التعارض", who: "المحكّم أو أمين السر", href: "/cases/new", open: "ملفات التحكيم ‹ طلب تحكيم جديد",
    intro: "من جهة «التحكيم» ← «ملفات التحكيم» ← «طلب تحكيم جديد»:",
    steps: [
      "الأطراف ووكلاؤهم: المحتكم والمحتكم ضده، طرف في كل سطر.",
      "«افحص الآن»: يبحث في كل دعاوى المكتب، خبرةً وتحكيماً، عن الأسماء نفسها، ثم تؤكد أنك راجعت النتيجة.",
      "التحكيم واتفاقه: حر أو مؤسسي، وعدد المحكّمين وصفتك، وتاريخ تسلّم المحتكم ضده الطلب (منه تبدأ الإجراءات — المادة 21)، ونص اتفاق التحكيم.",
    ],
    notes: ["النص الكامل لاتفاق التحكيم يُرفق بالحكم (المادة 31(3)) وبطلب التنفيذ (المادة 34(2))، فاحفظه كما ورد."],
    shot: { path: "/cases/new", mode: "arbitration", clip: "main form", maxH: 900, fill: [["textarea[name=claimants]", "شركة الرؤية للواجهات"], ["textarea[name=respondents]", "شركة الأمل للمقاولات"]], marks: ["textarea[name=claimants]", 'button:has-text("افحص الآن")', "select[name=arb_type]"] },
  },
  {
    id: "arb-file", stage: "arb-work", icon: "chart", title: "ملف التحكيم: المراحل والتنبيهات", who: "الجميع", href: "/cases", open: "ملفات التحكيم",
    intro: "صفحة كل ملف تبدأ بثلاثة أشياء:",
    steps: [
      "مهلة إصدار الحكم: تُحسب من اتفاق الأطراف، أو شهراً من إقفال باب المرافعة، مع التمديد وأيام الوقف (المادة 31(5)).",
      "مراحل التحكيم الاثنتا عشرة: تُعلَّم وحدها من بيانات الملف، والمرحلة الحالية بارزة.",
      "التنبيهات: كل ما قد يُعرّض الحكم للبطلان، كإخطار ناقص أو مذكرة لم تصل نسختها للطرف الآخر، باللون الأحمر.",
    ],
    shot: { path: ARB, mode: "arbitration", clip: sec("مراحل التحكيم"), maxH: 520, marks: [sec("مراحل التحكيم") + " li >> nth=0", sec("مراحل التحكيم") + " li.border-brand"] },
  },
  {
    id: "arb-notices", stage: "arb-work", icon: "send", title: "الإخطارات والمذكرات: حماية الحكم", who: "أمين السر", href: "/cases", open: "ملف التحكيم",
    intro: "من أسباب بطلان الحكم ألا يُخطر طرف إخطاراً صحيحاً، أو ألا يتمكن من عرض دفاعه (المادة 33(2)(ب)). لذلك:",
    steps: [
      "سجّل كل إخطار: لمن، ومتى، وبأي وسيلة، ودليل الاستلام. وبجانب كل جلسة وأمر إجرائي زر «سجّل: أُخطر الطرفان».",
      "سجّل كل مذكرة، وعلّم «أُرسلت نسخة للطرف الآخر»، وحدّد مهلة رده (المادتان 18 و24(5)).",
    ],
    shot: { path: ARB, mode: "arbitration", clip: sec("سجل الإخطارات"), maxH: 600, marks: [sec("سجل الإخطارات") + " li >> nth=0", '^' + sec("سجل الإخطارات") + ' button:has-text("+ إخطار")'] },
  },
  {
    id: "arb-award", stage: "arb-award", icon: "check", title: "إقفال المرافعة وقائمة التحقق قبل الحكم", who: "المحكّم", href: "/cases", open: "ملف التحكيم",
    intro: "في قسم «إقفال المرافعة وإصدار الحكم»:",
    steps: [
      "آخر موعد لإصدار الحكم وأساس حسابه.",
      "تواريخ الإقفال والتمديد والصدور والتسليم والإيداع: الحكم يُسلَّم لكل طرف خلال 15 يوماً (المادة 31(8))، ونسخته الإلكترونية للوزارة خلال أسبوعين (المادة 31(11)).",
      "قائمة التحقق: بيانات الحكم الإلزامية وأسباب البطلان، وما تتحقق منه المنصة تلقائياً من السجلات.",
    ],
    shot: { path: ARB, mode: "arbitration", clip: sec("إقفال المرافعة وإصدار الحكم"), maxH: 900, marks: [sec("إقفال المرافعة وإصدار الحكم") + " .bg-background >> nth=0", "input[name=closed_at]", sec("إقفال المرافعة وإصدار الحكم") + " ul li >> nth=0"] },
  },
  {
    id: "arb-docs", stage: "arb-work", icon: "file", title: "نماذج المحكّم", who: "المحكّم أو أمين السر", href: "/cases", open: "ملف التحكيم",
    intro: "أربعة عشر نموذجاً تُملأ من بيانات الملف: القبول والإفصاح، والإخطارات، والدعوة للاجتماع التمهيدي ومحضره، والأوامر الإجرائية، ووثيقة المهمة، وإخطار الجلسات ومحاضرها، وطلب مقدّم الأتعاب، وتعيين الخبير، وإقفال المرافعة، والحكم، وتسليمه، والتصحيح والتفسير.",
    steps: ["اختر النموذج، ثم المخاطَب أو الجلسة أو الأمر المعني.", "«معاينة وتعديل»: تعدّل أي فقرة، ثم تُصدر رقماً مرجعياً وتنزّل ملف Word."],
    shot: { path: ARB, mode: "arbitration", clip: sec("مستندات ونماذج المحكّم"), maxH: 700, marks: ['#docs button:has-text("قبول المهمة") >> nth=0', '#docs button:has-text("حكم التحكيم") >> nth=0'] },
  },
];
