// «ورق المكتب الرسمي»: the office's own letterhead (a Word file whose header and footer carry its name, logo,
// watermark and address) wrapped around the platform's standard forms. The form keeps its content; the platform's
// letterhead lines and watermark give way to the office's header and footer. No server code here.
import type { DocEntry } from "@/lib/docx";

const td = new TextDecoder();
const te = new TextEncoder();
const HDR_CT = "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml";
const FTR_CT = "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml";
const IMG_CT: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", emf: "image/x-emf", wmf: "image/x-wmf", bmp: "image/bmp", svg: "image/svg+xml" };

const text = (ents: DocEntry[], name: string) => {
  const e = ents.find((x) => x.name === name);
  return e ? td.decode(e.data) : null;
};
const rels = (xml: string | null) => {
  const m = new Map<string, { type: string; target: string; mode?: string }>();
  for (const r of xml?.matchAll(/<Relationship\b[^>]*>/g) ?? []) {
    const a = (k: string) => r[0].match(new RegExp(`${k}="([^"]*)"`))?.[1] ?? "";
    m.set(a("Id"), { type: a("Type"), target: a("Target"), mode: a("TargetMode") || undefined });
  }
  return m;
};

// a Word file with a header and no {{…}} field is a letterhead, not a form
export function isLetterhead(ents: DocEntry[]) {
  const doc = text(ents, "word/document.xml") ?? "";
  const hasHeader = ents.some((e) => /^word\/header\d*\.xml$/.test(e.name));
  const fields = ents.some((e) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(e.name) && /\{\{[A-Z0-9_]+\}\}/.test(td.decode(e.data)));
  return hasHeader && !fields && !!doc;
}

