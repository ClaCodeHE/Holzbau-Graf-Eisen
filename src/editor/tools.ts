/** Werkzeuge, Farben und Stiftdicken. Die Auswahl wird im Browser gemerkt. */

export type Tool = "pen" | "marker" | "eraser" | "shape" | "dimension" | "lasso" | "text";
export type ShapeTool = "line" | "arrow" | "rect" | "ellipse" | "triangle";
export type DimUnit = "m" | "cm" | "mm" | "";

export type ToolSettings = {
  pen: { color: string; width: number };
  marker: { color: string; width: number };
  shape: { kind: ShapeTool; color: string; width: number; fill: boolean };
  dimension: { color: string; width: number; unit: DimUnit };
  eraser: { whole: boolean; size: number };
  text: { color: string; size: number };
};

export const PEN_COLORS = [
  { c: "#1c1917", n: "Schwarz" },
  { c: "#2563eb", n: "Blau" },
  { c: "#dc2626", n: "Rot" },
  { c: "#16a34a", n: "Grün" },
  { c: "#ea580c", n: "Orange" },
  { c: "#9333ea", n: "Lila" },
  { c: "#facc15", n: "Gelb" },
  { c: "#ffffff", n: "Weiß" },
];

export const MARKER_COLORS = [
  { c: "#facc15", n: "Gelb" },
  { c: "#4ade80", n: "Grün" },
  { c: "#f472b6", n: "Pink" },
  { c: "#60a5fa", n: "Blau" },
  { c: "#fb923c", n: "Orange" },
];

/** Hintergrundfarben zum Markieren von Text. */
export const HIGHLIGHT_COLORS = [
  { c: "#fef08a", n: "Gelb" },
  { c: "#bbf7d0", n: "Grün" },
  { c: "#fbcfe8", n: "Pink" },
  { c: "#bfdbfe", n: "Blau" },
  { c: "#fed7aa", n: "Orange" },
];

export const PEN_WIDTHS = [1.2, 2.5, 5];
export const MARKER_WIDTHS = [8, 14, 22];
export const SHAPE_WIDTHS = [1.5, 3, 6];
export const ERASER_SIZES = [8, 18, 36]; // Bildschirm-Pixel
export const TEXT_SIZES = [11, 14, 18, 24, 32, 44];
export const MIN_WIDTH = 0.5;
export const MAX_WIDTH = 30;

const DEFAULTS: ToolSettings = {
  pen: { color: "#1c1917", width: 2.5 },
  marker: { color: "#facc15", width: 14 },
  shape: { kind: "rect", color: "#dc2626", width: 3, fill: false },
  dimension: { color: "#dc2626", width: 2, unit: "m" },
  eraser: { whole: false, size: 18 },
  text: { color: "#1c1917", size: 18 },
};

const KEY = "baustelle.editorTools";

export function loadSettings(): ToolSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const s = JSON.parse(raw) as Partial<ToolSettings>;
    return {
      pen: { ...DEFAULTS.pen, ...s.pen },
      marker: { ...DEFAULTS.marker, ...s.marker },
      shape: { ...DEFAULTS.shape, ...s.shape },
      dimension: { ...DEFAULTS.dimension, ...s.dimension },
      eraser: { ...DEFAULTS.eraser, ...s.eraser },
      text: { ...DEFAULTS.text, ...s.text },
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function saveSettings(s: ToolSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* egal */
  }
}
