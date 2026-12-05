/* eslint-disable @typescript-eslint/no-require-imports */
// MyCase standard forms (platform-wide, approved 2026.11.17).
// Writes public/forms/<kind>.docx. The platform fills the {{KEYS}} with the office's and the case's data
// (src/lib/forms.ts); an office that uploads its own template for a kind overrides the standard one.
//
// Regenerate:  node scripts/forms/build-forms.cjs && python3 scripts/forms/rtl_fix.py public/forms/*.docx && python3 scripts/forms/watermark.py public/forms/*.docx
// Needs the `docx` npm package (npm i -D docx). Each {{KEY}} sits whole inside one text run, so the filler finds it.
const fs = require("fs");
const path = require("path");
const D = require("docx");
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle, ShadingType, LevelFormat, Footer, PageNumber, TableLayoutType, TabStopType, LeaderType } = D;

const OUT = path.join(__dirname, "../../public/forms");
const FONT = { ascii: "Arial", hAnsi: "Arial", cs: "Arial" };
// the small touch: an antique-brass accent; the filler swaps BRASS for the office's country accent
const BRASS = "8F6D36";
const LIGHT = "C9B99E";
const SOFT = "F7F2EA";
const INK = "2B2B2B";
const W = 9000; // text width (DXA)
const DOTS = "……………………";

const run = (text, o = {}) => new TextRun({ text, rightToLeft: true, font: FONT, size: o.size ?? 24, sizeComplexScript: o.size ?? 24, bold: !!o.bold, boldComplexScript: !!o.bold, color: o.color });
const para = (text, o = {}) =>
  new Paragraph({
    bidirectional: true,
    // text paragraphs: justified on both edges (no stretched letters); in a right-to-left paragraph END = the left edge
    alignment: o.center ? AlignmentType.CENTER : o.left ? AlignmentType.END : AlignmentType.BOTH,
    spacing: { before: o.before ?? 0, after: o.after ?? 120, line: 340 },
    numbering: o.num ? { reference: o.num, level: 0 } : undefined,
    border: o.rule
      ? { bottom: { style: BorderStyle.SINGLE, size: 8, color: BRASS, space: 6 } }
      : o.bar
        ? { right: { style: BorderStyle.SINGLE, size: 24, color: BRASS, space: 8 } }
        : undefined,
    shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: "auto" } : undefined,
    indent: o.bar ? { start: 160 } : undefined,
    keepNext: !!o.keepNext,
    children: (Array.isArray(text) ? text : [text]).map((t) => (typeof t === "string" ? run(t, o) : t)),
  });
const head = (t) => para(t, { bold: true, size: 26, before: 240, after: 120, keepNext: true, bar: true, color: INK });
const ornament = (after = 200) => para([run("━━━━  ", { color: LIGHT, size: 18 }), run("◆", { color: BRASS, size: 18 }), run("  ━━━━", { color: LIGHT, size: 18 })], { center: true, after });

const letterhead = () => [
  para("{{LH_OFFICE}}", { center: true, bold: true, size: 32, after: 40, color: INK }),
  para("{{LH_LINE2}}", { center: true, size: 22, after: 40, color: "555555" }),
  para("{{LH_LINE3}}", { center: true, size: 20, after: 240, color: "777777", rule: true }),
];

const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NOB = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };
// date on the right edge, reference number on the far left edge of the same line
const dateRef = () => [
  new Table({
    visuallyRightToLeft: true,
    width: { size: W, type: WidthType.DXA },
    columnWidths: [W / 2, W / 2],
    borders: NOB,
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          new TableCell({ width: { size: W / 2, type: WidthType.DXA }, borders: NOB, children: [para("التاريخ: {{DATE}}", { after: 0 })] }),
          new TableCell({ width: { size: W / 2, type: WidthType.DXA }, borders: NOB, children: [para("الرقم المرجعي: {{REF}}", { left: true, after: 0 })] }),
        ],
      }),
    ],
  }),
  para("", { after: 160 }),
];

// «الخبير الهندسي / فلان بن فلان» — built by the platform from the office's expertise and the expert's name
// the expert signs under his name; no separate "signature: ……" line
const signLines = () => [para("{{SIGN}}", { left: true, bold: true, after: 40 })];
const signature = () => [para("وتفضلوا بقبول فائق الاحترام،", { before: 240, after: 360 }), ...signLines()];
const partiesBlock = () => [para("{{P1}}", { center: true, bold: true, after: 40 }), para("ضد", { center: true, after: 40 }), para("{{P2}}", { center: true, bold: true })];

function table(headers, rows, widths, rowH) {
  const ws = widths ?? headers.map(() => Math.floor(W / headers.length));
  const total = ws.reduce((a, b) => a + b, 0);
  const cell = (t, h, w) =>
    new TableCell({
      width: { size: w, type: WidthType.DXA },
      shading: h ? { type: ShadingType.CLEAR, fill: "EFE6D8", color: "auto" } : undefined,
      margins: { top: 80, bottom: 80, left: 100, right: 100 },
      children: [para(t, { bold: h, size: 22, after: 0, center: h })],
    });
  const line = { style: BorderStyle.SINGLE, size: 6, color: LIGHT };
  return new Table({
    visuallyRightToLeft: true,
    layout: TableLayoutType.FIXED,
    borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
    width: { size: total, type: WidthType.DXA },
    columnWidths: ws,
    rows: [headers, ...rows].map((r, i) => new TableRow({ tableHeader: i === 0, height: rowH && i ? { value: rowH, rule: "atLeast" } : undefined, children: r.map((t, k) => cell(t, i === 0, ws[k])) })),
  });
}
const gap = () => para("", { after: 80 });
// a white square; the platform swaps it for the QR code of the bundle link
const QR_PLACEHOLDER = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC", "base64");
const signRow = (a, b) => table([a, b], [["الاسم: " + DOTS, "الاسم: " + DOTS], ["التوقيع: " + DOTS, "التوقيع: " + DOTS]], [4500, 4500]);
// those present: whoever attends for each party (a company sends whoever represents it), plus spare rows
const attendees = () =>
  table(
    ["الاسم", "رقم البطاقة الشخصية", "الصفة", "رقم الهاتف", "التوقيع"],
    Array.from({ length: 6 }, () => ["", "", "", "", ""]),
    [2300, 1800, 1900, 1500, 1500],
    560
  );
