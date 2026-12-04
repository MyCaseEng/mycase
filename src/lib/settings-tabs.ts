// The tabs of the settings page, in one row; also listed under «الإعدادات» in the top bar and the side menu.
// The expert's templates show only for an office that practises expertise, the arbitrator's only for one that practises arbitration.
export const SETTINGS_TABS = [
  ["office", "بيانات المكتب"],
  ["team", "فريق العمل"],
  ["mail", "البريد الإلكتروني"],
  ["templates", "نماذج الخبير (قوالب Word)"],
  ["refs", "الأرقام المرجعية"],
  ["arb_templates", "نماذج المحكّم (قوالب Word)"],
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number][0];
export const tabsFor = (activities: string[]): SettingsTab[] =>
  SETTINGS_TABS.map(([k]) => k).filter(
    (k) => (k !== "templates" || activities.includes("expertise")) && (k !== "arb_templates" || activities.includes("arbitration"))
  );
export const tabLabel = (k: SettingsTab) => SETTINGS_TABS.find((t) => t[0] === k)![1];
export const settingsHref = (k: SettingsTab) => (k === "office" ? "/settings" : `/settings?tab=${k}`);
