"use client";
// Renders a filled Word document (document.xml) as HTML for the preview before download.
// It is an approximation of Word's layout: paragraphs, runs, tables, numbering, shading and borders.
import type { CSSProperties, ReactNode } from "react";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export const MISS0 = "", MISS1 = "", DELETED = "";

const kids = (el: Element, name?: string) => Array.from(el.children).filter((c) => c.namespaceURI === W && (!name || c.localName === name));
const kid = (el: Element | null | undefined, name: string) => (el ? kids(el, name)[0] ?? null : null);
const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W, name) ?? el?.getAttribute("w:" + name) ?? null;
const tw = (v: string | null) => (v ? Number(v) / 15 : 0); // twips → px
const on = (el: Element | null) => !!el && !["false", "0", "off"].includes(attr(el, "val") ?? "");

export type Para = { i: number; text: string; inTable: boolean; deleted: boolean };

// Plain text of a paragraph (tabs and line breaks kept), markers removed.
export function paraText(p: Element) {
  let s = "";
  p.querySelectorAll("*").forEach((n) => {
    if (n.namespaceURI !== W) return;
    if (n.localName === "t") s += n.textContent ?? "";
    else if (n.localName === "tab" && n.parentElement?.localName === "r") s += "\t";
    else if (n.localName === "br") s += "\n";
  });
  return s.replace(/[-]/g, "");
}

type Num = Record<string, { fmt: string; text: string }[]>;
function parseNumbering(xml?: string): Num {
  if (!xml) return {};
  const d = new DOMParser().parseFromString(xml, "application/xml");
  const abs: Record<string, { fmt: string; text: string }[]> = {};
  for (const a of Array.from(d.getElementsByTagNameNS(W, "abstractNum"))) {
    abs[attr(a, "abstractNumId") ?? ""] = kids(a, "lvl").map((l) => ({ fmt: attr(kid(l, "numFmt"), "val") ?? "decimal", text: attr(kid(l, "lvlText"), "val") ?? "%1." }));
  }
  const out: Num = {};
  for (const n of Array.from(d.getElementsByTagNameNS(W, "num"))) out[attr(n, "numId") ?? ""] = abs[attr(kid(n, "abstractNumId"), "val") ?? ""] ?? [];
  return out;
}

function runStyle(rPr: Element | null): CSSProperties {
  const st: CSSProperties = {};
  if (!rPr) return st;
  if (on(kid(rPr, "b")) || on(kid(rPr, "bCs"))) st.fontWeight = 700;
  if (kid(rPr, "b") && !on(kid(rPr, "b"))) st.fontWeight = 400;
  if (on(kid(rPr, "i"))) st.fontStyle = "italic";
  const u = kid(rPr, "u");
  if (u && attr(u, "val") !== "none") st.textDecoration = "underline";
  const sz = attr(kid(rPr, "szCs"), "val") ?? attr(kid(rPr, "sz"), "val");
  if (sz) st.fontSize = (Number(sz) / 2) * (4 / 3);
  const col = attr(kid(rPr, "color"), "val");
  if (col && col !== "auto") st.color = "#" + col;
  const hl = attr(kid(rPr, "shd"), "fill");
  if (hl && hl !== "auto") st.background = "#" + hl;
  return st;
}

function textNodes(s: string, key: string): ReactNode[] {
  // split on the missing-value markers
  const out: ReactNode[] = [];
  let k = 0;
  for (const part of s.split(MISS0)) {
    const j = part.indexOf(MISS1);
    if (j >= 0) {
      out.push(<mark key={key + k++} className="rounded-sm bg-amber-200/80 px-0.5 text-inherit">{part.slice(0, j)}</mark>);
      if (part.slice(j + 1)) out.push(part.slice(j + 1));
    } else if (part) out.push(part);
  }
  return out;
}

const border = (b: Element | null) => {
  if (!b || ["nil", "none"].includes(attr(b, "val") ?? "")) return undefined;
  const c = attr(b, "color"), v = attr(b, "val") ?? "";
  return `${Math.max(1, Number(attr(b, "sz") ?? 4) / 6)}px ${/dot/i.test(v) ? "dotted" : /dash/i.test(v) ? "dashed" : v === "double" ? "double" : "solid"} ${c && c !== "auto" ? "#" + c : "#444"}`;
};

type Ctx = { tables: number; idx: Map<Element, number>; num: Num; counters: Record<string, number>; sel: number | null; onPick?: (p: Para) => void; img?: string; editable: boolean; edited: Set<number> };

