/**
 * Formatierter Text: Umwandlung zwischen dem Datenmodell (Absätze mit Text-Stücken),
 * dem Eingabefeld (HTML, contentEditable) und der Zeichenfläche (Canvas).
 */
import type { Align, ListKind, Para, Run, TextItem } from "./types";

export const FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
export const LINE_HEIGHT = 1.3;
/** Einzug für Aufzählungen, relativ zur Grundschriftgröße. */
export const LIST_INDENT = 1.4;

export function fontFor(r: { size: number; b?: boolean; i?: boolean }): string {
  return `${r.i ? "italic " : ""}${r.b ? 700 : 400} ${r.size}px ${FONT_STACK}`;
}

export function textParas(text: string, size: number, color: string): Para[] {
  return text.split("\n").map((t) => ({ runs: t ? [{ t, size, color }] : [] }));
}

export function isEmptyText(paras: Para[]): boolean {
  return paras.every((p) => p.runs.every((r) => !r.t.trim()) && !p.list);
}

/* ------------------------------------------------------------------ */
/* Modell → HTML (zum Bearbeiten)                                      */
/* ------------------------------------------------------------------ */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function runHtml(r: Run): string {
  const st = [`font-size:${r.size}px`, `color:${r.color}`];
  if (r.b) st.push("font-weight:700");
  if (r.i) st.push("font-style:italic");
  const deco = [r.u && "underline", r.s && "line-through"].filter(Boolean).join(" ");
  if (deco) st.push(`text-decoration:${deco}`);
  if (r.hl) st.push(`background-color:${r.hl}`);
  return `<span style="${st.join(";")}">${esc(r.t)}</span>`;
}

function parasInner(p: Para): string {
  const inner = p.runs.filter((r) => r.t).map(runHtml).join("");
  return inner || "<br>";
}

export function parasToHtml(paras: Para[]): string {
  let html = "";
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i];
    const align = p.align && p.align !== "left" ? ` style="text-align:${p.align}"` : "";
    if (p.list) {
      const tag = p.list === "number" ? "ol" : "ul";
      html += `<${tag}>`;
      while (i < paras.length && paras[i].list === p.list) {
        const q = paras[i];
        const a = q.align && q.align !== "left" ? ` style="text-align:${q.align}"` : "";
        html += `<li${a}>${parasInner(q)}</li>`;
        i++;
      }
      i--;
      html += `</${tag}>`;
    } else {
      html += `<div${align}>${parasInner(p)}</div>`;
    }
  }
  return html;
}

/* ------------------------------------------------------------------ */
/* HTML → Modell (nach dem Bearbeiten)                                 */
/* ------------------------------------------------------------------ */

