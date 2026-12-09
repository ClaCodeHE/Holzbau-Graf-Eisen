/**
 * Datenmodell des Zeichen- und Notiz-Editors.
 * Alles wird als "Vektor" gespeichert (Striche, Formen, Textfelder, Bilder),
 * damit man es später verschieben, löschen oder ändern kann.
 * Koordinaten sind Seiten-Einheiten (bei Notizen: PDF-Punkte, A4 = 595 × 842).
 */

export type Paper = "blank" | "lined" | "grid" | "dots";

/** Ein Stück Text mit einheitlicher Formatierung. */
export type Run = {
  t: string;
  size: number;
  color: string;
  b?: boolean; // fett
  i?: boolean; // kursiv
  u?: boolean; // unterstrichen
  s?: boolean; // durchgestrichen
  hl?: string; // Markierung (Hintergrundfarbe)
};

export type Align = "left" | "center" | "right";
export type ListKind = "bullet" | "number";

/** Ein Absatz. */
export type Para = { runs: Run[]; align?: Align; list?: ListKind };

type Base = { id: string };

/** Freihand-Strich. pts = [x1, y1, x2, y2, …] */
export type StrokeItem = Base & { type: "stroke"; pts: number[]; color: string; width: number; marker?: boolean };

export type ShapeKind = "line" | "arrow" | "rect" | "ellipse" | "triangle" | "polygon" | "dimension";

/**
 * Form. pts je nach Art:
 * line/arrow/dimension: Anfang und Ende · rect/ellipse: zwei Ecken · triangle/polygon: alle Eckpunkte
 */
export type ShapeItem = Base & {
  type: "shape";
  kind: ShapeKind;
  pts: number[];
  color: string;
  width: number;
  fill?: boolean;
  marker?: boolean;
  /** Beschriftung beim Maß, z. B. "2,40 m". */
  label?: string;
  /** Schriftgröße der Beschriftung. */
  size?: number;
};

export type TextItem = Base & { type: "text"; x: number; y: number; w: number; size: number; paras: Para[] };

/** Eingefügtes Bild. src ist eine data:-Adresse, damit es mit der Notiz gespeichert wird. */
export type ImageItem = Base & { type: "image"; x: number; y: number; w: number; h: number; src: string };

export type Item = StrokeItem | ShapeItem | TextItem | ImageItem;

export type Page = {
  w: number;
  h: number;
  paper: Paper;
  /** Hintergrundbild (Foto oder PDF-Seite). */
  bg?: string;
  items: Item[];
};

export type Doc = {
  /** Maßstab für Stiftdicken und Schriftgrößen (1 = A4-Seite). */
  unit: number;
  pages: Page[];
};

export type EditorMode = "image" | "pdf" | "note";

/** So steht eine Notiz im PDF (als eingebettete Datei). */
export type NoteFile = { app: "baustellen-app"; type: "notiz"; version: 1; doc: Doc };

export const NOTE_ATTACHMENT_NAME = "baustellen-app-notiz.json";

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}
