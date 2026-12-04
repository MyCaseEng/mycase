// «المراسلات الإجرائية» of an expertise case: the kinds of letters to the parties (no server code here).
import type { QLetter } from "@/lib/cases";

export type CorrKind = "questions" | "start" | "docs_request" | "clarify" | "minutes" | "event" | "other";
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
export const corrLabel = (l: QLetter) =>
  l.kind === "other" || l.kind === "event" ? l.title || "مراسلة" : CORR_KINDS.find(([k]) => k === (l.kind ?? "questions"))?.[1] ?? "مراسلة";