// lines to write on by hand: a dotted line from the very start of the line to its very end
const writingLines = (n) =>
  Array.from({ length: n }, () =>
    new Paragraph({
      bidirectional: true,
      spacing: { before: 0, after: 200, line: 340 },
      tabStops: [{ type: TabStopType.END, position: W, leader: LeaderType.DOT }],
      children: [new TextRun({ text: "\t", rightToLeft: true, font: FONT, size: 24 })],
    })
  );
// end of the minutes: the expert signs on the right, those present sign on the left
function signBoth() {
  const half = W / 2;
  const cell = (kids) => new TableCell({ width: { size: half, type: WidthType.DXA }, borders: NOB, children: kids });
  return [
    para("", { after: 240 }),
    new Table({
      visuallyRightToLeft: true,
      layout: TableLayoutType.FIXED,
      width: { size: W, type: WidthType.DXA },
      columnWidths: [half, half],
      borders: NOB,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            cell([para("{{SIGN}}", { bold: true, after: 60 })]),
            cell([para("توقيع الحاضرين", { bold: true, left: true, after: 60 }), ...[1, 2, 3].map(() => para(DOTS + "………", { left: true, after: 120 }))]),
          ],
        }),
      ],
    }),
  ];
}
const toParty = () => [para("{{TO_LINE}}", { bold: true, after: 40 }), para("{{TO_SUB}}", { after: 240 })];
const toCourt = () => [para("{{COURT_LINE}}", { bold: true, after: 40 }), para("{{COURT_SUB}}", { after: 240 })];
const subject = (t) => para("الموضوع: " + t, { bold: true, after: 220, bar: true, fill: SOFT });
const hello = () => para("تحية طيبة وبعد،", { after: 160 });
const title = (t, sub) => [para(t, { center: true, bold: true, size: 34, after: 40, color: INK }), ornament(80), para(sub, { center: true, after: 240, color: "555555" })];
// the minutes carry their reference number on the far left, above the title
const refLine = () => [para("الرقم المرجعي: {{REF}}", { left: true, after: 120, color: "555555" })];
const PRELIM_OPEN = "بالإشارة إلى الحكم التمهيدي الصادر بتاريخ {{PRELIM}} بندبنا خبيراً في الدعوى المذكورة أعلاه، القائمة بين:";

