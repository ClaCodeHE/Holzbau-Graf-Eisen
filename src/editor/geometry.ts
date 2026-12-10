/** Rechenhilfen: Abstände, Treffer, Umrisse, Verschieben und Skalieren. */
import { layoutText, mapRuns } from "./richtext";
import type { Item, ShapeItem, StrokeItem } from "./types";
import { newId } from "./types";

export type Box = { x: number; y: number; w: number; h: number };

export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);

export function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Kürzester Abstand zwischen zwei Strecken. */
export function segSegDist(a: number[], b: number[]): number {
  return Math.min(
    distToSeg(a[0], a[1], b[0], b[1], b[2], b[3]),
    distToSeg(a[2], a[3], b[0], b[1], b[2], b[3]),
    distToSeg(b[0], b[1], a[0], a[1], a[2], a[3]),
    distToSeg(b[2], b[3], a[0], a[1], a[2], a[3]),
  );
}

export function boxOfPts(pts: number[]): Box {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    minX = Math.min(minX, pts[i]);
    maxX = Math.max(maxX, pts[i]);
    minY = Math.min(minY, pts[i + 1]);
    maxY = Math.max(maxY, pts[i + 1]);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function unionBox(boxes: Box[]): Box {
  const pts: number[] = [];
  for (const b of boxes) pts.push(b.x, b.y, b.x + b.w, b.y + b.h);
  return boxOfPts(pts);
}

export function pointInPolygon(x: number, y: number, poly: number[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Punkte gleichmäßig verteilen (für den Teil-Radierer). */
export function resample(pts: number[], spacing: number): number[] {
  if (pts.length <= 2) return pts.slice();
  const out = [pts[0], pts[1]];
  for (let i = 2; i < pts.length; i += 2) {
    const ax = pts[i - 2], ay = pts[i - 1], bx = pts[i], by = pts[i + 1];
    const d = dist(ax, ay, bx, by);
    const n = Math.max(1, Math.ceil(d / spacing));
    for (let k = 1; k <= n; k++) out.push(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
  }
  return out;
}

/** Umriss einer Form als Linienzüge (zum Treffen, Radieren und Auswählen). */
export function shapeOutline(s: ShapeItem): number[][] {
  const p = s.pts;
  switch (s.kind) {
    case "line":
    case "arrow":
    case "dimension":
      return [[p[0], p[1], p[2], p[3]]];
    case "rect": {
      const [x1, y1, x2, y2] = p;
      return [[x1, y1, x2, y1, x2, y2, x1, y2, x1, y1]];
    }
    case "ellipse": {
      const cx = (p[0] + p[2]) / 2, cy = (p[1] + p[3]) / 2;
      const rx = Math.abs(p[2] - p[0]) / 2, ry = Math.abs(p[3] - p[1]) / 2;
      const out: number[] = [];
      for (let k = 0; k <= 64; k++) {
        const a = (k / 64) * Math.PI * 2;
        out.push(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
      }
      return [out];
    }
    case "triangle":
    case "polygon":
      return [[...p, p[0], p[1]]];
  }
}

function isClosed(s: ShapeItem) {
  return s.kind === "rect" || s.kind === "ellipse" || s.kind === "triangle" || s.kind === "polygon";
}

export function itemBox(item: Item): Box {
  switch (item.type) {
    case "stroke": {
      const b = boxOfPts(item.pts);
      const r = item.width / 2;
      return { x: b.x - r, y: b.y - r, w: b.w + 2 * r, h: b.h + 2 * r };
    }
    case "shape": {
      const b = boxOfPts(shapeOutline(item).flat());
      const r = item.kind === "dimension" ? Math.max(item.width * 5, (item.size ?? 14) * 1.6) : item.kind === "arrow" ? item.width * 4 + 10 : item.width / 2;
      return { x: b.x - r, y: b.y - r, w: b.w + 2 * r, h: b.h + 2 * r };
    }
    case "text":
      return { x: item.x, y: item.y, w: item.w, h: layoutText(item).height };
    case "image":
      return { x: item.x, y: item.y, w: item.w, h: item.h };
  }
}

function polyDist(x: number, y: number, pts: number[]): number {
  if (pts.length === 2) return dist(x, y, pts[0], pts[1]);
  let d = Infinity;
  for (let i = 2; i < pts.length; i += 2) d = Math.min(d, distToSeg(x, y, pts[i - 2], pts[i - 1], pts[i], pts[i + 1]));
  return d;
}

/** Wird das Element an dieser Stelle getroffen? tol = Toleranz in Seiten-Einheiten. */
export function hitItem(item: Item, x: number, y: number, tol: number): boolean {
  switch (item.type) {
    case "stroke":
      return polyDist(x, y, item.pts) <= item.width / 2 + tol;
    case "shape": {
      const outline = shapeOutline(item);
      if (outline.some((o) => polyDist(x, y, o) <= item.width / 2 + tol)) return true;
      if (item.fill && isClosed(item)) return pointInPolygon(x, y, outline[0]);
      if (item.kind === "dimension" && item.label) {
        const [x1, y1, x2, y2] = item.pts;
        return dist(x, y, (x1 + x2) / 2, (y1 + y2) / 2) < tol + (item.size ?? 14) * 1.5;
      }
      return false;
    }
    case "text":
    case "image": {
      const b = itemBox(item);
      return x >= b.x - tol && x <= b.x + b.w + tol && y >= b.y - tol && y <= b.y + b.h + tol;
    }
  }
}

/** Liegt das Element (größtenteils) in der Lasso-Fläche? */
export function itemInLasso(item: Item, poly: number[]): boolean {
  let pts: number[];
  if (item.type === "stroke") pts = item.pts;
  else if (item.type === "shape") pts = resample(shapeOutline(item)[0], 8);
  else {
    const b = itemBox(item);
    return pointInPolygon(b.x + b.w / 2, b.y + b.h / 2, poly);
  }
  let inside = 0;
  const n = pts.length / 2;
  for (let i = 0; i < pts.length; i += 2) if (pointInPolygon(pts[i], pts[i + 1], poly)) inside++;
  return inside / n >= 0.5;
}

/** Verschiebt und skaliert ein Element: neuer Punkt = Anker + (alt − Anker) · s + (dx, dy). */
export function transformItem(item: Item, ax: number, ay: number, s: number, dx: number, dy: number): Item {
  const tx = (x: number) => ax + (x - ax) * s + dx;
  const ty = (y: number) => ay + (y - ay) * s + dy;
  const mapPts = (pts: number[]) => pts.map((v, i) => (i % 2 === 0 ? tx(v) : ty(v)));
  switch (item.type) {
    case "stroke":
      return { ...item, pts: mapPts(item.pts), width: item.width * s };
    case "shape":
      return { ...item, pts: mapPts(item.pts), width: item.width * s, ...(item.size ? { size: item.size * s } : {}) };
    case "text":
      return s === 1
        ? { ...item, x: tx(item.x), y: ty(item.y) }
        : { ...item, x: tx(item.x), y: ty(item.y), w: item.w * s, size: item.size * s, paras: mapRuns(item.paras, (r) => ({ ...r, size: Math.round(r.size * s * 10) / 10 })) };
    case "image":
      return { ...item, x: tx(item.x), y: ty(item.y), w: item.w * s, h: item.h * s };
  }
}

/** Form frei (getrennt in x und y) strecken, Strichdicke bleibt. */
export function stretchShape(item: ShapeItem, ax: number, ay: number, sx: number, sy: number): ShapeItem {
  return { ...item, pts: item.pts.map((v, i) => (i % 2 === 0 ? ax + (v - ax) * sx : ay + (v - ay) * sy)) };
}

/** Formen mit zwei Endpunkten: Linie, Pfeil, Maß. */
export function isLinear(item: Item): item is ShapeItem {
  return item.type === "shape" && (item.kind === "line" || item.kind === "arrow" || item.kind === "dimension");
}

export function cloneWithNewId<T extends Item>(item: T): T {
  return { ...item, id: newId() };
}

/* ------------------------------------------------------------------ */
/* Radierer                                                            */
/* ------------------------------------------------------------------ */

function strokeTouches(pts: number[], seg: number[], r: number): boolean {
  if (pts.length === 2) return distToSeg(pts[0], pts[1], seg[0], seg[1], seg[2], seg[3]) <= r;
  for (let i = 2; i < pts.length; i += 2) {
    if (segSegDist([pts[i - 2], pts[i - 1], pts[i], pts[i + 1]], seg) <= r) return true;
  }
  return false;
}

function boxNear(b: Box, seg: number[], r: number) {
  const sb = boxOfPts(seg);
  return b.x - r <= sb.x + sb.w && b.x + b.w + r >= sb.x && b.y - r <= sb.y + sb.h && b.y + b.h + r >= sb.y;
}

/**
 * Wendet den Radierer auf eine Strecke (seg = [x1,y1,x2,y2]) an.
 * whole: ganze Striche/Formen löschen · sonst: nur den berührten Teil.
 * Textfelder und Bilder werden nicht radiert (wie bei GoodNotes: dafür die Auswahl nehmen).
 */
export function erase(items: Item[], seg: number[], r: number, whole: boolean): Item[] | null {
  let changed = false;
  const out: Item[] = [];
  for (const it of items) {
    if (it.type !== "stroke" && it.type !== "shape") {
      out.push(it);
      continue;
    }
    const reach = r + it.width / 2;
    if (!boxNear(itemBox(it), seg, reach)) {
      out.push(it);
      continue;
    }
    const lines = it.type === "stroke" ? [it.pts] : shapeOutline(it);
    const touched = lines.some((l) => strokeTouches(l, seg, reach));
    if (!touched) {
      out.push(it);
      continue;
    }
    changed = true;
    if (whole || (it.type === "shape" && (it.kind === "dimension" || it.kind === "arrow"))) continue;
    // Teilweise radieren: Punkte im Radierer entfernen, Rest in Stücke teilen
    const base: Omit<StrokeItem, "id" | "pts"> = { type: "stroke", color: it.color, width: it.width, ...(it.marker ? { marker: true } : {}) };
    for (const l of lines) {
      const dense = resample(l, Math.max(0.5, r / 3));
      let piece: number[] = [];
      const flush = () => {
        if (piece.length >= 4) out.push({ ...base, id: newId(), pts: piece });
        piece = [];
      };
      for (let i = 0; i < dense.length; i += 2) {
        const x = dense[i], y = dense[i + 1];
        if (distToSeg(x, y, seg[0], seg[1], seg[2], seg[3]) <= reach) flush();
        else piece.push(x, y);
      }
      flush();
    }
  }
  return changed ? out : null;
}