// The header and footer the letterhead uses: its first-page ones when it has them (the cleanest: later pages of an
// office's file often carry an old running header), else its default ones.
function pick(lh: DocEntry[]) {
  const doc = text(lh, "word/document.xml") ?? "";
  const sect = doc.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)?.at(-1) ?? "";
  const ref = (kind: "header" | "footer", type: string) => sect.match(new RegExp(`<w:${kind}Reference\\b[^>]*w:type="${type}"[^>]*r:id="([^"]+)"`))?.[1] ?? sect.match(new RegExp(`<w:${kind}Reference\\b[^>]*r:id="([^"]+)"[^>]*w:type="${type}"`))?.[1];
  const first = /<w:titlePg(?:\s[^>]*)?\/>/.test(sect) && !/<w:titlePg\s[^>]*w:val="(0|false)"/.test(sect);
  const docRels = rels(text(lh, "word/_rels/document.xml.rels"));
  const target = (id?: string) => (id ? docRels.get(id)?.target.replace(/^\/?word\//, "") : undefined);
  const header = target((first && ref("header", "first")) || ref("header", "default"));
  const footer = target((first && ref("footer", "first")) || ref("footer", "default"));
  return {
    header,
    footer,
    pgSz: sect.match(/<w:pgSz\b[^>]*\/>/)?.[0],
    pgMar: sect.match(/<w:pgMar\b[^>]*\/>/)?.[0],
  };
}

// The office letterhead's header and footer text, for the preview
export function letterheadText(ents: DocEntry[]) {
  const t = (name: string) =>
    (text(ents, name) ?? "")
      .split(/<\/w:p>/)
      .map((p) => (p.match(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g) ?? []).map((x) => x.replace(/<[^>]+>/g, "")).join("").trim())
      .filter(Boolean);
  return { head: t("word/lh-header.xml"), foot: t("word/lh-footer.xml") };
}

export function mergeLetterhead(form: DocEntry[], lh: DocEntry[]): DocEntry[] {
  const p = pick(lh);
  if (!p.header && !p.footer) return form;
  const out = form.filter((e) => !/^word\/(media\/lh-|lh-|_rels\/lh-)/.test(e.name));
  const media = new Set<string>();
  const add: { id: string; kind: "header" | "footer"; part: string }[] = [];

  for (const [kind, src] of [["header", p.header], ["footer", p.footer]] as const) {
    if (!src) continue;
    const xml = text(lh, `word/${src}`);
    if (!xml) continue;
    const part = `lh-${kind}.xml`;
    const r = rels(text(lh, `word/_rels/${src}.rels`));
    // its pictures come along, renamed so they never clash with the form's own (the watermark, the QR code)
    const relXml = [...r.entries()]
      .filter(([, v]) => /\/(image|hyperlink)$/.test(v.type))
      .map(([id, v]) => {
        let tgt = v.target;
        if (/\/image$/.test(v.type) && v.mode !== "External") {
          const file = tgt.replace(/^\/?(word\/)?media\//, "");
          media.add(file);
          tgt = `media/lh-${file}`;
        }
        return `<Relationship Id="${id}" Type="${v.type}" Target="${tgt}"${v.mode ? ` TargetMode="${v.mode}"` : ""}/>`;
      })
      .join("");
    out.push({ name: `word/${part}`, data: te.encode(xml) });
    out.push({ name: `word/_rels/${part}.rels`, data: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relXml}</Relationships>`) });
    add.push({ id: kind === "header" ? "rIdLhHeader" : "rIdLhFooter", kind, part });
  }
  for (const f of media) {
    const e = lh.find((x) => x.name === `word/media/${f}`);
    if (e) out.push({ name: `word/media/lh-${f}`, data: e.data });
  }

  return out.map((e) => {
    if (e.name === "word/document.xml") {
      let x = td.decode(e.data);
      // the platform's letterhead lines give way to the office's header
      x = x.replace(/<w:p\b(?:(?!<\/w:p>)[\s\S])*?\{\{LH_(?:OFFICE|LINE2|LINE3)\}\}[\s\S]*?<\/w:p>/g, "");
      x = x.replace(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/, (s) => {
        s = s.replace(/<w:(header|footer)Reference\b[^>]*\/>/g, "").replace(/<w:titlePg\b[^>]*\/>/g, "");
        const refs = add.map((a) => `<w:${a.kind}Reference w:type="default" r:id="${a.id}"/>`).join("");
        s = s.replace(/^(<w:sectPr\b[^>]*>)/, `$1${refs}`);
        if (p.pgSz) s = s.replace(/<w:pgSz\b[^>]*\/>/, p.pgSz);
        if (p.pgMar) s = s.replace(/<w:pgMar\b[^>]*\/>/, p.pgMar);
        return s;
      });
      return { name: e.name, data: te.encode(x) };
    }
    if (e.name === "word/_rels/document.xml.rels") {
      const x = td.decode(e.data).replace(
        "</Relationships>",
        add.map((a) => `<Relationship Id="${a.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${a.kind}" Target="${a.part}"/>`).join("") + "</Relationships>"
      );
      return { name: e.name, data: te.encode(x) };
    }
    if (e.name === "[Content_Types].xml") {
      let x = td.decode(e.data);
      const over = add.map((a) => `<Override PartName="/word/${a.part}" ContentType="${a.kind === "header" ? HDR_CT : FTR_CT}"/>`).join("");
      const exts = [...new Set([...media].map((f) => f.split(".").pop()!.toLowerCase()))].filter((ext) => IMG_CT[ext] && !new RegExp(`Extension="${ext}"`, "i").test(x));
      const defs = exts.map((ext) => `<Default Extension="${ext}" ContentType="${IMG_CT[ext]}"/>`).join("");
      x = x.replace("</Types>", defs + over + "</Types>");
      return { name: e.name, data: te.encode(x) };
    }
    return e;
  });
}

// The pictures of the office header, for the preview: the widest picture drawn in it (the header band) and the
// picture of its watermark (a VML shape behind the text), as media names in the merged form.
export function letterheadArt(ents: DocEntry[]) {
  const xml = text(ents, "word/lh-header.xml") ?? "";
  const r = rels(text(ents, "word/_rels/lh-header.xml.rels"));
  const media = (id?: string) => {
    const t = id ? r.get(id)?.target : undefined;
    return t ? `word/${t}` : undefined;
  };
  let banner: string | undefined, best = 0;
  for (const d of xml.match(/<w:drawing>[\s\S]*?<\/w:drawing>/g) ?? []) {
    const ext = d.match(/<wp:extent cx="(\d+)" cy="(\d+)"/);
    const id = d.match(/r:embed="([^"]+)"/)?.[1];
    const ratio = ext ? Number(ext[1]) / Math.max(1, Number(ext[2])) : 0;
    if (id && ratio > best) {
      best = ratio;
      banner = media(id);
    }
  }
  const wm = media(xml.match(/<v:imagedata\b[^>]*r:id="([^"]+)"/)?.[1]);
  return { banner, wm: wm !== banner ? wm : undefined };
}
