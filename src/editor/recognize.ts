/**
 * Formerkennung wie bei GoodNotes: Strich zeichnen und am Ende kurz festhalten.
 * Offener Strich → gerade Linie. Geschlossener Strich → Kreis/Ellipse, Rechteck,
 * Dreieck oder Vieleck.
 */
import { boxOfPts, dist, distToSeg } from "./geometry";
import type { ShapeKind } from "./types";

export type Recognized = { kind: ShapeKind; pts: number[] };

/** Winkel auf 0°, 45°, 90° … einrasten, wenn er nur wenig daneben liegt. */
export function snapAngle(x1: number, y1: number, x2: number, y2: number, tolDeg = 4): [number, number] {
  const len = dist(x1, y1, x2, y2);
  if (len < 1) return [x2, y2];
  const a = Math.atan2(y2 - y1, x2 - x1);
  const step = Math.PI / 4;
  const snapped = Math.round(a / step) * step;
  if (Math.abs(a - snapped) > (tolDeg * Math.PI) / 180) return [x2, y2];
  return [x1 + Math.cos(snapped) * len, y1 + Math.sin(snapped) * len];
}

type P = { x: number; y: number };

function rdp(pts: P[], eps: number): P[] {
  if (pts.length < 3) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  let maxD = 0;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distToSeg(pts[i].x, pts[i].y, a.x, a.y, b.x, b.y);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD <= eps) return [a, b];
  const left = rdp(pts.slice(0, idx + 1), eps);
  const right = rdp(pts.slice(idx), eps);
  return [...left.slice(0, -1), ...right];
}

/** Ecken eines geschlossenen Strichs. */
function corners(pts: P[], eps: number, minEdge: number): P[] {
  // Am weitesten vom Start entfernten Punkt suchen und beide Hälften vereinfachen
  let far = 0;
  let farD = 0;
  pts.forEach((p, i) => {
    const d = dist(p.x, p.y, pts[0].x, pts[0].y);
    if (d > farD) {
      farD = d;
      far = i;
    }
  });
  const a = rdp(pts.slice(0, far + 1), eps);
  const b = rdp([...pts.slice(far), pts[0]], eps);
  let v = [...a.slice(0, -1), ...b.slice(0, -1)];
  // Punkte, die fast auf einer Geraden liegen oder zu nah beieinander, entfernen
  let changed = true;
  while (changed && v.length > 3) {
    changed = false;
    for (let i = 0; i < v.length; i++) {
      const prev = v[(i - 1 + v.length) % v.length];
      const cur = v[i];
      const next = v[(i + 1) % v.length];
      if (distToSeg(cur.x, cur.y, prev.x, prev.y, next.x, next.y) < eps || dist(cur.x, cur.y, next.x, next.y) < minEdge) {
        v = v.filter((_, k) => k !== i);
        changed = true;
        break;
      }
    }
  }
  return v;
}

export function recognize(flat: number[]): Recognized {
  const pts: P[] = [];
  for (let i = 0; i < flat.length; i += 2) pts.push({ x: flat[i], y: flat[i + 1] });
  const first = pts[0];
  const last = pts[pts.length - 1];
  const line: Recognized = { kind: "line", pts: [first.x, first.y, last.x, last.y] };
  if (pts.length < 5) return line;

  const box = boxOfPts(flat);
  const diag = Math.hypot(box.w, box.h);
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  const closed = dist(first.x, first.y, last.x, last.y) < diag * 0.25 && length > diag * 1.8 && Math.min(box.w, box.h) > diag * 0.18;
  if (!closed) return line;

  // Wie gut passt eine Ellipse in den Rahmen?
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  let err = 0;
  for (const p of pts) err += Math.abs(Math.hypot((p.x - cx) / (box.w / 2), (p.y - cy) / (box.h / 2)) - 1);
  err /= pts.length;
  const ellipse: Recognized = { kind: "ellipse", pts: [box.x, box.y, box.x + box.w, box.y + box.h] };
  if (err < 0.09) return ellipse;

  const v = corners(pts, diag * 0.07, diag * 0.12);
  if (v.length === 3) return { kind: "triangle", pts: v.flatMap((p) => [p.x, p.y]) };
  if (v.length === 4) {
    // Fast waagrecht/senkrecht? Dann ein sauberes Rechteck
    const axis = v.every((p, i) => {
      const q = v[(i + 1) % 4];
      const a = Math.abs((Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI) % 90;
      return a < 14 || a > 76;
    });
    if (axis) {
      const b = boxOfPts(v.flatMap((p) => [p.x, p.y]));
      return { kind: "rect", pts: [b.x, b.y, b.x + b.w, b.y + b.h] };
    }
    return { kind: "polygon", pts: v.flatMap((p) => [p.x, p.y]) };
  }
  if (err < 0.16 || v.length > 8 || v.length < 3) return ellipse;
  return { kind: "polygon", pts: v.flatMap((p) => [p.x, p.y]) };
}