const BLOCK = new Set(["DIV", "P", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE"]);

function isTransparent(c: string) {
  if (!c || c === "transparent") return true;
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return false;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length === 4 && parseFloat(parts[3]) === 0;
}

/** Liest den Inhalt des Eingabefelds aus. Nimmt die tatsächlich angezeigte Formatierung. */
export function htmlToParas(root: HTMLElement): Para[] {
  const paras: Para[] = [];
  let cur: Para | null = null;
  const ensure = (block: { align?: Align; list?: ListKind }) => {
    if (!cur) {
      cur = { runs: [], ...(block.align && block.align !== "left" ? { align: block.align } : {}), ...(block.list ? { list: block.list } : {}) };
      paras.push(cur);
    }
    return cur;
  };

  const styleOf = (el: HTMLElement): Run => {
    const cs = getComputedStyle(el);
    let u = false;
    let s = false;
    let hl: string | undefined;
    for (let n: HTMLElement | null = el; n && n !== root.parentElement; n = n.parentElement) {
      const c = getComputedStyle(n);
      const deco = c.textDecorationLine || c.textDecoration || "";
      if (deco.includes("underline")) u = true;
      if (deco.includes("line-through")) s = true;
      if (!hl && n !== root && !isTransparent(c.backgroundColor)) hl = c.backgroundColor;
      if (n === root) break;
    }
    const weight = cs.fontWeight === "bold" ? 700 : parseInt(cs.fontWeight, 10) || 400;
    const run: Run = { t: "", size: Math.round(parseFloat(cs.fontSize) * 10) / 10 || 16, color: cs.color };
    if (weight >= 600) run.b = true;
    if (cs.fontStyle === "italic" || cs.fontStyle === "oblique") run.i = true;
    if (u) run.u = true;
    if (s) run.s = true;
    if (hl) run.hl = hl;
    return run;
  };

  const visit = (node: Node, block: { align?: Align; list?: ListKind }) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? "").replace(/[​﻿]/g, "").replace(/\n/g, " ");
      if (!text) return;
      const parent = node.parentElement ?? root;
      const r = styleOf(parent);
      r.t = text;
      const p = ensure(block);
      const last = p.runs[p.runs.length - 1];
      if (last && sameStyle(last, r)) last.t += text;
      else p.runs.push(r);
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "BR") {
      ensure(block);
      cur = null;
      return;
    }
    if (BLOCK.has(node.tagName)) {
      const cs = getComputedStyle(node);
      const align = (["center", "right"].includes(cs.textAlign) ? cs.textAlign : cs.textAlign === "end" ? "right" : undefined) as Align | undefined;
      let next = { ...block, align: align ?? block.align };
      if (node.tagName === "LI") {
        const parentTag = node.parentElement?.tagName;
        next = { ...next, list: parentTag === "OL" ? "number" : "bullet" };
      }
      if (node.tagName === "UL" || node.tagName === "OL") next = { ...next, align: block.align };
      cur = null;
      node.childNodes.forEach((c) => visit(c, next));
      if (node.tagName === "LI") ensure(next); // leeres Listenelement behalten
      cur = null;
      return;
    }
    node.childNodes.forEach((c) => visit(c, block));
  };

  root.childNodes.forEach((c) => visit(c, {}));
  // Leere Absätze am Ende entfernen
  while (paras.length > 1 && paras[paras.length - 1].runs.length === 0 && !paras[paras.length - 1].list) paras.pop();
  return paras;
}

function sameStyle(a: Run, b: Run) {
  return a.size === b.size && a.color === b.color && !!a.b === !!b.b && !!a.i === !!b.i && !!a.u === !!b.u && !!a.s === !!b.s && a.hl === b.hl;
}

/* ------------------------------------------------------------------ */
/* Modell → Zeichenfläche                                              */
/* ------------------------------------------------------------------ */

type Seg = { text: string; x: number; w: number; run: Run };
type Line = { top: number; height: number; baseline: number; segs: Seg[]; marker?: { text: string; run: Run; x: number } };
export type TextLayout = { lines: Line[]; height: number };

let measureCtx: CanvasRenderingContext2D | null = null;
function mctx(): CanvasRenderingContext2D {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d")!;
  return measureCtx;
}

const layoutCache = new WeakMap<TextItem, TextLayout>();