function renderPara(p: Element, ctx: Ctx, inTable: boolean): ReactNode {
  const i = ctx.idx.get(p) ?? -1;
  const pPr = kid(p, "pPr");
  const text = paraText(p);
  const deleted = (p.textContent ?? "").includes(DELETED);
  const st: CSSProperties = { minHeight: "1em", position: "relative" };
  const jc = attr(kid(pPr, "jc"), "val");
  st.textAlign = jc === "center" ? "center" : jc === "end" || jc === "right" ? "left" : jc && /both|Kashida|distribute|justify/i.test(jc) ? "justify" : "right";
  const sp = kid(pPr, "spacing");
  st.marginTop = tw(attr(sp, "before"));
  st.marginBottom = tw(attr(sp, "after"));
  const line = attr(sp, "line");
  st.lineHeight = line && (attr(sp, "lineRule") ?? "auto") === "auto" ? Number(line) / 240 : 1.15;
  const ind = kid(pPr, "ind");
  st.paddingRight = tw(attr(ind, "start") ?? attr(ind, "right"));
  st.paddingLeft = tw(attr(ind, "end") ?? attr(ind, "left"));
  const shd = attr(kid(pPr, "shd"), "fill");
  if (shd && shd !== "auto") st.background = "#" + shd;
  const bdr = kid(pPr, "pBdr");
  if (bdr) {
    const b = border(kid(bdr, "bottom")), r = border(kid(bdr, "right")) ?? border(kid(bdr, "start")), t = border(kid(bdr, "top"));
    if (b) Object.assign(st, { borderBottom: b, paddingBottom: (Number(attr(kid(bdr, "bottom"), "space") ?? 0) * 4) / 3 });
    if (t) st.borderTop = t;
    if (r) Object.assign(st, { borderRight: r, paddingRight: (st.paddingRight as number) + 10 });
  }
  if (shd) Object.assign(st, { paddingTop: 4, paddingBottom: 4, paddingLeft: 8 });

  let prefix = "";
  const numPr = kid(pPr, "numPr");
  if (numPr && !deleted) {
    const id = attr(kid(numPr, "numId"), "val") ?? "";
    const lv = Number(attr(kid(numPr, "ilvl"), "val") ?? 0);
    const def = ctx.num[id]?.[lv];
    if (id !== "0") {
      if (!def || def.fmt === "bullet") prefix = (def?.text && def.text.length <= 2 ? def.text.replace(/[-]/g, "•") : "•") + " ";
      else {
        const k = id + ":" + lv;
        ctx.counters[k] = (ctx.counters[k] ?? 0) + 1;
        prefix = def.text.replace(/%\d/, String(ctx.counters[k])) + " ";
      }
      st.paddingRight = (Number(st.paddingRight) || 0) + 18;
    }
  }

  const content: ReactNode[] = [];
  let k = 0;
  for (const r of kids(p)) {
    const runs = r.localName === "r" ? [r] : kids(r, "r"); // runs inside hyperlinks / smart tags
    for (const run of runs) {
      const rs = runStyle(kid(run, "rPr"));
      for (const n of kids(run)) {
        if (n.localName === "t") content.push(<span key={k++} style={rs}>{textNodes((n.textContent ?? "").replace(DELETED, ""), `t${k}`)}</span>);
        else if (n.localName === "tab") content.push(<span key={k++} style={{ display: "inline-block", width: 40 }} />);
        else if (n.localName === "br") content.push(<br key={k++} />);
        else if ((n.localName === "drawing" || n.localName === "pict") && ctx.img)
          // eslint-disable-next-line @next/next/no-img-element
          content.push(<img key={k++} src={ctx.img} alt="" style={{ display: "inline-block", width: 96, height: 96 }} />);
      }
    }
  }
  if (!pPr && !content.length) st.minHeight = "1.2em";
  const pick = ctx.onPick;
  const isSel = ctx.sel === i;
  const pageBreak = on(kid(pPr, "pageBreakBefore"));
  if (deleted)
    return (
      <div key={"p" + i} data-p={i} onClick={() => ctx.onPick?.({ i, text: "", inTable, deleted: true })} className={`my-1 cursor-pointer rounded border border-dashed border-red-300 px-2 py-0.5 text-center text-[11px] text-red-600 ${isSel ? "ring-2 ring-brand" : ""}`}>
        فقرة محذوفة — اضغط لاسترجاعها
      </div>
    );
  return (
    <div key={"p" + i} style={{ display: "flow-root" }}>
      {pageBreak && <div className="my-6 border-t-2 border-dashed border-line text-center text-[11px] text-muted">صفحة جديدة</div>}
      <p
        data-p={i}
        style={st}
        onClick={ctx.editable && pick && i >= 0 ? (e) => (e.stopPropagation(), pick({ i, text, inTable, deleted: false })) : undefined}
        className={`${ctx.editable && i >= 0 ? "cursor-text hover:outline hover:outline-1 hover:outline-brand/40" : ""} ${isSel ? "outline outline-2 outline-brand" : ""} ${ctx.edited.has(i) ? "after:absolute after:-left-5 after:top-1 after:text-[10px] after:text-brand after:content-['✎']" : ""}`}
      >
        {prefix && <span>{prefix}</span>}
        {content}
      </p>
    </div>
  );
}

