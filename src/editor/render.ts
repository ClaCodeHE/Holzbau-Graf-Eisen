/** Zeichnet Seiten und Elemente auf eine Zeichenfläche (Bildschirm und Export). */
import { drawText, FONT_STACK } from "./richtext";
import type { Item, Page, Paper, ShapeItem, StrokeItem } from "./types";

/* ------------------------------------------------------------------ */
/* Bilder laden (Hintergründe, eingefügte Bilder)                      */
/* ------------------------------------------------------------------ */

const images = new Map<string, HTMLImageElement>();
const waiting = new Map<string, Set<() => void>>();

/** Gibt das Bild zurück, wenn es geladen ist, sonst null (und ruft onLoad später auf). */
export function getImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    images.set(src, img);
    const el = img;
    el.onload = el.onerror = () => {
      waiting.get(src)?.forEach((f) => f());
      waiting.delete(src);
    };
    el.src = src;
  }
  if (img.complete && img.naturalWidth > 0) return img;
  if (onLoad && !(img.complete && img.naturalWidth === 0)) {
    if (!waiting.has(src)) waiting.set(src, new Set());
    waiting.get(src)!.add(onLoad);
  }
  return null;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const ready = getImage(src);
    if (ready) return resolve(ready);
    const img = images.get(src)!;
    if (img.complete && img.naturalWidth === 0) return reject(new Error("Bild konnte nicht geladen werden."));
    getImage(src, () => (img.naturalWidth > 0 ? resolve(img) : reject(new Error("Bild konnte nicht geladen werden."))));
  });
}

export function forgetImage(src: string) {
  images.delete(src);
}

/* ------------------------------------------------------------------ */
/* Papier                                                              */
/* ------------------------------------------------------------------ */

export function drawPaper(ctx: CanvasRenderingContext2D, page: Page, unit: number, onImage?: () => void) {
  if (page.bg) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, page.w, page.h);
    const img = getImage(page.bg, onImage);
    if (img) ctx.drawImage(img, 0, 0, page.w, page.h);
    return;
  }
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, page.w, page.h);
  drawPattern(ctx, page.paper, page.w, page.h, unit);
}