const FORMS = {
  // 01
  start: () => [
    ...dateRef(), ...toParty(),
    subject("استلام التكليف وبدء أعمال الخبرة في الدعوى رقم {{CASE_NO}}"), hello(),
    para("نُفيدكم بأنه ورد إلينا بتاريخ {{RECEIVED}} تكليفٌ من {{AUTH}} بمباشرة أعمال الخبرة في الدعوى المذكورة أعلاه، القائمة بين:"),
    ...partiesBlock(),
    para("وقد بدأنا دراسة ملف الدعوى تمهيداً لتنفيذ المأمورية المحددة في الحكم التمهيدي، وسنوافيكم بمواعيد الاجتماعات والمعاينة في حينها.", { before: 160 }),
    para("لذا نرجو منكم تزويدنا، خلال {{DAYS}} من تاريخه، بما يلي:"),
    para("مذكرة موجزة بموقفكم في الدعوى وطلباتكم.", { num: "n1" }),
    para("المستندات التي تؤيد موقفكم، مرتبة ومرقّمة مع فهرس بها.", { num: "n1" }),
    para("بيانات التواصل المعتمدة (الهاتف والبريد الإلكتروني)، واسم من يمثلكم أمام الخبير مع سند التفويض.", { num: "n1" }),
    para("{{CONTACT_LINE}}", { before: 120 }),
    ...signature(),
  ],
  // 02
  questions: () => [
    ...dateRef(), ...toParty(),
    subject("أسئلة واستفسارات الخبير في الدعوى رقم {{CASE_NO}}"), hello(),
    para("في إطار المأمورية المسندة إلينا من {{AUTH}} في الدعوى المذكورة أعلاه، وبعد الاطلاع على ملف الدعوى، نرجو منكم الإجابة كتابةً عن الأسئلة التالية، مع إرفاق المستندات التي تؤيد كل إجابة:"),
    para("{{Q}}", { num: "n2" }),
    para("ونرجو مراعاة ما يلي:", { before: 160 }),
    para("أن تكون الإجابة بالترتيب نفسه، وأن يُشار أمام كل إجابة إلى رقم المستند الذي يؤيدها.", { num: "b" }),
    para("أن تُقدَّم المستندات مرتبة ومرقّمة مع فهرس بها، ونسخة إلكترونية منها إن أمكن.", { num: "b" }),
    para("أن تُرسَل الإجابة خلال {{DAYS}} من تاريخ هذا الخطاب، أي في موعد أقصاه {{DUE}}.", { num: "b" }),
    para("علماً بأن عدم الرد خلال المهلة المحددة سيُشار إليه في تقرير الخبرة، وستباشر الخبرة أعمالها بناءً على ما هو متاح من مستندات.", { before: 120 }),
    ...signature(),
  ],
  // a letter to a party, of any kind: free text (one paragraph per line)
  letter: () => [
    ...dateRef(), ...toParty(),
    subject("{{SUBJECT}} في الدعوى رقم {{CASE_NO}}"), hello(),
    para("{{BODY}}"),
    ...signature(),
  ],
  // a letter to a party that lists what is asked (documents, clarifications…) and when the reply is due
  letter_items: () => [
    ...dateRef(), ...toParty(),
    subject("{{SUBJECT}} في الدعوى رقم {{CASE_NO}}"), hello(),
    para("{{BODY}}"),
    para("{{Q}}", { num: "n2" }),
    para("{{DUE_LINE}}", { before: 160 }),
    ...signature(),
  ],
  // 03
  meeting: () => [
    ...refLine(), ...title("محضر الاجتماع", "في الدعوى رقم {{CASE_NO}} — {{AUTH}}"),
    para("في يوم {{DAY}} الموافق {{EV_DATE}}، على الساعة {{TIME}}، انعقد الاجتماع مع {{WITH}} في {{PLACE}} بدعوة من الخبير المنتدَب، تنفيذاً للمأمورية المحددة في الحكم التمهيدي الصادر بتاريخ {{PRELIM}}."),
    head("أولاً: الحاضرون"), attendees(),
    head("ثانياً: تفاصيل الاجتماع"),
    ...writingLines(14),
    para("وأُغلق المحضر على الساعة " + DOTS + "، وقُرئ على الحاضرين فوقّعوا عليه.", { before: 160 }),
    ...signBoth(),
  ],
  // 04
  inspection: () => [
    ...refLine(), ...title("محضر المعاينة", "في الدعوى رقم {{CASE_NO}} — {{AUTH}}"),
    para("في يوم {{DAY}} الموافق {{EV_DATE}}، على الساعة {{TIME}}، انتقل الخبير المنتدَب إلى {{PLACE}} لمعاينة {{TOPIC}}، تنفيذاً للمأمورية المحددة في الحكم التمهيدي، وذلك بعد إخطار الأطراف بتاريخ {{NOTIFIED}}."),
    head("أولاً: الحاضرون"), attendees(),
    head("ثانياً: تفاصيل المعاينة"),
    ...writingLines(14),
    para("وانتهت المعاينة على الساعة " + DOTS + "، وقُرئ المحضر على الحاضرين فوقّعوا عليه.", { before: 160 }),
    ...signBoth(),
  ],
  // 05
  postpone: () => [
    ...dateRef(), ...toCourt(),
    subject("طلب تأجيل موعد إيداع تقرير الخبرة في الدعوى رقم {{CASE_NO}}"), hello(),
    para(PRELIM_OPEN), ...partiesBlock(),
    para("والمحدد لنظرها جلسة {{HEARING}}، نفيد بأن أعمال الخبرة لا تزال جارية، وقد أُنجز منها حتى تاريخه ما يلي:", { before: 160 }),
    para("{{PROC}}", { num: "b" }),
    para("ونظراً لـ {{REASON}}، فإننا نلتمس من عدالتكم تأجيل موعد إيداع التقرير مدة {{PERIOD}}، حتى يتسنى لنا استكمال أعمال المأمورية على الوجه المطلوب.", { before: 120 }),
    ...signature(),
  ],
  // 06
  deposit: () => [
    ...dateRef(), ...toCourt(),
    subject("طلب إعادة تقدير أمانة الخبرة في الدعوى رقم {{CASE_NO}}"), hello(),
    para(PRELIM_OPEN), ...partiesBlock(),
    para("والذي قدّر أمانة الخبرة بمبلغ {{DEPOSIT}}، نفيد بأننا بعد دراسة ملف الدعوى وبنود المأمورية تبيّن لنا أن هذه الأمانة لا تتناسب مع حجم العمل المطلوب، وذلك للأسباب التالية:", { before: 160 }),
    para("{{REASONS}}", { num: "n3" }),
    para("لذا نلتمس من عدالتكم إعادة تقدير الأمانة لتصبح {{NEW_DEPOSIT}}، وإلزام {{PAYER}} بسداد الفرق وقدره {{DIFF}}.", { before: 120 }),
    ...signature(),
  ],
  // 07
  both: () => [
    ...dateRef(), ...toCourt(),
    subject("طلب تأجيل موعد إيداع التقرير وإعادة تقدير الأمانة في الدعوى رقم {{CASE_NO}}"), hello(),
    para(PRELIM_OPEN), ...partiesBlock(),
    para("والمحدد لنظرها جلسة {{HEARING}}، والمقدّرة أمانتها بمبلغ {{DEPOSIT}}، نفيدكم بما يلي:", { before: 160 }),
    para([run("أولاً: الأمانة. ", { bold: true }), run("تبيّن لنا بعد دراسة الملف أن الأمانة المقررة لا تتناسب مع حجم المأمورية، وذلك لـ {{REASON_DEP}}. لذا نلتمس إعادة تقديرها لتصبح {{NEW_DEPOSIT}}، وإلزام {{PAYER}} بسداد الفرق وقدره {{DIFF}}.")]),
    para([run("ثانياً: موعد الإيداع. ", { bold: true }), run("نظراً لما تقدّم{{REASON_EXTRA}}، نلتمس تأجيل موعد إيداع التقرير مدة {{PERIOD}} تبدأ من تاريخ سداد فرق الأمانة.")]),
    ...signature(),
  ],
  // 08
  receipt: () => [
    ...refLine(), ...title("محضر استلام مستندات", "في الدعوى رقم {{CASE_NO}} — {{AUTH}}"),
    para("في يوم {{DAY}} الموافق {{EV_DATE}}، استلم مكتب الخبير المنتدَب من " + DOTS + "، بصفته " + DOTS + "، المستندات التالية:"),
    table(["م", "بيان المستند", "أصل / صورة", "ورقي / إلكتروني", "عدد الصفحات"], [["1", DOTS, "……", "……", "……"], ["2", DOTS, "……", "……", "……"], ["3", DOTS, "……", "……", "……"], ["4", DOTS, "……", "……", "……"]], [700, 3900, 1400, 1600, 1400]),
    para("مجموع المستندات: …… مستنداً، في …… صفحة.", { before: 160 }),
    para("ويُقرّ المُسلِّم بأن هذه المستندات مقدّمة لغرض أعمال الخبرة في الدعوى المذكورة، وأن الأصول منها تُعاد إليه بعد انتهاء المأمورية بموجب محضر تسليم."),
    gap(), signRow("المُسلِّم", "المُستلِم عن المكتب"),
  ],
  // 09
  handover: () => [
    ...refLine(), ...title("محضر تسليم مستندات", "في الدعوى رقم {{CASE_NO}} — {{AUTH}}"),
    para("في يوم {{DAY}} الموافق {{EV_DATE}}، سلّم مكتب الخبير المنتدَب إلى " + DOTS + "، بصفته " + DOTS + "، المستندات التالية:"),
    table(["م", "بيان المستند", "أصل / صورة", "تاريخ استلامه أصلاً", "عدد الصفحات"], [["1", DOTS, "……", "……", "……"], ["2", DOTS, "……", "……", "……"], ["3", DOTS, "……", "……", "……"]], [700, 3800, 1400, 1700, 1400]),
    para("ويُقرّ المُستلِم باستلام المستندات المذكورة أعلاه كاملة وبحالتها التي سُلّمت بها.", { before: 160 }),
    gap(), signRow("المُسلِّم عن المكتب", "المُستلِم"),
  ],
  // 11 — the short documents bundle: index on the first page, the download link and its QR code on the second.
  // {{TABLE}} is replaced by the index table and the placeholder picture by the QR code (src/lib/bundle-doc.ts).
  bundle: () => [
    ...title("حافظة المستندات", "لتقرير الخبرة في الدعوى رقم {{CASE_NO}}"),
    para("المقدَّمة إلى {{AUTH}}", { center: true, after: 160 }),
    para("{{P1}}", { center: true, bold: true, after: 40 }),
    para("ضد", { center: true, after: 40 }),
    para("{{P2}}", { center: true, bold: true, after: 200 }),
    head("فهرس المستندات"),
    para("{{TABLE}}", { after: 0 }),
    new Paragraph({ bidirectional: true, pageBreakBefore: true, children: [] }),
    ...title("رابط تحميل المستندات", "الحافظة الكاملة لمستندات الدعوى ومرفقاتها"),
    para("{{LINK}}", { center: true, bold: true, before: 200, after: 360, color: BRASS }),
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.CENTER,
      spacing: { after: 160 },
      children: [new D.ImageRun({ type: "png", data: QR_PLACEHOLDER, transformation: { width: 200, height: 200 } })],
    }),
    para("امسح الرمز بكاميرا الجوال لفتح رابط التحميل مباشرة", { center: true, size: 20, color: "777777" }),
  ],
  // 10
  report: () => [
    ...title("تقرير الخبرة", "في الدعوى رقم {{CASE_NO}}"),
    para("المقدّم إلى {{AUTH}}{{CIRCUIT}}", { center: true, after: 40 }),
    ...dateRef(),
    head("الفصل الأول: المقدمة"),
    para("بيانات الدعوى: {{CASE_INFO}}", { num: "n4" }),
    para("أطراف الدعوى وممثلوهم: {{PARTIES_REP}}", { num: "n4" }),
    para("الحكم التمهيدي: صدر بتاريخ {{PRELIM}}، ومنطوقه فيما يخص الخبرة: " + DOTS, { num: "n4" }),
    para("المأمورية: بنودها كما وردت في الحكم:", { num: "n4" }),
    para("{{MISSION}}", { num: "b" }),
    head("الفصل الثاني: ملخص النزاع"),
    para("موجز الوقائع: " + DOTS, { num: "n5" }),
    para("طلبات {{SIDE1}}: " + DOTS, { num: "n5" }),
    para("دفاع {{SIDE2}}: " + DOTS, { num: "n5" }),
    head("الفصل الثالث: إجراءات الخبرة"),
    para("{{PROC}}", { num: "b" }),
    head("الفصل الرابع: المستندات المقدّمة"),
    para("{{ATT}}", { num: "b" }),
    head("الفصل الخامس: البحث والتحليل"),
    para("تُبحث كل نقطة من نقاط المأمورية بالترتيب، ولكل نقطة: الوقائع الثابتة، وموقف كل طرف منها، والمستندات ذات الصلة، ثم رأي الخبير ومبرراته."),
    para("النقطة 1: " + DOTS, { num: "b" }),
    para("النقطة 2: " + DOTS, { num: "b" }),
    head("الفصل السادس: النتيجة"),
    para("بناءً على ما تقدّم، انتهت الخبرة إلى ما يلي:"),
    para(DOTS, { num: "n6" }),
    para(DOTS, { num: "n6" }),
    para("ويبقى الأمر بعد ذلك لعدالة {{AUTH}} للفصل فيه بما تراه."),
    para([run("المرفقات: ", { bold: true }), run("محاضر الاجتماعات والمعاينة، الصور، المراسلات، وما يراه الخبير لازماً.")], { before: 120 }),
    para("", { after: 240 }),
    ...signLines(),
  ],
};


