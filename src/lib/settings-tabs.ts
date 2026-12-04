// The tabs of the settings page; also listed under «الإعدادات» in the top bar and the side menu.
// Three groups: the office (shared by both sides), the expertise settings, the arbitration settings.
export const SETTINGS_TABS = [
  ["office", "بيانات المكتب"],
  ["team", "فريق العمل"],
  ["mail", "البريد الإلكتروني"],
  ["refs", "الأرقام المرجعية والأسئلة"],
  ["templates", "نماذج الخبير (قوالب Word)"],
  ["arb_templates", "نماذج المحكّم (قوالب Word)"],
  ["arb", "المحكّم والملفات الجديدة"],
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number][0];
export const SETTINGS_GROUPS: { key: "office" | "expertise" | "arbitration"; label: string; sub: string; tabs: SettingsTab[] }[] = [
  { key: "office", label: "إعدادات المكتب", sub: "مشتركة بين الخبرة والتحكيم", tabs: ["office", "team", "mail"] },
  { key: "expertise", label: "إعدادات الخبرة", sub: "لدعاوى الخبرة فقط", tabs: ["templates", "refs"] },
  { key: "arbitration", label: "إعدادات التحكيم", sub: "لملفات التحكيم فقط", tabs: ["arb_templates", "arb"] },
];
// the groups an office sees: the office one, and one per activity it practises
// (an arbitration-only office keeps the reference-number pattern, under its arbitration settings)
export const groupsFor = (activities: string[]) =>
  SETTINGS_GROUPS.filter((g) => g.key === "office" || activities.includes(g.key)).map((g) =>
    g.key === "arbitration" && !activities.includes("expertise") ? { ...g, tabs: [...g.tabs, "refs" as SettingsTab] } : g
  );
export const tabLabel = (k: SettingsTab) => SETTINGS_TABS.find((t) => t[0] === k)![1];
export const settingsHref = (k: SettingsTab) => (k === "office" ? "/settings" : `/settings?tab=${k}`);