export function drawPattern(ctx: CanvasRenderingContext2D, paper: Paper, w: number, h: number, unit: number) {
  ctx.save();
  if (paper === "lined") {
    ctx.strokeStyle = "#c7d6ea";
    ctx.lineWidth = 0.7 * unit;
    const step = 26 * unit;
    ctx.beginPath();
    for (let y = 70 * unit; y < h - 20 * unit; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "#f2b8b8";
    ctx.beginPath();
    ctx.moveTo(56 * unit, 0);
    ctx.lineTo(56 * unit, h);
    ctx.stroke();
  } else if (paper === "grid") {
    ctx.strokeStyle = "#dbe4ee";
    ctx.lineWidth = 0.6 * unit;
    const step = 14.17 * unit; // 5 mm Kästchen
    ctx.beginPath();
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  } else if (paper === "dots") {
    ctx.fillStyle = "#b4bec9";
    const step = 18 * unit;
    const r = 1 * unit;
    for (let y = step; y < h; y += step) {
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Elemente                                                            */
/* ------------------------------------------------------------------ */

export const MARKER_ALPHA = 0.42;

function smoothPath(ctx: CanvasRenderingContext2D, pts: number[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 4) {
    ctx.lineTo(pts[2], pts[3]);
    return;
  }
  for (let i = 2; i < pts.length - 2; i += 2) {
    const mx = (pts[i] + pts[i + 2]) / 2;
    const my = (pts[i + 1] + pts[i + 3]) / 2;
    ctx.quadraticCurveTo(pts[i], pts[i + 1], mx, my);
  }
  ctx.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
}

function inkStyle(ctx: CanvasRenderingContext2D, color: string, width: number, marker?: boolean) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (marker) {
    ctx.globalAlpha = MARKER_ALPHA;
    ctx.globalCompositeOperation = "multiply";
  }
}

export function drawStroke(ctx: CanvasRenderingContext2D, s: Pick<StrokeItem, "pts" | "color" | "width" | "marker">) {
  if (s.pts.length < 2) return;
  ctx.save();
  inkStyle(ctx, s.color, s.width, s.marker);
  if (s.pts.length === 2) {
    ctx.beginPath();
    ctx.arc(s.pts[0], s.pts[1], s.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    smoothPath(ctx, s.pts);
    ctx.stroke();
  }
  ctx.restore();
}

function arrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number) {
  const spread = 0.42;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle - spread), y - size * Math.sin(angle - spread));
  ctx.lineTo(x - size * Math.cos(angle + spread), y - size * Math.sin(angle + spread));
  ctx.closePath();
  ctx.fill();
}

/** Größe der Beschriftung beim Maß (falls nicht gespeichert). */
export function dimensionFont(width: number): number {
  return Math.max(12, width * 5 + 8);
}

export function drawShape(ctx: CanvasRenderingContext2D, s: Pick<ShapeItem, "kind" | "pts" | "color" | "width" | "fill" | "marker" | "label" | "size">) {
  const p = s.pts;
  ctx.save();
  inkStyle(ctx, s.color, s.width, s.marker);
  const fillShape = () => {
    if (!s.fill) return;
    ctx.save();
    ctx.globalAlpha = s.marker ? MARKER_ALPHA : 0.22;
    ctx.fill();
    ctx.restore();
  };
  switch (s.kind) {
    case "line":
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(p[2], p[3]);
      ctx.stroke();
      break;
    case "arrow": {
      const a = Math.atan2(p[3] - p[1], p[2] - p[0]);
      const head = Math.max(s.width * 4, 10);
      const len = Math.hypot(p[2] - p[0], p[3] - p[1]);
      const short = Math.min(len, head * 0.7);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(p[2] - Math.cos(a) * short, p[3] - Math.sin(a) * short);
      ctx.stroke();
      arrowHead(ctx, p[2], p[3], a, head);
      break;
    }
    case "rect":
      ctx.beginPath();
      ctx.rect(Math.min(p[0], p[2]), Math.min(p[1], p[3]), Math.abs(p[2] - p[0]), Math.abs(p[3] - p[1]));
      fillShape();
      ctx.stroke();
      break;
    case "ellipse":
      ctx.beginPath();
      ctx.ellipse((p[0] + p[2]) / 2, (p[1] + p[3]) / 2, Math.abs(p[2] - p[0]) / 2, Math.abs(p[3] - p[1]) / 2, 0, 0, Math.PI * 2);
      fillShape();
      ctx.stroke();
      break;
    case "triangle":
    case "polygon":
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.closePath();
      fillShape();
      ctx.stroke();
      break;
    case "dimension":
      drawDimension(ctx, s);
      break;
  }
  ctx.restore();
}

/** Maßlinie: Linie mit Pfeilen und Begrenzungsstrichen, Beschriftung in der Mitte. */
function drawDimension(ctx: CanvasRenderingContext2D, s: Pick<ShapeItem, "pts" | "color" | "width" | "label" | "size">) {
  const [x1, y1, x2, y2] = s.pts;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const head = Math.min(Math.max(s.width * 3.5, 8), len / 3);
  const tick = Math.max(s.width * 5, 10);
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  ctx.lineCap = "butt";
  // Begrenzungsstriche
  ctx.beginPath();
  for (const [x, y] of [[x1, y1], [x2, y2]]) {
    ctx.moveTo(x + (nx * tick) / 2, y + (ny * tick) / 2);
    ctx.lineTo(x - (nx * tick) / 2, y - (ny * tick) / 2);
  }
  ctx.stroke();
  // Linie (etwas kürzer, damit die Pfeilspitzen sauber sind)
  ctx.beginPath();
  ctx.moveTo(x1 + Math.cos(a) * head * 0.7, y1 + Math.sin(a) * head * 0.7);
  ctx.lineTo(x2 - Math.cos(a) * head * 0.7, y2 - Math.sin(a) * head * 0.7);
  ctx.stroke();
  arrowHead(ctx, x2, y2, a, head);
  arrowHead(ctx, x1, y1, a + Math.PI, head);

  if (s.label) {
    const size = s.size ?? dimensionFont(s.width);
    ctx.font = `700 ${size}px ${FONT_STACK}`;
    const tw = ctx.measureText(s.label).width;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    // Schrift nie auf dem Kopf
    let ta = a;
    if (ta > Math.PI / 2) ta -= Math.PI;
    if (ta < -Math.PI / 2) ta += Math.PI;
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(ta);
    const gap = s.width / 2 + size * 0.25;
    const padX = size * 0.35;
    const h = size * 1.25;
    ctx.globalAlpha = 0.88;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, -tw / 2 - padX, -gap - h, tw + padX * 2, h, size * 0.3);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = s.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s.label, 0, -gap - h / 2 + size * 0.04);
    ctx.restore();
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawItem(ctx: CanvasRenderingContext2D, item: Item, onImage?: () => void) {
  switch (item.type) {
    case "stroke":
      return drawStroke(ctx, item);
    case "shape":
      return drawShape(ctx, item);
    case "text":
      return drawText(ctx, item);
    case "image": {
      const img = getImage(item.src, onImage);
      if (img) ctx.drawImage(img, item.x, item.y, item.w, item.h);
      else {
        ctx.fillStyle = "#e7e5e4";
        ctx.fillRect(item.x, item.y, item.w, item.h);
      }
    }
  }
}

/** Zeichnet eine Seite im eigenen Koordinatensystem (0,0 = links oben). */
export function drawPage(
  ctx: CanvasRenderingContext2D,
  page: Page,
  unit: number,
  opts: { background?: boolean; skip?: Set<string>; items?: Item[]; onImage?: () => void } = {},
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, page.w, page.h);
  ctx.clip();
  if (opts.background !== false) drawPaper(ctx, page, unit, opts.onImage);
  for (const it of opts.items ?? page.items) {
    if (opts.skip?.has(it.id)) continue;
    drawItem(ctx, it, opts.onImage);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

/** Wartet, bis alle Bilder einer Seite geladen sind. */
export async function preloadPage(page: Page) {
  const srcs = [page.bg, ...page.items.map((i) => (i.type === "image" ? i.src : undefined))].filter(Boolean) as string[];
  await Promise.all(srcs.map((s) => loadImage(s).catch(() => null)));
}

/** Zeichnet eine Seite in eine neue Zeichenfläche. scale = Pixel pro Seiten-Einheit. */
export async function renderPageCanvas(page: Page, unit: number, scale: number, background = true): Promise<HTMLCanvasElement> {
  await preloadPage(page);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(page.w * scale));
  canvas.height = Math.max(1, Math.round(page.h * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  drawPage(ctx, page, unit, { background });
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Bild konnte nicht erzeugt werden (zu groß?)."))), type, quality),
  );
}