// ---------------- arbitration (Qatar Law No. 2 of 2017) ----------------
// Same letterhead and look as the expertise forms. {{SIGN}} is the arbitrator (or the tribunal) signing.
const arbHead = (t) => [...title(t, "{{ARB_NO}} — {{INST}}"), ...arbParties()];
const arbParties = () => [para("{{P1}}", { center: true, bold: true, after: 40 }), para("ضد", { center: true, after: 40 }), para("{{P2}}", { center: true, bold: true, after: 200 })];
const arbOpen = "في التحكيم رقم {{ARB_NO}} القائم بين:";
const twoSigns = (a, b) => signRow(a, b);
const arbSignTable = () =>
  table(["الصفة", "الاسم", "التوقيع"], [["{{SIGN_ROLE}}", "{{SIGN_NAME}}", ""], ["عضو الهيئة", DOTS, ""], ["عضو الهيئة", DOTS, ""]], [2600, 3600, 2800], 560);

const ARB_FORMS = {
  // إقرار قبول المهمة والإفصاح (المادة 11(3))
  arb_accept: () => [
    ...dateRef(), ...toParty(),
    subject("قبول مهمة التحكيم والإفصاح عن الاستقلال والحياد — {{ARB_NO}}"), hello(),
    para(arbOpen), ...partiesBlock(),
    para("أُفيدكم بقبولي مهمة {{MY_ROLE}} في النزاع المذكور أعلاه، الناشئ عن {{AGREEMENT_REF}}، والمتضمن اتفاق التحكيم الآتي نصه:", { before: 160 }),
    para("«{{AGREEMENT}}»", { bar: true, fill: SOFT }),
    head("أولاً: الاستقلال والحياد"),
    para("أُقرّ بأنني مستقل ومحايد تجاه أطراف النزاع ووكلائهم، وأنني سأؤدي المهمة بحياد تام، وأعامل الطرفين على قدم المساواة، وأهيئ لكل منهما فرصة كاملة ومتكافئة لعرض دعواه ودفاعه (المادة 18 من قانون التحكيم في المواد المدنية والتجارية رقم 2 لسنة 2017)."),
    head("ثانياً: الإفصاح"),
    para("عملاً بالمادة 11(3) من القانون، أُفصح عن الظروف التالية التي قد تثير شكوكاً حول استقلالي أو حيادي:"),
    para("{{DISCLOSURE}}", { num: "b" }),
    para("وأتعهد بالإفصاح كتابةً وفوراً عن أي ظرف من هذا النوع يطرأ أثناء إجراءات التحكيم."),
    head("ثالثاً: التفرغ والأتعاب"),
    para("أُقرّ بأن لديّ الوقت الكافي لإدارة إجراءات التحكيم وإصدار الحكم خلال المدة المتفق عليها أو المقررة قانوناً، وتُحدَّد الأتعاب والمصاريف وفق {{FEES_BASIS}}."),
    ...signature(),
  ],
  // إخطار الأطراف (تشكيل الهيئة، أو أي إخطار)
  arb_notice: () => [
    ...dateRef(), ...toParty(),
    subject("{{SUBJECT}} — {{ARB_NO}}"), hello(),
    para(arbOpen), ...partiesBlock(),
    para("{{BODY}}", { num: "n1", before: 160 }),
    para("ويُعدّ هذا الإخطار مستلَماً وفقاً لأحكام المادة 4 من القانون، وتبدأ أي مهلة مذكورة فيه من اليوم التالي لاستلامه.", { before: 120 }),
    ...signature(),
  ],
  // دعوة لاجتماع تمهيدي
  arb_invite: () => [
    ...dateRef(), ...toParty(),
    subject("دعوة لحضور الاجتماع التمهيدي — {{ARB_NO}}"), hello(),
    para(arbOpen), ...partiesBlock(),
    para("تدعوكم هيئة التحكيم إلى حضور الاجتماع التمهيدي، يوم {{DAY}} الموافق {{EV_DATE}}، الساعة {{TIME}}، في {{PLACE}}، وذلك لبحث ما يلي:", { before: 160 }),
    para("{{AGENDA}}", { num: "n2" }),
    para("ونرجو موافاتنا قبل الاجتماع بأسماء من سيحضر عنكم وسندات تفويضهم (المادة 24(6))، وبمقترحاتكم بشأن الجدول الزمني. وفي حال تعذّر الحضور، يُرجى إبلاغنا كتابةً قبل الموعد بوقت كافٍ.", { before: 120 }),
    ...signature(),
  ],
  // محضر الاجتماع التمهيدي
  arb_prelim: () => [
    ...arbHead("محضر الاجتماع التمهيدي"),
    para("في يوم {{DAY}} الموافق {{EV_DATE}}، الساعة {{TIME}}، انعقد الاجتماع التمهيدي في {{PLACE}}، برئاسة {{TRIBUNAL}}."),
    head("أولاً: الحاضرون"), attendees(),
    head("ثانياً: ما تم بحثه والاتفاق عليه"),
    para("اتفاق التحكيم وصحته واختصاص الهيئة: " + DOTS, { num: "n3" }),
    para("مقر التحكيم: {{SEAT}} — لغة التحكيم: {{LANG}} — القانون الواجب التطبيق: {{LAW}}", { num: "n3" }),
    para("قواعد الإجراءات: {{RULES}}", { num: "n3" }),
    para("طريقة الإخطارات والمراسلات المعتمدة وعناوين الأطراف: " + DOTS, { num: "n3" }),
    para("الجدول الزمني لتبادل المذكرات والجلسات: يصدر به الأمر الإجرائي رقم 1.", { num: "n3" }),
    para("مقدّم الأتعاب والمصاريف وطريقة سداده: " + DOTS, { num: "n3" }),
    para("الشهود والخبراء والمستندات: " + DOTS, { num: "n3" }),
    para("مهلة إصدار الحكم: {{AWARD_TERM}}", { num: "n3" }),
    head("ثالثاً: ملاحظات الأطراف"),
    ...writingLines(6),
    para("وأُغلق المحضر الساعة " + DOTS + "، وتُرسل نسخة منه إلى كل طرف (المادة 24(4)).", { before: 160 }),
    ...signBoth(),
  ],
  // أمر إجرائي
  arb_order: () => [
    ...arbHead("أمر إجرائي رقم {{PO_NO}}"),
    para("التاريخ: {{DATE}} — الرقم المرجعي: {{REF}}", { center: true, after: 200, color: "555555" }),
    para("إن هيئة التحكيم، بعد الاطلاع على اتفاق التحكيم، وعلى أحكام قانون التحكيم في المواد المدنية والتجارية رقم 2 لسنة 2017، ولا سيما المادتين 18 و19 منه{{AFTER}}، تقرر ما يلي:"),
    para("{{ORDERS}}", { num: "n4" }),
    head("الجدول الزمني"),
    para("{{TIMETABLE}}", { num: "b" }),
    head("أحكام عامة"),
    para("تُرسل كل مذكرة أو مستند يقدّمه أحد الطرفين إلى الهيئة وإلى الطرف الآخر في الوقت نفسه (المادة 24(5)).", { num: "n5" }),
    para("تُعدّ المراسلات بالبريد الإلكتروني على العناوين المعتمدة مستلَمة في تاريخ إرسالها ما لم ترد رسالة خطأ آلية، وتُحسب المهل وفق المادة 4 من القانون.", { num: "n5" }),
    para("يُقدَّم أي طلب لتمديد مهلة كتابةً ومسبَّباً قبل انقضائها، وللهيئة أن تعدّل هذا الجدول بعد سماع الطرفين.", { num: "n5" }),
    para("", { after: 240 }),
    ...signLines(),
  ],
  // وثيقة المهمة (مشارطة التحكيم)
  arb_tor: () => [
    ...arbHead("وثيقة المهمة"),
    head("أولاً: الأطراف ووكلاؤهم وعناوينهم"),
    para("{{PARTIES_FULL}}", { num: "b" }),
    head("ثانياً: هيئة التحكيم"),
    para("{{TRIBUNAL_FULL}}", { num: "b" }),
    head("ثالثاً: اتفاق التحكيم"),
    para("«{{AGREEMENT}}» — {{AGREEMENT_REF}}", { bar: true, fill: SOFT }),
    head("رابعاً: المقر واللغة والقانون الواجب التطبيق"),
    para("مقر التحكيم: {{SEAT}}؛ لغة التحكيم: {{LANG}}؛ القانون الواجب التطبيق على الموضوع: {{LAW}}؛ القواعد الإجرائية: {{RULES}}.{{AMIABLE}}"),
    head("خامساً: موجز النزاع وطلبات الأطراف"),
    para("موضوع النزاع: {{SUBJECT}}", { num: "n6" }),
    para("طلبات المحتكم: " + DOTS, { num: "n6" }),
    para("طلبات المحتكم ضده ودفوعه: " + DOTS, { num: "n6" }),
    para("قيمة المطالبة: {{CLAIM}}", { num: "n6" }),
    head("سادساً: المسائل المطلوب الفصل فيها"),
    ...writingLines(5),
    head("سابعاً: الإجراءات والإخطارات"),
    para("تسير الإجراءات وفق الأمر الإجرائي رقم 1 وما يليه، وتكون الإخطارات على العناوين المذكورة أعلاه وفقاً للمادة 4 من القانون.", { num: "b" }),
    para("مهلة إصدار الحكم: {{AWARD_TERM}}.", { num: "b" }),
    para("الأتعاب والمصاريف: " + DOTS, { num: "b" }),
    head("ثامناً: التوقيعات"),
    table(["الصفة", "الاسم", "التوقيع", "التاريخ"], [["المحتكم أو وكيله", "", "", ""], ["المحتكم ضده أو وكيله", "", "", ""], ["{{SIGN_ROLE}}", "{{SIGN_NAME}}", "", ""], ["عضو الهيئة", "", "", ""], ["عضو الهيئة", "", "", ""]], [2400, 2800, 2000, 1800], 560),
  ],
  // إخطار بموعد جلسة (المادة 24(3))
  arb_hearing: () => [
    ...dateRef(), ...toParty(),
    subject("إخطار بموعد {{EV_TYPE}} — {{ARB_NO}}"), hello(),
    para(arbOpen), ...partiesBlock(),
    para("تُخطركم هيئة التحكيم بانعقاد {{EV_TYPE}} يوم {{DAY}} الموافق {{EV_DATE}}، الساعة {{TIME}}، في {{PLACE}}، وذلك لـ {{PURPOSE}}.", { before: 160 }),
    para("ونرجو الحضور أو إيفاد من يمثلكم بموجب تفويض (المادة 24(6))، مع إحضار ما يلزم من مستندات أو شهود أو خبراء سبق الإعلان عنهم."),
    para("وفي حال تخلّف أحد الطرفين عن الحضور بعد إخطاره إخطاراً صحيحاً، يجوز للهيئة الاستمرار في الإجراءات وإصدار الحكم بناءً على عناصر الإثبات الموجودة أمامها (المادة 25(3))."),
    ...signature(),
  ],
  // محضر جلسة تحكيم (المادة 24(4))
  arb_minutes: () => [
    ...arbHead("محضر {{EV_TYPE}} رقم {{MEET_NO}}"),
    para("في يوم {{DAY}} الموافق {{EV_DATE}}، الساعة {{TIME}}، انعقدت {{EV_TYPE}} في {{PLACE}}، بحضور {{TRIBUNAL}}، وبعد التحقق من إخطار الطرفين بموعدها بتاريخ {{NOTIFIED}}."),
    head("أولاً: الحاضرون"), attendees(),
    head("ثانياً: وقائع الجلسة"),
    ...writingLines(12),
    head("ثالثاً: قرارات الهيئة"),
    ...writingLines(4),
    para("الموعد التالي: " + DOTS, { before: 120 }),
    para("وأُغلق المحضر الساعة " + DOTS + "، وتُرسل نسخة منه إلى كل طرف (المادة 24(4)).", { before: 120 }),
    ...signBoth(),
  ],
  // طلب مقدّم الأتعاب والمصاريف
  arb_advance: () => [
    ...dateRef(), ...toParty(),
    subject("طلب سداد مقدّم أتعاب ومصاريف التحكيم — {{ARB_NO}}"), hello(),
    para(arbOpen), ...partiesBlock(),
    para("تطلب هيئة التحكيم سداد مقدّم أتعاب ومصاريف التحكيم على النحو الآتي:", { before: 160 }),
    para("المبلغ المطلوب من {{PAYER}}: {{AMOUNT}}.", { num: "n1" }),
    para("آخر موعد للسداد: {{DUE}}.", { num: "n1" }),
    para("طريقة السداد: {{PAY_HOW}}.", { num: "n1" }),
    para("ويُحتسب هذا المبلغ من المصاريف والأتعاب التي يحدد الحكم الطرف الملزم بها نهائياً وطريقة أدائها (المادة 31(4)). وإن لم يُسدَّد أحد الطرفين حصته، جاز للطرف الآخر سدادها حتى لا تتعطل الإجراءات.", { before: 120 }),
    ...signature(),
  ],
  // قرار تعيين خبير (المادة 26)
  arb_expert: () => [
    ...arbHead("قرار هيئة التحكيم بتعيين خبير"),
    para("التاريخ: {{DATE}} — الرقم المرجعي: {{REF}}", { center: true, after: 200, color: "555555" }),
    para("عملاً بالمادة 26 من قانون التحكيم، تقرر هيئة التحكيم تعيين {{EXPERT}} خبيراً لتقديم تقرير مكتوب في المسائل الآتية:"),
    para("{{MANDATE}}", { num: "n2" }),
    para("على أن يودع الخبير تقريره في موعد أقصاه {{DUE}}.", { before: 120 }),
    para("وعلى الطرفين تقديم ما يطلبه الخبير من معلومات، وتمكينه من الاطلاع على المستندات والأماكن ذات الصلة. وتُرسل الهيئة نسخة من التقرير إلى كل طرف، ولكل منهما إبداء رأيه فيه ومناقشة الخبير في جلسة (المادة 26(2) و(3)). وتُدفع أتعاب الخبير ومصاريفه على النحو الآتي: {{EXPERT_FEES}}."),
    para("", { after: 240 }),
    ...signLines(),
  ],
  // قرار إقفال باب المرافعة
  arb_close: () => [
    ...arbHead("قرار إقفال باب المرافعة"),
    para("التاريخ: {{DATE}} — الرقم المرجعي: {{REF}}", { center: true, after: 200, color: "555555" }),
    para("بعد أن قدّم الطرفان مذكراتهما ومستنداتهما، ومُكّن كل منهما من عرض دعواه ودفاعه والرد على ما قدّمه الطرف الآخر، تقرر هيئة التحكيم إقفال باب المرافعة اعتباراً من {{CLOSED}}، وحجز النزاع لإصدار الحكم."),
    para("ويصدر الحكم في موعد أقصاه {{AWARD_DUE}}، ما لم تُمدَّد المهلة وفق المادة 31(5). ويجوز للهيئة قبل إصدار الحكم إعادة فتح باب المرافعة إن رأت ذلك ضرورياً (المادة 31(6))."),
    para("", { after: 240 }),
    ...signLines(),
  ],
  // هيكل حكم التحكيم (المادة 31)
  arb_award: () => [
    ...title("حكم تحكيم", "{{ARB_NO}} — {{INST}}"),
    para("صدر في: {{SEAT}} — بتاريخ: {{DATE}}", { center: true, after: 200 }),
    head("أولاً: الأطراف"),
    para("{{PARTIES_FULL}}", { num: "b" }),
    head("ثانياً: هيئة التحكيم"),
    para("{{TRIBUNAL_FULL}}", { num: "b" }),
    head("ثالثاً: اتفاق التحكيم"),
    para("«{{AGREEMENT}}» — {{AGREEMENT_REF}}", { bar: true, fill: SOFT }),
    para("مقر التحكيم: {{SEAT}}؛ لغة التحكيم: {{LANG}}؛ القانون الواجب التطبيق: {{LAW}}."),
    head("رابعاً: الإجراءات"),
    para("{{PROC}}", { num: "b" }),
    head("خامساً: طلبات الأطراف وأقوالهم ومستنداتهم"),
    para("طلبات المحتكم: " + DOTS, { num: "n3" }),
    para("دفاع المحتكم ضده وطلباته: " + DOTS, { num: "n3" }),
    para("المستندات وعناصر الإثبات: " + DOTS, { num: "n3" }),
    head("سادساً: الأسباب"),
    para("تُبحث المسائل محل الفصل بالترتيب: الاختصاص (إن دُفع به)، ثم كل طلب، مع بيان الوقائع الثابتة والأدلة وتطبيق القانون الواجب التطبيق وشروط العقد والأعراف التجارية (المادة 28)."),
    ...writingLines(8),
    head("سابعاً: المنطوق"),
    para("لهذه الأسباب، حكمت هيئة التحكيم بما يلي:"),
    para(DOTS, { num: "n4" }),
    para(DOTS, { num: "n4" }),
    head("ثامناً: المصاريف والأتعاب"),
    para("مصاريف التحكيم وأتعابه: " + DOTS + "، ويتحملها " + DOTS + "، وتؤدّى على النحو الآتي: " + DOTS + " (المادة 31(4))."),
    head("تاسعاً: التوقيعات"),
    para("صدر هذا الحكم وتُسلَّم نسخة موقّعة منه لكل طرف خلال خمسة عشر يوماً من صدوره (المادة 31(8))، ويُرفق به اتفاق التحكيم."),
    arbSignTable(),
    para("وإن امتنع أحد أعضاء الهيئة عن التوقيع، يُذكر هنا سبب ذلك: " + DOTS + " (المادة 31(1)).", { before: 120 }),
  ],
  // إخطار بصدور الحكم وتسليم نسخة منه
  arb_award_notice: () => [
    ...dateRef(), ...toParty(),
    subject("تسليم نسخة موقّعة من حكم التحكيم — {{ARB_NO}}"), hello(),
    para(arbOpen), ...partiesBlock(),
    para("نُرفق لكم نسخة موقّعة من حكم التحكيم الصادر بتاريخ {{AWARD_DATE}} في النزاع المذكور أعلاه، عملاً بالمادة 31(8) من قانون التحكيم.", { before: 160 }),
    para("ولكل طرف، خلال سبعة أيام من استلام الحكم ومع إخطار الطرف الآخر، أن يطلب من الهيئة تصحيح ما وقع فيه من أخطاء مادية أو حسابية، أو تفسيره إن اتفق الأطراف على ذلك، أو إصدار حكم إضافي فيما أُغفل الفصل فيه من طلبات قُدّمت أثناء الإجراءات (المادة 32)."),
    para("ويُرجى التوقيع بما يفيد الاستلام وتاريخه على نسخة هذا الخطاب وإعادتها إلى الهيئة."),
    ...signature(),
    gap(), twoSigns("المُستلِم", "تاريخ الاستلام"),
  ],
  // قرار تصحيح أو تفسير أو حكم إضافي (المادة 32)
  arb_correction: () => [
    ...arbHead("{{DECISION_TITLE}}"),
    para("التاريخ: {{DATE}} — الرقم المرجعي: {{REF}}", { center: true, after: 200, color: "555555" }),
    para("بعد الاطلاع على حكم التحكيم الصادر بتاريخ {{AWARD_DATE}}، وعلى {{REQUEST_LINE}}، وبعد إخطار الطرف الآخر، وعملاً بالمادة 32 من قانون التحكيم، تقرر هيئة التحكيم ما يلي:"),
    ...writingLines(8),
    para("ويُعدّ هذا القرار جزءاً متمماً لحكم التحكيم، ويُخطر به الطرفان.", { before: 120 }),
    para("", { after: 240 }),
    ...signLines(),
  ],
};
Object.assign(FORMS, ARB_FORMS);