function renderTable(t: Element, ctx: Ctx): ReactNode {
  const tblPr = kid(t, "tblPr");
  const tb = kid(tblPr, "tblBorders");
  const inner = border(kid(tb, "insideH")) ?? border(kid(tb, "top"));
  return (
    <table key={"t" + ctx.tables++} style={{ borderCollapse: "collapse", width: "100%", margin: "4px 0", direction: "rtl" }}>
      <tbody>
        {kids(t, "tr").map((tr, ri) => (
          <tr key={ri}>
            {kids(tr, "tc").map((tc, ci) => {
              const tcPr = kid(tc, "tcPr");
              const span = Number(attr(kid(tcPr, "gridSpan"), "val") ?? 1);
              const fill = attr(kid(tcPr, "shd"), "fill");
              const cb = kid(tcPr, "tcBorders");
              const vm = kid(tcPr, "vMerge");
              const cont = vm && attr(vm, "val") !== "restart";
              const st: CSSProperties = {
                border: cb ? undefined : inner,
                borderTop: cb ? border(kid(cb, "top")) : cont ? "none" : inner,
                borderBottom: cb ? border(kid(cb, "bottom")) : inner,
                borderRight: cb ? border(kid(cb, "right") ?? kid(cb, "start")) : inner,
                borderLeft: cb ? border(kid(cb, "left") ?? kid(cb, "end")) : inner,
                width: tw(attr(kid(tcPr, "tcW"), "w")) || undefined,
                background: fill && fill !== "auto" ? "#" + fill : undefined,
                padding: "2px 6px",
                verticalAlign: attr(kid(tcPr, "vAlign"), "val") === "center" ? "middle" : "top",
              };
              return (
                <td key={ci} colSpan={span} style={st}>
                  {kids(tc).map((n) => (n.localName === "p" ? renderPara(n, ctx, true) : n.localName === "tbl" ? renderTable(n, ctx) : null))}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type Preview = { node: ReactNode; paras: Map<number, Para>; editable: boolean; page: { w: number; h: number; padT: number; padR: number; padB: number; padL: number } };

export function renderPreview(
  documentXml: string,
  o: { numbering?: string; img?: string; sel: number | null; edited: Set<number>; onPick?: (p: Para) => void }
): Preview {
  const d = new DOMParser().parseFromString(documentXml, "application/xml");
  const body = d.getElementsByTagNameNS(W, "body")[0];
  const all = Array.from(d.getElementsByTagNameNS(W, "p"));
  const editable = !documentXml.includes("txbxContent") && !!body;
  const idx = new Map<Element, number>();
  const paras = new Map<number, Para>();
  all.forEach((p, i) => {
    idx.set(p, i);
    let inTable = false;
    for (let a = p.parentElement; a; a = a.parentElement) if (a.localName === "tc") inTable = true;
    paras.set(i, { i, text: paraText(p), inTable, deleted: (p.textContent ?? "").includes(DELETED) });
  });
  const sect = body ? kid(body, "sectPr") : null;
  const pgSz = kid(sect, "pgSz"), mar = kid(sect, "pgMar");
  const page = {
    w: tw(attr(pgSz, "w")) || 794,
    h: tw(attr(pgSz, "h")) || 1123,
    padT: tw(attr(mar, "top")) || 72,
    padB: tw(attr(mar, "bottom")) || 72,
    padR: tw(attr(mar, "right")) || 72,
    padL: tw(attr(mar, "left")) || 72,
  };
  const ctx: Ctx = { tables: 0, idx, num: parseNumbering(o.numbering), counters: {}, sel: o.sel, onPick: o.onPick, img: o.img, editable, edited: o.edited };
  const node = body ? kids(body).map((n) => (n.localName === "p" ? renderPara(n, ctx, false) : n.localName === "tbl" ? renderTable(n, ctx) : null)) : null;
  return { node, paras, editable, page };
}
