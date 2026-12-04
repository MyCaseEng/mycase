// «دليل التواصل»: the categories, a first guess of the category from a name, and name matching (no server code here).
export type Contact = {
  id: string;
  name: string;
  category: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  person: string | null;
  person_phone: string | null;
  note: string | null;
};
export const CONTACT_CATS = ["مكتب محاماة", "شركة مقاولات", "مكتب استشاري", "جهة حكومية", "شركة خاصة", "مختبر", "مورّد", "فرد", "أخرى"];

export const normName = (n: string) =>
  n
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\(.*?\)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

export function guessCategory(name: string, opts: { lawyer?: boolean; kind?: string | null } = {}) {
  if (opts.lawyer || /محام|محاما|للمحاماة|law|legal|advocat/i.test(name)) return "مكتب محاماة";
  if (/وزار|هيئة|بلدي|اشغال|أشغال|كهرماء|مؤسسة حمد|حكوم|محكمة|نيابة|ministry|authority|ashghal|kahramaa/i.test(name)) return "جهة حكومية";
  if (/مختبر|laborator|\blab\b|testing/i.test(name)) return "مختبر";
  if (/استشار|consult/i.test(name)) return "مكتب استشاري";
  if (/مقاول|contract|construct/i.test(name)) return "شركة مقاولات";
  if (/مورد|توريد|supply|trading|تجار/i.test(name)) return "مورّد";
  if (opts.kind === "رجل" || opts.kind === "امرأة") return "فرد";
  if (/شرك|مؤسس|company|w\.?l\.?l|llc|group/i.test(name)) return "شركة خاصة";
  return "أخرى";
}
