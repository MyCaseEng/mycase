// Parties of one side: numbered when the same role repeats («المستأنف ضده الأول، الثاني…»), and grouped when they
// are addressed together — they share one lawyer, or one party acts for the others («ينوب عنه»). No server code here.
import { normRole } from "@/lib/format";
import { normName } from "@/lib/contacts";
import type { Party } from "@/lib/cases";

const M = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
const F = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة"];
const ord = (i: number, fem: boolean) => (fem ? F : M)[i] ?? `رقم ${i + 1}`;
const femRole = (r: string) => /ة(?= |$)|ضدها$|عليها$/.test(r);

// the rank of each party whose role repeats on its side, in the case's order
export function rankParties<T extends Pick<Party, "id" | "side" | "role" | "sort">>(ps: T[]): (T & { rank?: string })[] {
  const by = new Map<string, T[]>();
  [...ps].sort((a, b) => a.sort - b.sort).forEach((p) => {
    const k = `${p.side}|${roleKey(p.role)}`;
    by.set(k, [...(by.get(k) ?? []), p]);
  });
  const rank = new Map<string, string>();
  by.forEach((g) => g.length > 1 && g.forEach((p, i) => rank.set(p.id, ord(i, femRole(normRole(p.role))))));
  return ps.map((p) => (rank.has(p.id) ? { ...p, rank: rank.get(p.id) } : p));
}
// «المستأنف ضده» and «المستأنف ضدها» are one role for numbering
const roleKey = (r: string) => normRole(r).replace(/(ضدها|ضدهم|ضدهما)$/, "ضده").replace(/(عليها|عليهم|عليهما)$/, "عليه").replace(/ة(?= |$)/g, "");

// the role as it is written for this party: «المستأنف ضده الثاني»
export const pRole = (p: Pick<Party, "role"> & { rank?: string }) => normRole(p.role) + (p.rank ? " " + p.rank : "");

// several parties of one role together: «المستأنف ضدهم الأول والثاني والثالث»
export function rolesOf(ps: (Pick<Party, "role"> & { rank?: string })[]) {
  if (!ps.length) return "";
  if (ps.length === 1) return pRole(ps[0]);
  const base = normRole(ps[0].role);
  const sameRole = ps.every((p) => roleKey(p.role) === roleKey(base));
  if (!sameRole || ps.some((p) => !p.rank)) return ps.map(pRole).join(" و");
  const n = ps.length;
  let word: string;
  if (/(ضده|ضدها)$/.test(base)) word = base.replace(/(ضده|ضدها)$/, n === 2 ? "ضدهما" : "ضدهم");
  else if (/(عليه|عليها)$/.test(base)) word = base.replace(/(عليه|عليها)$/, n === 2 ? "عليهما" : "عليهم");
  else {
    const w = base.replace(/ة$/, "");
    word = n === 2 ? (w.endsWith("ي") ? w + "ين" : w + "ين") : w.endsWith("ي") ? w + "ن" : w + "ين";
  }
  const ranks = ps.map((p) => p.rank!.replace(/ى$/, "").replace(/ة$/, ""));
  const fixed = ranks.map((r) => M.find((m) => m.startsWith(r)) ?? r);
  return `${word} ${fixed.slice(0, -1).join(" و")} و${fixed.at(-1)}`;
}

const lawyerKey = (p: Party) => (p.lawyer ? "n:" + normName(p.lawyer) : p.lawyer_email ? "e:" + p.lawyer_email.toLowerCase() : "");

// the parties addressed together with p: same side, and linked by one lawyer or by acting for one another
export function groupOf<T extends Party & { rep_by?: string | null }>(all: T[], p: T): T[] {
  const side = all.filter((x) => x.side === p.side);
  const seen = new Set<string>([p.id]);
  const todo = [p];
  while (todo.length) {
    const x = todo.pop()!;
    side.forEach((y) => {
      if (seen.has(y.id)) return;
      const lk = lawyerKey(x);
      if ((lk && lk === lawyerKey(y)) || y.rep_by === x.id || x.rep_by === y.id) {
        seen.add(y.id);
        todo.push(y);
      }
    });
  }
  return side.filter((y) => seen.has(y.id)).sort((a, b) => a.sort - b.sort);
}
// the groups of the case, each listed once, in the case's order
export function groupsOf<T extends Party & { rep_by?: string | null }>(all: T[], sides: number[] = [1, 2, 3]): T[][] {
  const out: T[][] = [];
  const done = new Set<string>();
  [...all].sort((a, b) => a.side - b.side || a.sort - b.sort).forEach((p) => {
    if (done.has(p.id) || !sides.includes(p.side)) return;
    const g = groupOf(all, p);
    g.forEach((x) => done.add(x.id));
    out.push(g);
  });
  return out;
}
