// «المراسلات الإجرائية» of an expertise case: the kinds of letters to the parties (no server code here).
import type { QLetter } from "@/lib/cases";

export type CorrKind = "questions" | "start" | "docs_request" | "clarify" | "minutes" | "event" | "reminder" | "other";
export const CORR_KINDS: [CorrKind, string][] = [
  ["questions", "أسئلة واستفسارات الخبير"],
  ["start", "إخطار بدء المأمورية"],
  ["docs_request", "طلب مستندات إضافية"],
  ["clarify", "طلب توضيحات"],
  ["minutes", "إرسال محضر للأطراف"],
  ["other", "أخرى"],
];
export const isQuestions = (l: QLetter) => !l.kind || l.kind === "questions";
export const needsReply = (l: QLetter) => l.needs_reply !== false;
// a reminder is kept with the letter it follows: body = "ref:<letter id>"
export const reminderOf = (l: QLetter) => (l.kind === "reminder" && l.body?.startsWith("ref:") ? l.body.slice(4) : null);
export const corrLabel = (l: QLetter) =>
  l.kind === "reminder" ? "تذكير" : l.kind === "other" || l.kind === "event" ? l.title || "مراسلة" : CORR_KINDS.find(([k]) => k === (l.kind ?? "questions"))?.[1] ?? "مراسلة";