// numbers and bullets start right at the line's edge (like the text), the item's text a short step after
const numCfg = (ref, fmt) => ({
  reference: ref,
  levels: [{ level: 0, format: fmt, text: fmt === LevelFormat.BULLET ? "•" : "%1.", alignment: AlignmentType.START, style: { paragraph: { indent: { start: 360, hanging: 360 } }, run: { font: "Arial" } } }],
});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [kind, body] of Object.entries(FORMS)) {
    const doc = new Document({
      styles: { default: { document: { run: { font: "Arial", size: 24, rightToLeft: true } } } },
      numbering: { config: [numCfg("b", LevelFormat.BULLET), ...["n1", "n2", "n3", "n4", "n5", "n6"].map((r) => numCfg(r, LevelFormat.DECIMAL))] },
      sections: [
        {
          properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1100, bottom: 1100, left: 1450, right: 1450 } } },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  bidirectional: true,
                  alignment: AlignmentType.CENTER,
                  border: { top: { style: BorderStyle.SINGLE, size: 4, color: LIGHT, space: 6 } },
                  children: [new TextRun({ children: ["صفحة ", PageNumber.CURRENT, " من ", PageNumber.TOTAL_PAGES], font: FONT, size: 18, rightToLeft: true, color: "888888" })],
                }),
              ],
            }),
          },
          children: [...letterhead(), ...body()],
        },
      ],
    });
    fs.writeFileSync(path.join(OUT, `${kind}.docx`), await Packer.toBuffer(doc));
  }
  console.log("forms written to", OUT);
})();
