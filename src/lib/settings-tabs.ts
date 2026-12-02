// The tabs of the settings page; also listed under «الإعدادات» in the top bar and the side menu.
export const SETTINGS_TABS = [
  ["office", "بيانات المكتب"],
  ["team", "فريق العمل"],
  ["refs", "الأرقام المرجعية والأسئلة"],
  ["templates", "قوالب Word"],
  ["mail", "البريد الإلكتروني"],
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number][0];
export const settingsHref = (k: SettingsTab) => (k === "office" ? "/settings" : `/settings?tab=${k}`);
