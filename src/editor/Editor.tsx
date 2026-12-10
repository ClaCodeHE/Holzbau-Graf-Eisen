/**
 * Zeichen- und Notiz-Editor (ähnlich GoodNotes).
 * - Ein Finger / Stift / Maus: mit dem gewählten Werkzeug zeichnen
 * - Zwei Finger: verschieben und zoomen (am PC: Mausrad, Strg + Mausrad zoomt)
 * - Strich zeichnen und am Ende kurz festhalten → wird gerade bzw. zur Form
 * - Mit Apple Pencil: Finger zeichnen nicht, sondern verschieben (Handballen-Schutz)
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Loader2, Maximize2 } from "lucide-react";
import type { Doc, EditorMode, ImageItem, Item, Page, Paper, ShapeItem, TextItem } from "./types";
import { newId } from "./types";
import { boxOfPts, dist, erase, hitItem, isLinear, itemBox, itemInLasso, stretchShape, transformItem, unionBox, type Box } from "./geometry";
import { recognize, snapAngle, type Recognized } from "./recognize";
import { drawPage, drawShape, drawStroke } from "./render";
import { FONT_STACK, htmlToParas, isEmptyText, LINE_HEIGHT, mapRuns, parasToHtml } from "./richtext";
import { loadSettings, saveSettings, ERASER_SIZES, type Tool, type ToolSettings } from "./tools";
import { ClosePrompt, DimensionPrompt, FormatBar, OptionsBar, PagesSheet, SelectionBar, ToolBar, TopBar, type FormatState } from "./EditorUI";

export type SaveResult = "close" | "stay" | "cancel";

type Props = {
  mode: EditorMode;
  title: string;
  subtitle?: string;
  initial: Doc;
  onSave: (doc: Doc) => Promise<SaveResult>;
  onClose: () => void;
};

type Rect = { x: number; y: number; w: number; h: number };
type Sel = { page: number; ids: string[] };
type Editing = { page: number; id: string; before: Page[] | null };

type Gesture =
  | { kind: "draw"; page: number; tool: "pen" | "marker"; pts: number[]; anchorX: number; anchorY: number; timer: number; snapped: Recognized | null }
  | { kind: "shape"; page: number; tool: "shape" | "dimension"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "erase"; page: number; x: number; y: number; r: number; items: Item[]; changed: boolean }
  | { kind: "lasso"; page: number; pts: number[]; len: number; lastSX: number; lastSY: number }
  | { kind: "move"; page: number; sx: number; sy: number; dx: number; dy: number }
  | { kind: "scale"; page: number; ax: number; ay: number; cx: number; cy: number; free: boolean; sx: number; sy: number }
  | { kind: "endpoint"; page: number; id: string; idx: number; changed: boolean }
  | { kind: "pinch"; d0: number; mx0: number; my0: number; v0: { zoom: number; x: number; y: number } }
  | { kind: "pan"; sx: number; sy: number }
  | { kind: "tap"; page: number; x: number; y: number; sx: number; sy: number; hit?: string }
  | { kind: "wait" };

const HANDLE = 14; // Größe des Anfassers zum Vergrößern (Bildschirm-Pixel)

export function Editor({ mode, title, subtitle, initial, onSave, onClose }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textWrapRef = useRef<HTMLDivElement>(null);
  const textElRef = useRef<HTMLDivElement | null>(null);
  const selBarRef = useRef<HTMLDivElement>(null);
  const dimInputRef = useRef<HTMLInputElement>(null);

  const [, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => t + 1), []);

  const [st] = useState(() => ({
    pages: initial.pages,
    unit: initial.unit,
    undo: [] as Page[][],
    redo: [] as Page[][],
    saved: true,
    view: { zoom: 1, x: 0, y: 0 },
    fitZoom: 1,
    size: { w: 0, h: 0, dpr: 1, left: 0, top: 0 },
    fitted: false,
    layout: [] as Rect[],
    layoutFor: null as Page[] | null,
    contentW: 0,
    contentH: 0,
    scene: null as HTMLCanvasElement | null,
    sceneDirty: true,
    raf: 0,
    pointers: new Map<number, { x: number; y: number; type: string }>(),
    gesture: null as Gesture | null,
    owner: -1,
    ownerType: "",
    gestureStart: 0,
    penSeen: false,
    tool: "pen" as Tool,
    settings: loadSettings(),
    selection: null as Sel | null,
    live: null as { page: number; items: Item[] } | null,
    editing: null as Editing | null,
    pendingSize: 18,
    dim: null as { page: number; id: string; value: string; isNew: boolean } | null,
    sheet: null as null | "pages" | "close",
    saving: false,
    notice: null as string | null,
    noticeTimer: 0,
    fmt: { b: false, i: false, u: false, s: false } as FormatState,
  }));

  // Nur beim Entwickeln: Zustand für automatische Tests sichtbar machen
  if (import.meta.env.DEV) (window as unknown as { __editor?: unknown }).__editor = st;

  /* ---------------- Seiten-Anordnung und Koordinaten ---------------- */

  function layout(): Rect[] {
    if (st.layoutFor === st.pages) return st.layout;
    const gap = 24 * st.unit;
    const maxW = Math.max(...st.pages.map((p) => p.w));
    let y = 0;
    st.layout = st.pages.map((p) => {
      const r = { x: (maxW - p.w) / 2, y, w: p.w, h: p.h };
      y += p.h + gap;
      return r;
    });
    st.layoutFor = st.pages;
    st.contentW = maxW;
    st.contentH = y - gap;
    return st.layout;
  }

  const toDoc = (sx: number, sy: number) => ({ x: (sx - st.view.x) / st.view.zoom, y: (sy - st.view.y) / st.view.zoom });

  function pageAt(sx: number, sy: number): number {
    const p = toDoc(sx, sy);
    const L = layout();
    let best = 0;
    let bestD = Infinity;
    L.forEach((r, i) => {
      const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
      const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  function local(pi: number, sx: number, sy: number): [number, number] {
    const p = toDoc(sx, sy);
    const r = layout()[pi];
    return [p.x - r.x, p.y - r.y];
  }

  function toScreenBox(pi: number, b: Box): Box {
    const r = layout()[pi];
    const z = st.view.zoom;
    return { x: st.view.x + (r.x + b.x) * z, y: st.view.y + (r.y + b.y) * z, w: b.w * z, h: b.h * z };
  }

  function currentPage(): number {
    return pageAt(st.size.w / 2, st.size.h / 2);
  }

  /* ---------------- Ansicht ---------------- */

  function clampView() {
    layout();
    const { w, h } = st.size;
    const v = st.view;
    const m = 60;
    const cw = st.contentW * v.zoom;
    const ch = st.contentH * v.zoom;
    v.x = cw + 24 <= w ? (w - cw) / 2 : Math.min(m, Math.max(w - cw - m, v.x));
    v.y = ch + 24 <= h ? (h - ch) / 2 : Math.min(m, Math.max(h - ch - m, v.y));
  }

  function fitView() {
    const L = layout();
    const { w, h } = st.size;
    if (!w || !h) return;
    const v = st.view;
    if (mode === "note") {
      v.zoom = Math.min((w - 24) / st.contentW, 860 / st.contentW);
      v.x = (w - st.contentW * v.zoom) / 2;
      v.y = 12;
    } else {
      const p = L[0];
      v.zoom = Math.min((w - 24) / p.w, (h - 24) / p.h);
      v.x = (w - st.contentW * v.zoom) / 2;
      v.y = st.pages.length === 1 ? (h - p.h * v.zoom) / 2 : 12;
    }
    st.fitZoom = v.zoom;
    clampView();
    st.sceneDirty = true;
  }

  const minZoom = () => st.fitZoom * 0.5;
  const maxZoom = () => st.fitZoom * 14;

  function zoomAt(sx: number, sy: number, factor: number) {
    const v = st.view;
    const z = Math.min(maxZoom(), Math.max(minZoom(), v.zoom * factor));
    const p = toDoc(sx, sy);
    v.zoom = z;
    v.x = sx - p.x * z;
    v.y = sy - p.y * z;
    clampView();
    st.sceneDirty = true;
    schedule();
  }

  /* ---------------- Zeichnen ---------------- */

  function schedule() {
    if (!st.raf) st.raf = requestAnimationFrame(render);
  }

  const invalidate = () => {
    st.sceneDirty = true;
    schedule();
  };

  function liveItemsFor(pi: number): Item[] | undefined {
    const g = st.gesture;
    if (g?.kind === "erase" && g.page === pi) return g.items;
    if (st.live && st.live.page === pi) return st.live.items;
    return undefined;
  }

  function drawScene(canvas: HTMLCanvasElement) {
    const { dpr } = st.size;
    if (!st.scene) st.scene = document.createElement("canvas");
    const scene = st.scene;
    if (scene.width !== canvas.width || scene.height !== canvas.height) {
      scene.width = canvas.width;
      scene.height = canvas.height;
    }
    const ctx = scene.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = mode === "note" ? "#e7e5e4" : "#292524";
    ctx.fillRect(0, 0, scene.width, scene.height);
    const v = st.view;
    ctx.setTransform(dpr * v.zoom, 0, 0, dpr * v.zoom, dpr * v.x, dpr * v.y);
    const L = layout();
    const skip = st.editing ? new Set([st.editing.id]) : undefined;
    st.pages.forEach((page, i) => {
      const r = L[i];
      const sx = v.x + r.x * v.zoom;
      const sy = v.y + r.y * v.zoom;
      if (sx > st.size.w || sy > st.size.h || sx + r.w * v.zoom < 0 || sy + r.h * v.zoom < 0) return;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.22)";
      ctx.shadowBlur = 10 * dpr;
      ctx.shadowOffsetY = 2 * dpr;
      ctx.fillStyle = "#fff";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.restore();
      ctx.save();
      ctx.translate(r.x, r.y);
      drawPage(ctx, page, st.unit, { skip, items: liveItemsFor(i), onImage: invalidate });
      ctx.restore();
    });
    st.sceneDirty = false;
  }

  function selectionBox(): Box | null {
    const sel = st.selection;
    if (!sel) return null;
    const items = liveItemsFor(sel.page) ?? st.pages[sel.page]?.items ?? [];
    const chosen = items.filter((i) => sel.ids.includes(i.id));
    if (!chosen.length) return null;
    return unionBox(chosen.map(itemBox));
  }

  type Handle = { x: number; y: number; end?: number; ax?: number; ay?: number };

  /** Anfasser der Auswahl (Seiten-Koordinaten): Enden bei Linie/Maß, sonst die vier Ecken. */
  function selectionHandles(): Handle[] {
    const sel = st.selection;
    const sb = selectionBox();
    if (!sel || !sb) return [];
    const items = liveItemsFor(sel.page) ?? st.pages[sel.page]?.items ?? [];
    const chosen = items.filter((i) => sel.ids.includes(i.id));
    if (chosen.length === 1 && isLinear(chosen[0])) {
      const p = chosen[0].pts;
      return [
        { x: p[0], y: p[1], end: 0 },
        { x: p[2], y: p[3], end: 1 },
      ];
    }
    const x1 = sb.x, y1 = sb.y, x2 = sb.x + sb.w, y2 = sb.y + sb.h;
    return [
      { x: x1, y: y1, ax: x2, ay: y2 },
      { x: x2, y: y1, ax: x1, ay: y2 },
      { x: x1, y: y2, ax: x2, ay: y1 },
      { x: x2, y: y2, ax: x1, ay: y1 },
    ];
  }

  /** Startet Verschieben/Größe ändern, wenn auf die Auswahl getippt wurde. */
  function grabSelection(sx: number, sy: number): boolean {
    const sel = st.selection;
    const sb = selectionBox();
    if (!sel || !sb) return false;
    const r = layout()[sel.page];
    const v = st.view;
    const pad = 6 / v.zoom;
    const hs = selectionHandles();
    const linear = hs.length === 2;
    for (const h of hs) {
      const hx = v.x + (r.x + h.x + (linear ? 0 : Math.sign(h.x - h.ax!) * pad)) * v.zoom;
      const hy = v.y + (r.y + h.y + (linear ? 0 : Math.sign(h.y - h.ay!) * pad)) * v.zoom;
      if (dist(sx, sy, hx, hy) > HANDLE + 12) continue;
      if (h.end !== undefined) {
        st.gesture = { kind: "endpoint", page: sel.page, id: sel.ids[0], idx: h.end, changed: false };
      } else {
        const free = selectedItems().every((i) => i.type === "shape" && !isLinear(i));
        st.gesture = { kind: "scale", page: sel.page, ax: h.ax!, ay: h.ay!, cx: h.x, cy: h.y, free, sx: 1, sy: 1 };
      }
      return true;
    }
    const [x, y] = local(sel.page, sx, sy);
    const items = selectedItems();
    const single = items.length === 1 && (items[0].type === "stroke" || items[0].type === "shape") ? items[0] : null;
    const inside = single
      ? hitItem(single, x, y, 16 / v.zoom)
      : x >= sb.x - pad && x <= sb.x + sb.w + pad && y >= sb.y - pad && y <= sb.y + sb.h + pad;
    if (!inside) return false;
    st.gesture = { kind: "move", page: sel.page, sx, sy, dx: 0, dy: 0 };
    return true;
  }

  /** Element an der Stelle finden (oberstes zuerst). */
  function itemAt(page: number, x: number, y: number) {
    const tol = 10 / st.view.zoom;
    return [...st.pages[page].items].reverse().find((i) => hitItem(i, x, y, tol));
  }

  function render() {
    st.raf = 0;
    const canvas = canvasRef.current;
    if (!canvas || !st.size.w) return;
    if (st.sceneDirty || !st.scene) drawScene(canvas);
    const ctx = canvas.getContext("2d")!;
    const { dpr } = st.size;
    const v = st.view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(st.scene!, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.setTransform(dpr * v.zoom, 0, 0, dpr * v.zoom, dpr * v.x, dpr * v.y);
    const L = layout();
    const z = v.zoom;
    const g = st.gesture;

    if (g && "page" in g) {
      const r = L[g.page];
      ctx.save();
      ctx.translate(r.x, r.y);
      if (g.kind === "draw" || g.kind === "shape") {
        ctx.beginPath();
        ctx.rect(0, 0, r.w, r.h);
        ctx.clip();
      }
      if (g.kind === "draw") {
        const s = st.settings[g.tool];
        const marker = g.tool === "marker";
        if (g.snapped) drawShape(ctx, { kind: g.snapped.kind, pts: g.snapped.pts, color: s.color, width: s.width * st.unit, marker });
        else drawStroke(ctx, { pts: g.pts, color: s.color, width: s.width * st.unit, marker });
      } else if (g.kind === "shape") {
        const preview = shapeFromGesture(g);
        if (preview) drawShape(ctx, preview);
      } else if (g.kind === "lasso" && g.pts.length > 2) {
        ctx.beginPath();
        ctx.moveTo(g.pts[0], g.pts[1]);
        for (let i = 2; i < g.pts.length; i += 2) ctx.lineTo(g.pts[i], g.pts[i + 1]);
        ctx.fillStyle = "rgba(37,99,235,0.07)";
        ctx.fill();
        ctx.setLineDash([6 / z, 4 / z]);
        ctx.lineWidth = 1.6 / z;
        ctx.strokeStyle = "#2563eb";
        ctx.stroke();
      } else if (g.kind === "erase") {
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.06)";
        ctx.fill();
        ctx.lineWidth = 1.5 / z;
        ctx.strokeStyle = "#78716c";
        ctx.stroke();
      }
      ctx.restore();
    }

    // Auswahl-Rahmen
    const sb = selectionBox();
    if (st.selection && sb) {
      const r = L[st.selection.page];
      const pad = 6 / z;
      ctx.save();
      ctx.translate(r.x, r.y);
      const hs = selectionHandles();
      const linear = hs.length === 2;
      ctx.strokeStyle = "#2563eb";
      if (!linear) {
        ctx.setLineDash([5 / z, 4 / z]);
        ctx.lineWidth = 1.5 / z;
        ctx.strokeRect(sb.x - pad, sb.y - pad, sb.w + pad * 2, sb.h + pad * 2);
        ctx.setLineDash([]);
      }
      for (const h of hs) {
        const hx = h.x + (linear ? 0 : Math.sign(h.x - h.ax!) * pad);
        const hy = h.y + (linear ? 0 : Math.sign(h.y - h.ay!) * pad);
        ctx.beginPath();
        ctx.arc(hx, hy, HANDLE / 2 / z + 2 / z, 0, Math.PI * 2);
        ctx.fillStyle = linear ? "#2563eb" : "#fff";
        ctx.fill();
        ctx.lineWidth = 2.5 / z;
        ctx.strokeStyle = linear ? "#fff" : "#2563eb";
        ctx.stroke();
      }
      ctx.restore();
    }
    positionOverlays(sb);
  }

  /** Textfeld und Auswahl-Leiste an die richtige Stelle schieben. */
  function positionOverlays(sb: Box | null) {
    const v = st.view;
    const ed = st.editing;
    const tw = textWrapRef.current;
    if (ed && tw) {
      const item = st.pages[ed.page]?.items.find((i) => i.id === ed.id) as TextItem | undefined;
      if (item) {
        const r = layout()[ed.page];
        tw.style.transform = `translate(${v.x + (r.x + item.x) * v.zoom}px, ${v.y + (r.y + item.y) * v.zoom}px) scale(${v.zoom})`;
        tw.style.width = `${item.w}px`;
        tw.style.outline = `${1.5 / v.zoom}px dashed #2563eb`;
        tw.style.outlineOffset = `${4 / v.zoom}px`;
      }
    }
    const bar = selBarRef.current;
    if (bar) {
      if (!st.selection || !sb || st.gesture?.kind === "move" || st.gesture?.kind === "scale" || st.gesture?.kind === "endpoint") {
        bar.style.visibility = "hidden";
      } else {
        const b = toScreenBox(st.selection.page, sb);
        const bw = bar.offsetWidth;
        const bh = bar.offsetHeight;
        let top = b.y - bh - 16;
        if (top < 8) top = b.y + b.h + 20;
        top = Math.min(Math.max(8, top), st.size.h - bh - 8);
        const left = Math.min(Math.max(8, b.x + b.w / 2 - bw / 2), st.size.w - bw - 8);
        bar.style.transform = `translate(${left}px, ${top}px)`;
        bar.style.visibility = "visible";
      }
    }
  }

  /* ---------------- Änderungen und Verlauf ---------------- */

  function setPages(next: Page[], record = true) {
    if (record) {
      st.undo.push(st.pages);
      if (st.undo.length > 150) st.undo.shift();
      st.redo = [];
    }
    st.pages = next;
    st.saved = false;
    st.sceneDirty = true;
    schedule();
    bump();
  }

  const withItems = (pi: number, fn: (items: Item[]) => Item[], pages = st.pages) =>
    pages.map((p, i) => (i === pi ? { ...p, items: fn(p.items) } : p));

  function addItems(pi: number, items: Item[]) {
    setPages(withItems(pi, (list) => [...list, ...items]));
  }

  function undo() {
    finishEditing();
    const prev = st.undo.pop();
    if (!prev) return;
    st.redo.push(st.pages);
    st.pages = prev;
    st.selection = null;
    st.saved = false;
    invalidate();
    bump();
  }

  function redo() {
    finishEditing();
    const next = st.redo.pop();
    if (!next) return;
    st.undo.push(st.pages);
    st.pages = next;
    st.selection = null;
    st.saved = false;
    invalidate();
    bump();
  }

  function notify(msg: string) {
    st.notice = msg;
    clearTimeout(st.noticeTimer);
    st.noticeTimer = window.setTimeout(() => {
      st.notice = null;
      bump();
    }, 3000);
    bump();
  }

  /* ---------------- Formen ---------------- */

  function shapeFromGesture(g: Extract<Gesture, { kind: "shape" }>): Omit<ShapeItem, "id" | "type"> | null {
    const { x1, y1 } = g;
    let { x2, y2 } = g;
    if (dist(x1, y1, x2, y2) * st.view.zoom < 3) return null;
    if (g.tool === "dimension") {
      const s = st.settings.dimension;
      return { kind: "dimension", pts: [x1, y1, x2, y2], color: s.color, width: s.width * st.unit, label: "", size: (12 + s.width * 2) * st.unit };
    }
    const s = st.settings.shape;
    const base = { color: s.color, width: s.width * st.unit, ...(s.fill ? { fill: true } : {}) };
    switch (s.kind) {
      case "line":
      case "arrow":
        return { ...base, kind: s.kind, pts: [x1, y1, x2, y2] };
      case "rect":
      case "ellipse":
        return { ...base, kind: s.kind, pts: [x1, y1, x2, y2] };
      case "triangle": {
        const top = Math.min(y1, y2);
        const bottom = Math.max(y1, y2);
        [x2, y2] = [Math.max(x1, g.x2), bottom];
        const left = Math.min(x1, g.x2);
        return { ...base, kind: "triangle", pts: [(left + x2) / 2, top, x2, y2, left, bottom] };
      }
    }
  }

  /* ---------------- Text ---------------- */

  function startEditing(page: number, id: string, before: Page[] | null) {
    st.selection = null;
    st.editing = { page, id, before };
    const item = st.pages[page].items.find((i) => i.id === id) as TextItem;
    st.pendingSize = item.size;
    st.sceneDirty = true;
    flushSync(bump);
    render();
    const el = textElRef.current;
    if (el) {
      el.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    setTimeout(ensureTextVisible, 350);
  }

  function ensureTextVisible() {
    const ed = st.editing;
    const tw = textWrapRef.current;
    if (!ed || !tw) return;
    const rect = tw.getBoundingClientRect();
    const top = rect.top - st.size.top;
    const bottom = rect.bottom - st.size.top;
    const limit = st.size.h - 16;
    if (bottom > limit) st.view.y -= Math.min(bottom - limit, top - 16);
    else if (top < 8) st.view.y += 8 - top;
    else return;
    invalidate();
  }

  function finishEditing() {
    const ed = st.editing;
    if (!ed) return;
    const el = textElRef.current;
    const page = st.pages[ed.page];
    const item = page?.items.find((i) => i.id === ed.id) as TextItem | undefined;
    st.editing = null;
    el?.blur();
    if (!item) return bump();
    const paras = el ? htmlToParas(el) : item.paras;
    const before = ed.before ?? st.pages;
    if (isEmptyText(paras)) {
      const next = withItems(ed.page, (l) => l.filter((i) => i.id !== ed.id));
      if (ed.before && !ed.before[ed.page].items.some((i) => i.id === ed.id)) {
        // neues, leeres Textfeld: einfach weglassen
        st.pages = ed.before;
        st.sceneDirty = true;
        schedule();
        bump();
        return;
      }
      st.pages = before;
      setPages(next);
      return;
    }
    const updated: TextItem = { ...item, paras };
    const next = withItems(ed.page, (l) => l.map((i) => (i.id === ed.id ? updated : i)));
    const original = before[ed.page]?.items.find((i) => i.id === ed.id) as TextItem | undefined;
    if (original && original.w === updated.w && original.x === updated.x && original.y === updated.y && JSON.stringify(original.paras) === JSON.stringify(paras)) {
      // nichts geändert
      st.pages = before;
      st.sceneDirty = true;
      schedule();
      bump();
      return;
    }
    st.pages = before;
    setPages(next);
  }

  function textTap(page: number, x: number, y: number) {
    const tol = 6 / st.view.zoom;
    const items = st.pages[page].items;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.type === "text" && hitItem(it, x, y, tol)) return startEditing(page, it.id, st.pages);
    }
    const p = st.pages[page];
    const size = st.settings.text.size * st.unit;
    const w = Math.min(p.w - 16 * st.unit, Math.max(180 * st.unit, p.w * 0.55));
    const nx = Math.max(8 * st.unit, Math.min(x, p.w - w - 8 * st.unit));
    const item: TextItem = { id: newId(), type: "text", x: nx, y: Math.max(0, y - size * 0.7), w, size, paras: [] };
    const before = st.pages;
    st.pages = withItems(page, (l) => [...l, item]);
    st.sceneDirty = true;
    startEditing(page, item.id, before);
  }

  function exec(cmd: string, value?: string) {
    const el = textElRef.current;
    if (!el) return;
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    document.execCommand("styleWithCSS", false, "true");
    const ok = document.execCommand(cmd, false, value);
    if (!ok && cmd === "hiliteColor") document.execCommand("backColor", false, value);
    normalizeSizes();
    updateFmt();
  }

  /** Schriftgröße: Browser kennen nur Stufen 1–7, daher Stufe 7 setzen und durch die echte Größe ersetzen. */
  function setTextSize(px: number) {
    st.pendingSize = px;
    exec("fontSize", "7");
  }

  function normalizeSizes() {
    const el = textElRef.current;
    if (!el) return;
    const px = `${st.pendingSize}px`;
    el.querySelectorAll("font[size]").forEach((f) => {
      const span = document.createElement("span");
      span.style.fontSize = px;
      const color = f.getAttribute("color");
      if (color) span.style.color = color;
      while (f.firstChild) span.appendChild(f.firstChild);
      f.replaceWith(span);
    });
    el.querySelectorAll<HTMLElement>("[style]").forEach((n) => {
      const fs = n.style.fontSize;
      if (fs === "xxx-large" || fs === "-webkit-xxx-large") n.style.fontSize = px;
    });
  }

  function updateFmt() {
    if (!st.editing) return;
    const f = {
      b: document.queryCommandState("bold"),
      i: document.queryCommandState("italic"),
      u: document.queryCommandState("underline"),
      s: document.queryCommandState("strikeThrough"),
    };
    if (f.b !== st.fmt.b || f.i !== st.fmt.i || f.u !== st.fmt.u || f.s !== st.fmt.s) {
      st.fmt = f;
      bump();
    }
  }

  /* ---------------- Auswahl ---------------- */

  function selectedItems(): Item[] {
    const sel = st.selection;
    if (!sel) return [];
    return st.pages[sel.page].items.filter((i) => sel.ids.includes(i.id));
  }

  function deleteSelection() {
    const sel = st.selection;
    if (!sel) return;
    st.selection = null;
    setPages(withItems(sel.page, (l) => l.filter((i) => !sel.ids.includes(i.id))));
  }

  function duplicateSelection() {
    const sel = st.selection;
    if (!sel) return;
    const off = 20 * st.unit;
    const copies = selectedItems().map((i) => ({ ...transformItem(i, 0, 0, 1, off, off), id: newId() }));
    st.selection = { page: sel.page, ids: copies.map((c) => c.id) };
    addItems(sel.page, copies);
  }

  function recolorSelection(color: string) {
    const sel = st.selection;
    if (!sel) return;
    setPages(
      withItems(sel.page, (l) =>
        l.map((i) => {
          if (!sel.ids.includes(i.id)) return i;
          if (i.type === "stroke" || i.type === "shape") return { ...i, color };
          if (i.type === "text") return { ...i, paras: mapRuns(i.paras, (r) => ({ ...r, color })) };
          return i;
        }),
      ),
    );
  }

  function editSelectedText() {
    const sel = st.selection;
    const item = selectedItems()[0];
    if (!sel || !item) return;
    if (item.type === "text") {
      st.tool = "text";
      startEditing(sel.page, item.id, st.pages);
    } else if (item.type === "shape" && item.kind === "dimension") {
      openDimPrompt(sel.page, item.id, false);
    }
  }

  /* ---------------- Maß-Beschriftung ---------------- */

  function openDimPrompt(page: number, id: string, isNew: boolean) {
    const item = st.pages[page].items.find((i) => i.id === id) as ShapeItem | undefined;
    if (!item) return;
    const unit = st.settings.dimension.unit;
    let value = item.label ?? "";
    if (unit && value.endsWith(` ${unit}`)) value = value.slice(0, -unit.length - 1);
    st.dim = { page, id, value, isNew };
    flushSync(bump);
    dimInputRef.current?.focus();
  }

  function applyDim(label: string | null) {
    const d = st.dim;
    st.dim = null;
    if (!d) return bump();
    if (label === null) return bump();
    setPages(
      withItems(d.page, (l) => l.map((i) => (i.id === d.id ? { ...i, label } : i))),
      !d.isNew,
    );
  }

  /* ---------------- Bilder einfügen ---------------- */

  async function insertImage(file: File) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error());
        i.src = url;
      });
      const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const src = c.toDataURL("image/jpeg", 0.85);
      const pi = currentPage();
      const page = st.pages[pi];
      let w = page.w * 0.7;
      let h = (w * c.height) / c.width;
      if (h > page.h * 0.6) {
        h = page.h * 0.6;
        w = (h * c.width) / c.height;
      }
      const [cx, cy] = local(pi, st.size.w / 2, st.size.h / 2);
      const item: ImageItem = {
        id: newId(),
        type: "image",
        x: Math.max(0, Math.min(page.w - w, cx - w / 2)),
        y: Math.max(0, Math.min(page.h - h, cy - h / 2)),
        w,
        h,
        src,
      };
      finishEditing();
      st.tool = "lasso";
      st.selection = { page: pi, ids: [item.id] };
      addItems(pi, [item]);
      notify("Bild eingefügt. Ziehen zum Verschieben, Ecke ziehen zum Vergrößern.");
    } catch {
      notify("Dieses Bild kann der Browser nicht öffnen.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ---------------- Seiten (nur Notizen) ---------------- */

  function addPage() {
    const pi = currentPage();
    const cur = st.pages[pi];
    const next = [...st.pages];
    next.splice(pi + 1, 0, { w: cur.w, h: cur.h, paper: cur.paper, items: [] });
    st.sheet = null;
    setPages(next);
    const r = layout()[pi + 1];
    st.view.y = 12 - r.y * st.view.zoom;
    clampView();
    invalidate();
  }

  function deletePage() {
    if (st.pages.length < 2) return;
    const pi = currentPage();
    st.sheet = null;
    st.selection = null;
    setPages(st.pages.filter((_, i) => i !== pi));
    clampView();
  }

  function setPaper(paper: Paper, all: boolean) {
    const pi = currentPage();
    setPages(st.pages.map((p, i) => (all || i === pi ? { ...p, paper } : p)));
  }

  /* ---------------- Werkzeuge ---------------- */

  function setTool(t: Tool) {
    finishEditing();
    if (t !== "lasso") st.selection = null;
    st.tool = t;
    invalidate();
    bump();
  }

  function updateSettings(fn: (s: ToolSettings) => ToolSettings) {
    st.settings = fn(st.settings);
    saveSettings(st.settings);
    bump();
  }

  /* ---------------- Eingabe (Finger, Stift, Maus) ---------------- */

  function pos(e: PointerEvent | MouseEvent) {
    return { sx: e.clientX - st.size.left, sy: e.clientY - st.size.top };
  }

  function touchPointers() {
    return [...st.pointers.values()].filter((p) => p.type === "touch");
  }

  function endGesture(cancel: boolean) {
    const g = st.gesture;
    st.gesture = null;
    if (!g) return;
    switch (g.kind) {
      case "draw": {
        clearTimeout(g.timer);
        if (cancel) break;
        {
          const b = boxOfPts(g.pts);
          const hit = !g.snapped && Math.max(b.w, b.h) * st.view.zoom < 5 ? itemAt(g.page, g.pts[0], g.pts[1]) : undefined;
          if (hit) {
            // Kurzes Antippen auf etwas Vorhandenes: auswählen statt Punkt malen
            st.selection = { page: g.page, ids: [hit.id] };
            bump();
            break;
          }
        }
        const s = st.settings[g.tool];
        const marker = g.tool === "marker" ? { marker: true } : {};
        const width = s.width * st.unit;
        const item: Item = g.snapped
          ? { id: newId(), type: "shape", kind: g.snapped.kind, pts: g.snapped.pts, color: s.color, width, ...marker }
          : { id: newId(), type: "stroke", pts: g.pts, color: s.color, width, ...marker };
        addItems(g.page, [item]);
        break;
      }
      case "shape": {
        if (cancel) break;
        const shape = shapeFromGesture(g);
        if (!shape) {
          const hit = itemAt(g.page, g.x1, g.y1);
          if (hit) {
            st.selection = { page: g.page, ids: [hit.id] };
            bump();
          }
          break;
        }
        const item: ShapeItem = { id: newId(), type: "shape", ...shape };
        addItems(g.page, [item]);
        // gleich auswählen, damit man es direkt anpassen kann
        st.selection = { page: g.page, ids: [item.id] };
        bump();
        if (item.kind === "dimension") openDimPrompt(g.page, item.id, true);
        break;
      }
      case "erase":
        if (g.changed && !cancel) setPages(withItems(g.page, () => g.items));
        else invalidate();
        break;
      case "lasso": {
        if (cancel) break;
        const items = st.pages[g.page].items;
        let ids: string[];
        if (g.len < 12) {
          const tol = 10 / st.view.zoom;
          const hit = [...items].reverse().find((i) => hitItem(i, g.pts[0], g.pts[1], tol));
          ids = hit ? [hit.id] : [];
        } else {
          ids = items.filter((i) => itemInLasso(i, g.pts)).map((i) => i.id);
        }
        st.selection = ids.length ? { page: g.page, ids } : null;
        bump();
        break;
      }
      case "move":
      case "scale":
      case "endpoint": {
        const live = st.live;
        st.live = null;
        const moved = g.kind === "move" ? Math.abs(g.dx) + Math.abs(g.dy) > 0 : g.kind === "scale" ? g.sx !== 1 || g.sy !== 1 : g.changed;
        if (live && moved && !cancel) setPages(withItems(g.page, () => live.items));
        else invalidate();
        if (g.kind === "move" && st.tool === "text") {
          st.selection = null;
          bump();
        }
        break;
      }
      case "tap":
        if (!cancel) textTap(g.page, g.x, g.y);
        break;
      default:
        invalidate();
    }
    schedule();
  }

  function startPinch() {
    const [a, b] = touchPointers();
    const g = st.gesture;
    // Eine gerade erst begonnene Geste war vermutlich der erste Finger der Zoom-Geste
    if (g) endGesture(g.kind === "tap" || performance.now() - st.gestureStart < 250);
    st.owner = -1;
    st.gesture = {
      kind: "pinch",
      d0: dist(a.x, a.y, b.x, b.y),
      mx0: (a.x + b.x) / 2,
      my0: (a.y + b.y) / 2,
      v0: { ...st.view },
    };
  }

  function onDown(e: PointerEvent) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    st.size.left = rect.left;
    st.size.top = rect.top;
    const { sx, sy } = pos(e);
    st.pointers.set(e.pointerId, { x: sx, y: sy, type: e.pointerType });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* egal */
    }
    if (st.editing) {
      // Tippen neben das Textfeld beendet die Eingabe
      finishEditing();
      st.gesture = { kind: "wait" };
      return;
    }
    if (e.pointerType === "pen") st.penSeen = true;
    // Während mit dem Stift gezeichnet wird, zählen Finger (Handballen) nicht
    if (e.pointerType === "touch" && st.gesture && st.ownerType === "pen") return;
    if (e.pointerType === "touch" && touchPointers().length >= 2) return startPinch();
    const penOverPalm = e.pointerType === "pen" && (st.gesture?.kind === "pan" || st.gesture?.kind === "wait");
    if (st.gesture && !penOverPalm) return;
    st.owner = e.pointerId;
    st.ownerType = e.pointerType;
    st.gestureStart = performance.now();
    if ((e.pointerType === "mouse" && e.button === 1) || (e.pointerType === "touch" && st.penSeen)) {
      st.gesture = { kind: "pan", sx, sy };
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) {
      st.gesture = { kind: "wait" };
      return;
    }

    const tool = st.tool;
    if (st.selection && tool !== "eraser") {
      if (grabSelection(sx, sy)) return schedule();
      st.selection = null;
      bump();
    }
    const pi = pageAt(sx, sy);
    const [x, y] = local(pi, sx, sy);
    if (tool === "pen" || tool === "marker") {
      const g: Gesture = { kind: "draw", page: pi, tool, pts: [x, y], anchorX: sx, anchorY: sy, timer: 0, snapped: null };
      st.gesture = g;
      armHold(g);
    } else if (tool === "shape" || tool === "dimension") {
      st.gesture = { kind: "shape", page: pi, tool, x1: x, y1: y, x2: x, y2: y };
    } else if (tool === "eraser") {
      const r = (st.settings.eraser.size || ERASER_SIZES[1]) / 2 / st.view.zoom;
      const g: Gesture = { kind: "erase", page: pi, x, y, r, items: st.pages[pi].items, changed: false };
      st.gesture = g;
      applyErase(g, x, y);
    } else if (tool === "lasso") {
      st.gesture = { kind: "lasso", page: pi, pts: [x, y], len: 0, lastSX: sx, lastSY: sy };
      bump();
    } else if (tool === "text") {
      // Auf vorhandenen Text tippen = bearbeiten, darauf ziehen = verschieben
      const tol = 6 / st.view.zoom;
      const hit = [...st.pages[pi].items].reverse().find((i) => i.type === "text" && hitItem(i, x, y, tol));
      st.gesture = { kind: "tap", page: pi, x, y, sx, sy, hit: hit?.id };
    }
    schedule();
  }

  function armHold(g: Extract<Gesture, { kind: "draw" }>) {
    clearTimeout(g.timer);
    g.timer = window.setTimeout(() => {
      if (st.gesture !== g || g.snapped) return;
      const b = boxOfPts(g.pts);
      if (Math.hypot(b.w, b.h) * st.view.zoom < 16) return;
      const n = g.pts.length;
      if (g.tool === "marker") g.snapped = { kind: "line", pts: [g.pts[0], g.pts[1], g.pts[n - 2], g.pts[n - 1]] };
      else g.snapped = recognize(g.pts);
      if (g.snapped.kind === "line") {
        const [x1, y1, x2, y2] = g.snapped.pts;
        g.snapped.pts = [x1, y1, ...snapAngle(x1, y1, x2, y2)];
      }
      schedule();
    }, 450);
  }

  function applyErase(g: Extract<Gesture, { kind: "erase" }>, x: number, y: number) {
    const res = erase(g.items, [g.x, g.y, x, y], g.r, st.settings.eraser.whole);
    g.x = x;
    g.y = y;
    if (res) {
      g.items = res;
      g.changed = true;
      st.sceneDirty = true;
    }
  }

  function onMove(e: PointerEvent) {
    const p = st.pointers.get(e.pointerId);
    if (!p) return;
    const { sx, sy } = pos(e);
    p.x = sx;
    p.y = sy;
    const g = st.gesture;
    if (!g) return;
    if (g.kind !== "pinch" && e.pointerId !== st.owner) return;
    switch (g.kind) {
      case "pinch": {
        const t = touchPointers();
        if (t.length < 2) return;
        const [a, b] = t;
        const d = dist(a.x, a.y, b.x, b.y);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const v = st.view;
        const z = Math.min(maxZoom(), Math.max(minZoom(), g.v0.zoom * (d / g.d0)));
        const px = (g.mx0 - g.v0.x) / g.v0.zoom;
        const py = (g.my0 - g.v0.y) / g.v0.zoom;
        v.zoom = z;
        v.x = mx - px * z;
        v.y = my - py * z;
        clampView();
        st.sceneDirty = true;
        break;
      }
      case "pan":
        st.view.x += sx - g.sx;
        st.view.y += sy - g.sy;
        g.sx = sx;
        g.sy = sy;
        clampView();
        st.sceneDirty = true;
        break;
      case "draw": {
        const evs = (e.getCoalescedEvents?.() ?? []).length ? e.getCoalescedEvents() : [e];
        const [lx, ly] = local(g.page, sx, sy);
        if (g.snapped) {
          if (g.snapped.kind === "line") {
            const [x1, y1] = g.snapped.pts;
            g.snapped.pts = [x1, y1, ...snapAngle(x1, y1, lx, ly)];
          }
        } else {
          const minD = 0.8 / st.view.zoom;
          for (const ev of evs) {
            const q = pos(ev);
            const [x, y] = local(g.page, q.sx, q.sy);
            const n = g.pts.length;
            if (dist(g.pts[n - 2], g.pts[n - 1], x, y) >= minD) g.pts.push(x, y);
          }
          if (dist(sx, sy, g.anchorX, g.anchorY) > 6) {
            g.anchorX = sx;
            g.anchorY = sy;
            armHold(g);
          }
        }
        break;
      }
      case "shape": {
        const [x, y] = local(g.page, sx, sy);
        const linear = g.tool === "dimension" || st.settings.shape.kind === "line" || st.settings.shape.kind === "arrow";
        [g.x2, g.y2] = linear ? snapAngle(g.x1, g.y1, x, y) : [x, y];
        break;
      }
      case "erase": {
        const [x, y] = local(g.page, sx, sy);
        applyErase(g, x, y);
        break;
      }
      case "lasso": {
        const [x, y] = local(g.page, sx, sy);
        g.pts.push(x, y);
        g.len += dist(sx, sy, g.lastSX, g.lastSY);
        g.lastSX = sx;
        g.lastSY = sy;
        break;
      }
      case "move": {
        g.dx = (sx - g.sx) / st.view.zoom;
        g.dy = (sy - g.sy) / st.view.zoom;
        const sel = st.selection!;
        st.live = { page: g.page, items: st.pages[g.page].items.map((i) => (sel.ids.includes(i.id) ? transformItem(i, 0, 0, 1, g.dx, g.dy) : i)) };
        st.sceneDirty = true;
        break;
      }
      case "scale": {
        const [x, y] = local(g.page, sx, sy);
        const vx = g.cx - g.ax;
        const vy = g.cy - g.ay;
        if (g.free) {
          g.sx = Math.abs(vx) > 0.5 ? Math.max(0.05, (x - g.ax) / vx) : 1;
          g.sy = Math.abs(vy) > 0.5 ? Math.max(0.05, (y - g.ay) / vy) : 1;
        } else {
          const s = Math.max(0.05, ((x - g.ax) * vx + (y - g.ay) * vy) / (vx * vx + vy * vy || 1));
          g.sx = g.sy = s;
        }
        const sel = st.selection!;
        st.live = {
          page: g.page,
          items: st.pages[g.page].items.map((i) =>
            !sel.ids.includes(i.id) ? i : g.free && i.type === "shape" ? stretchShape(i, g.ax, g.ay, g.sx, g.sy) : transformItem(i, g.ax, g.ay, g.sx, 0, 0),
          ),
        };
        st.sceneDirty = true;
        break;
      }
      case "endpoint": {
        const [x, y] = local(g.page, sx, sy);
        st.live = {
          page: g.page,
          items: st.pages[g.page].items.map((i) => {
            if (i.id !== g.id || i.type !== "shape") return i;
            const p = [...i.pts];
            const o = 1 - g.idx;
            const [nx, ny] = snapAngle(p[o * 2], p[o * 2 + 1], x, y);
            p[g.idx * 2] = nx;
            p[g.idx * 2 + 1] = ny;
            return { ...i, pts: p };
          }),
        };
        g.changed = true;
        st.sceneDirty = true;
        break;
      }
      case "tap":
        if (dist(sx, sy, g.sx, g.sy) > 8) {
          if (g.hit) {
            st.selection = { page: g.page, ids: [g.hit] };
            st.gesture = { kind: "move", page: g.page, sx: g.sx, sy: g.sy, dx: 0, dy: 0 };
            return onMove(e);
          }
          st.gesture = { kind: "pan", sx, sy };
        }
        break;
    }
    schedule();
  }

  function onUp(e: PointerEvent, cancel = false) {
    if (!st.pointers.has(e.pointerId)) return;
    st.pointers.delete(e.pointerId);
    const g = st.gesture;
    if (!g) return;
    if (g.kind === "pinch") {
      if (touchPointers().length < 2) st.gesture = st.pointers.size ? { kind: "wait" } : null;
      return;
    }
    if (g.kind === "wait") {
      if (st.pointers.size === 0) st.gesture = null;
      return;
    }
    if (e.pointerId !== st.owner) return;
    endGesture(cancel);
    st.owner = -1;
    st.ownerType = "";
    if (st.pointers.size > 0) st.gesture = { kind: "wait" };
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? st.size.h : 1;
    const { sx, sy } = pos(e);
    if (e.ctrlKey || e.metaKey) zoomAt(sx, sy, Math.exp(-e.deltaY * k * 0.01));
    else {
      st.view.x -= (e.shiftKey ? e.deltaY : e.deltaX) * k;
      st.view.y -= (e.shiftKey ? 0 : e.deltaY) * k;
      clampView();
      invalidate();
    }
  }

  function onKey(e: KeyboardEvent) {
    if (st.saving) return;
    if (st.editing) {
      if (e.key === "Escape") {
        e.preventDefault();
        finishEditing();
      }
      return;
    }
    if (st.dim || st.sheet) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.isContentEditable)) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    if (mod && k === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (mod && k === "y") {
      e.preventDefault();
      redo();
    } else if ((e.key === "Delete" || e.key === "Backspace") && st.selection) {
      e.preventDefault();
      deleteSelection();
    } else if (e.key === "Escape" && st.selection) {
      st.selection = null;
      invalidate();
      bump();
    }
  }

  const updateFmtRef = useRef(updateFmt);
  updateFmtRef.current = updateFmt;

  // Aktuelle Funktionen für die (einmal angemeldeten) Ereignisse
  const handlers = useRef({ onDown, onMove, onUp, onWheel, onKey, render, fitView, clampView, ensureTextVisible });
  handlers.current = { onDown, onMove, onUp, onWheel, onKey, render, fitView, clampView, ensureTextVisible };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const h = handlers;
    const down = (e: PointerEvent) => h.current.onDown(e);
    const move = (e: PointerEvent) => h.current.onMove(e);
    const up = (e: PointerEvent) => h.current.onUp(e);
    const cancel = (e: PointerEvent) => h.current.onUp(e, true);
    const wheel = (e: WheelEvent) => h.current.onWheel(e);
    const key = (e: KeyboardEvent) => h.current.onKey(e);
    const stop = (e: Event) => e.preventDefault();
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", cancel);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("contextmenu", stop);
    window.addEventListener("keydown", key);
    // Safari: Trackpad-Zoom und Seiten-Zoom verhindern
    const gesture = (e: Event) => {
      e.preventDefault();
    };
    wrap.addEventListener("gesturestart", gesture);
    wrap.addEventListener("gesturechange", gesture);

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      st.size = { w: r.width, h: r.height, dpr, left: r.left, top: r.top };
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      canvas.style.width = `${r.width}px`;
      canvas.style.height = `${r.height}px`;
      if (!st.fitted && r.width > 0) {
        st.fitted = true;
        h.current.fitView();
      } else h.current.clampView();
      st.sceneDirty = true;
      h.current.render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // iPhone: Tastatur verkleinert den sichtbaren Bereich → Editor anpassen
    const vv = window.visualViewport;
    const fitViewport = () => {
      const root = rootRef.current;
      if (!root || !vv) return;
      root.style.top = `${vv.offsetTop}px`;
      root.style.height = `${vv.height}px`;
      setTimeout(() => h.current.ensureTextVisible(), 50);
    };
    vv?.addEventListener("resize", fitViewport);
    vv?.addEventListener("scroll", fitViewport);
    fitViewport();

    const sel = () => h.current && st.editing && updateFmtRef.current();
    document.addEventListener("selectionchange", sel);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("contextmenu", stop);
      window.removeEventListener("keydown", key);
      wrap.removeEventListener("gesturestart", gesture);
      wrap.removeEventListener("gesturechange", gesture);
      vv?.removeEventListener("resize", fitViewport);
      vv?.removeEventListener("scroll", fitViewport);
      document.removeEventListener("selectionchange", sel);
      ro.disconnect();
      cancelAnimationFrame(st.raf);
      clearTimeout(st.noticeTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [st]);

  // Nach jeder Änderung der Oberfläche die Overlays neu platzieren
  useLayoutEffect(() => {
    schedule();
  });

  /* ---------------- Speichern und Schließen ---------------- */

  async function save() {
    finishEditing();
    st.selection = null;
    st.saving = true;
    bump();
    invalidate();
    let result: SaveResult = "cancel";
    try {
      result = await onSave({ unit: st.unit, pages: st.pages });
    } finally {
      st.saving = false;
      bump();
    }
    if (result === "close") onClose();
    else if (result === "stay") {
      st.saved = true;
      bump();
    }
  }

  function requestClose() {
    finishEditing();
    if (st.saved || (st.undo.length === 0 && st.pages === initial.pages)) return onClose();
    st.sheet = "close";
    bump();
  }

  /* ---------------- Oberfläche ---------------- */

  const editingItem = st.editing ? (st.pages[st.editing.page]?.items.find((i) => i.id === st.editing!.id) as TextItem | undefined) : undefined;
  const sel = selectedItems();
  const singleText = sel.length === 1 && sel[0].type === "text";
  const singleDim = sel.length === 1 && sel[0].type === "shape" && sel[0].kind === "dimension";
  const zoomPct = Math.round((st.view.zoom / st.fitZoom) * 100);
  const pageNo = st.pages.length > 1 ? currentPage() + 1 : 0;

  return (
    <div ref={rootRef} className="editor-root fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-stone-100 select-none">
      <div className="pt-safe shrink-0 border-b border-stone-200 bg-white shadow-sm">
        <TopBar
          title={title}
          subtitle={subtitle}
          canUndo={st.undo.length > 0}
          canRedo={st.redo.length > 0}
          onUndo={undo}
          onRedo={redo}
          onClose={requestClose}
          onSave={save}
          saving={st.saving}
        />
        <ToolBar
          tool={st.tool}
          settings={st.settings}
          mode={mode}
          onTool={setTool}
          onImage={(f) => void insertImage(f)}
          onPages={() => {
            finishEditing();
            st.sheet = "pages";
            bump();
          }}
        />
        {editingItem ? (
          <FormatBar
            fmt={st.fmt}
            size={st.pendingSize / st.unit}
            unit={st.unit}
            onExec={exec}
            onSize={(s) => setTextSize(s * st.unit)}
            onDone={finishEditing}
          />
        ) : (
          <OptionsBar tool={st.tool} settings={st.settings} onChange={updateSettings} />
        )}
      </div>

      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden" style={{ touchAction: "none" }}>
        <canvas ref={canvasRef} className="absolute inset-0 block" style={{ touchAction: "none", WebkitTouchCallout: "none", WebkitUserSelect: "none" }} />

        {editingItem && (
          <TextBox
            key={editingItem.id}
            item={editingItem}
            defaultColor={st.settings.text.color}
            wrapRef={textWrapRef}
            elRef={textElRef}
            onInput={() => {
              normalizeSizes();
            }}
            onWidth={(w) => {
              const ed = st.editing;
              if (!ed) return;
              st.pages = withItems(ed.page, (l) => l.map((i) => (i.id === ed.id && i.type === "text" ? { ...i, w: Math.max(40 * st.unit, w) } : i)));
              schedule();
            }}
            onMoveBy={(dx, dy, start) => {
              const ed = st.editing;
              if (!ed) return;
              st.pages = withItems(ed.page, (l) => l.map((i) => (i.id === ed.id && i.type === "text" ? { ...i, x: start.x + dx, y: Math.max(0, start.y + dy) } : i)));
              st.sceneDirty = true;
              schedule();
            }}
            zoom={() => st.view.zoom}
          />
        )}

        {st.selection && sel.length > 0 && (
          <SelectionBar
            barRef={selBarRef}
            canRecolor={sel.some((i) => i.type !== "image")}
            canEdit={singleText || singleDim}
            editLabel={singleDim ? "Maß ändern" : "Text bearbeiten"}
            onDelete={deleteSelection}
            onDuplicate={duplicateSelection}
            onColor={recolorSelection}
            onEdit={editSelectedText}
          />
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-2 px-3 pb-[env(safe-area-inset-bottom)]">
          {pageNo > 0 && (
            <span className="rounded-full bg-black/55 px-3 py-1.5 text-sm font-semibold text-white">
              Seite {pageNo} / {st.pages.length}
            </span>
          )}
          {Math.abs(zoomPct - 100) > 3 && (
            <button
              onClick={() => {
                fitView();
                schedule();
                bump();
              }}
              className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-sm font-semibold text-white"
            >
              <Maximize2 className="size-4" /> {zoomPct} %
            </button>
          )}
        </div>

        {st.notice && (
          <div className="animate-fade-in pointer-events-none absolute inset-x-0 top-3 flex justify-center px-4">
            <div className="max-w-md rounded-2xl bg-wood-900/90 px-4 py-2.5 text-center font-semibold text-white shadow-lg">{st.notice}</div>
          </div>
        )}

        {st.saving && (
          <div className="absolute inset-0 grid place-items-center bg-white/40">
            <Loader2 className="size-10 animate-spin text-brand-700" />
          </div>
        )}
      </div>


      {st.dim && (
        <DimensionPrompt
          inputRef={dimInputRef}
          initial={st.dim.value}
          unit={st.settings.dimension.unit}
          onUnit={(u) => updateSettings((s) => ({ ...s, dimension: { ...s.dimension, unit: u } }))}
          onCancel={() => applyDim(null)}
          onApply={applyDim}
        />
      )}

      {st.sheet === "pages" && (
        <PagesSheet
          paper={st.pages[currentPage()].paper}
          canDelete={st.pages.length > 1}
          pageNo={currentPage() + 1}
          pageCount={st.pages.length}
          onPaper={setPaper}
          onAdd={addPage}
          onDelete={deletePage}
          onClose={() => {
            st.sheet = null;
            bump();
          }}
        />
      )}

      {st.sheet === "close" && (
        <ClosePrompt
          onDiscard={onClose}
          onSave={() => {
            st.sheet = null;
            void save();
          }}
          onCancel={() => {
            st.sheet = null;
            bump();
          }}
        />
      )}
    </div>
  );
}

/** Eingabefeld für Text, liegt genau über der Stelle auf der Seite. */
function TextBox({
  item,
  defaultColor,
  wrapRef,
  elRef,
  onInput,
  onWidth,
  onMoveBy,
  zoom,
}: {
  item: TextItem;
  defaultColor: string;
  wrapRef: React.RefObject<HTMLDivElement | null>;
  elRef: React.RefObject<HTMLDivElement | null>;
  onInput: () => void;
  onWidth: (w: number) => void;
  onMoveBy: (dx: number, dy: number, start: { x: number; y: number }) => void;
  zoom: () => number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.innerHTML = item.paras.length ? parasToHtml(item.paras) : "<div><br></div>";
    elRef.current = el;
    return () => {
      elRef.current = null;
    };
    // nur beim Öffnen befüllen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={wrapRef} className="absolute top-0 left-0 origin-top-left" style={{ width: item.w, willChange: "transform" }}>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={onInput}
        className="editor-text select-text"
        style={{
          fontSize: item.size,
          color: defaultColor,
          lineHeight: LINE_HEIGHT,
          fontFamily: FONT_STACK,
          minHeight: item.size * LINE_HEIGHT,
          outline: "none",
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          WebkitUserSelect: "text",
          userSelect: "text",
          cursor: "text",
          ["--list-indent" as string]: `${item.size * 1.4}px`,
        }}
      />
      {/* Anfasser zum Verschieben */}
      <div
        className="absolute -top-3 -left-3 flex cursor-move items-center justify-center"
        style={{ touchAction: "none", transform: `translate(-50%, -50%) scale(${1 / zoom()})`, transformOrigin: "center" }}
        aria-label="Text verschieben"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const sx = e.clientX;
          const sy = e.clientY;
          const start = { x: item.x, y: item.y };
          const target = e.currentTarget;
          target.setPointerCapture(e.pointerId);
          const move = (ev: PointerEvent) => onMoveBy((ev.clientX - sx) / zoom(), (ev.clientY - sy) / zoom(), start);
          const up = () => {
            target.removeEventListener("pointermove", move);
            target.removeEventListener("pointerup", up);
            target.removeEventListener("pointercancel", up);
          };
          target.addEventListener("pointermove", move);
          target.addEventListener("pointerup", up);
          target.addEventListener("pointercancel", up);
        }}
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-blue-600 text-white shadow-md">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" />
          </svg>
        </span>
      </div>
      {/* Anfasser zum Ändern der Breite */}
      <div
        className="absolute top-0 -right-3 flex h-full w-6 cursor-ew-resize items-center justify-center"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const startW = item.w;
          const target = e.currentTarget;
          target.setPointerCapture(e.pointerId);
          const move = (ev: PointerEvent) => onWidth(startW + (ev.clientX - startX) / zoom());
          const up = () => {
            target.removeEventListener("pointermove", move);
            target.removeEventListener("pointerup", up);
            target.removeEventListener("pointercancel", up);
          };
          target.addEventListener("pointermove", move);
          target.addEventListener("pointerup", up);
          target.addEventListener("pointercancel", up);
        }}
      >
        <span className="h-10 max-h-full w-1.5 rounded-full bg-blue-600" style={{ transform: `scale(${1 / zoom()})` }} />
      </div>
    </div>
  );
}