export function layoutText(item: TextItem): TextLayout {
  const cached = layoutCache.get(item);
  if (cached) return cached;
  const ctx = mctx();
  const lines: Line[] = [];
  let y = 0;
  let number = 0;
  let prevList: ListKind | undefined;

  for (const p of item.paras) {
    if (p.list === "number") number = prevList === "number" ? number + 1 : 1;
    prevList = p.list;
    const indent = p.list ? item.size * LIST_INDENT : 0;
    const avail = Math.max(10, item.w - indent);
    const paraLines: Seg[][] = [[]];
    let width = 0;
    const tokens: { text: string; run: Run }[] = [];
    for (const r of p.runs) for (const t of r.t.match(/ +|[^ ]+/g) ?? []) tokens.push({ text: t, run: r });

    for (const tok of tokens) {
      ctx.font = fontFor(tok.run);
      const space = tok.text.startsWith(" ");
      let line = paraLines[paraLines.length - 1];
      if (space && line.length === 0 && paraLines.length > 1) continue; // Leerzeichen am Zeilenanfang weglassen
      const w = ctx.measureText(tok.text).width;
      if (width + w > avail && line.length > 0) {
        if (space) {
          // Leerzeichen am Zeilenende "hängt" (wie im Eingabefeld)
          line.push({ text: tok.text, x: width, w: 0, run: tok.run });
          paraLines.push([]);
          width = 0;
          continue;
        }
        paraLines.push([]);
        line = paraLines[paraLines.length - 1];
        width = 0;
      }
      if (w > avail && !space) {
        // Sehr langes Wort: Zeichen für Zeichen umbrechen
        let chunk = "";
        for (const ch of tok.text) {
          const cw = ctx.measureText(chunk + ch).width;
          if (width + cw > avail && (chunk || line.length)) {
            if (chunk) line.push({ text: chunk, x: width, w: ctx.measureText(chunk).width, run: tok.run });
            paraLines.push([]);
            line = paraLines[paraLines.length - 1];
            width = 0;
            chunk = ch;
          } else chunk += ch;
        }
        if (chunk) {
          const cw = ctx.measureText(chunk).width;
          line.push({ text: chunk, x: width, w: cw, run: tok.run });
          width += cw;
        }
        continue;
      }
      line.push({ text: tok.text, x: width, w, run: tok.run });
      width += w;
    }

    const fallbackRun: Run = p.runs[p.runs.length - 1] ?? { t: "", size: item.size, color: "#1c1917" };
    paraLines.forEach((segs, li) => {
      const maxSize = segs.reduce((m, s) => Math.max(m, s.run.size), segs.length ? 0 : fallbackRun.size);
      const height = maxSize * LINE_HEIGHT;
      const baseline = y + (height - maxSize) / 2 + maxSize * 0.82;
      // Ausrichtung (Leerzeichen am Ende nicht mitzählen)
      let used = 0;
      for (const s of segs) if (s.text.trim()) used = s.x + s.w;
      const shift = indent + (p.align === "center" ? (avail - used) / 2 : p.align === "right" ? avail - used : 0);
      const placed = segs.map((s) => ({ ...s, x: s.x + shift }));
      const line: Line = { top: y, height, baseline, segs: placed };
      if (li === 0 && p.list) {
        const run = segs[0]?.run ?? fallbackRun;
        line.marker = { text: p.list === "number" ? `${number}.` : "•", run, x: indent - item.size * 0.35 };
      }
      lines.push(line);
      y += height;
    });
  }
  const layout = { lines, height: Math.max(y, item.size * LINE_HEIGHT) };
  layoutCache.set(item, layout);
  return layout;
}

export function drawText(ctx: CanvasRenderingContext2D, item: TextItem) {
  const { lines } = layoutText(item);
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.textBaseline = "alphabetic";
  for (const line of lines) {
    for (const s of line.segs) {
      const r = s.run;
      if (r.hl && s.w > 0) {
        ctx.fillStyle = r.hl;
        ctx.fillRect(s.x, line.baseline - r.size * 0.92, s.w + 0.5, r.size * 1.18);
      }
    }
    for (const s of line.segs) {
      const r = s.run;
      ctx.font = fontFor(r);
      ctx.fillStyle = r.color;
      ctx.fillText(s.text, s.x, line.baseline);
      if ((r.u || r.s) && s.w > 0) {
        const t = Math.max(0.8, r.size / 15);
        if (r.u) ctx.fillRect(s.x, line.baseline + r.size * 0.12, s.w, t);
        if (r.s) ctx.fillRect(s.x, line.baseline - r.size * 0.3, s.w, t);
      }
    }
    if (line.marker) {
      const m = line.marker;
      ctx.font = fontFor({ size: m.run.size, b: m.run.b });
      ctx.fillStyle = m.run.color;
      ctx.textAlign = "right";
      ctx.fillText(m.text, m.x, line.baseline);
      ctx.textAlign = "left";
    }
  }
  ctx.restore();
}

/** Größe, Farbe usw. aller Text-Stücke ändern (z. B. beim Vergrößern). */
export function mapRuns(paras: Para[], fn: (r: Run) => Run): Para[] {
  return paras.map((p) => ({ ...p, runs: p.runs.map(fn) }));
}
