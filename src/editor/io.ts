/**
 * Öffnen und Speichern:
 * - Foto  → bearbeitetes Foto als neues JPG (Original bleibt)
 * - PDF   → PDF mit Beschriftung als neue PDF (Original bleibt, Plan bleibt scharf)
 * - Notiz → PDF, das man am PC normal öffnen kann. Darin steckt zusätzlich eine
 *           kleine Datendatei, damit die App die Notiz später weiterbearbeiten kann.
 * Die PDF-Bausteine werden erst geladen, wenn sie gebraucht werden.
 */
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { canvasToBlob, forgetImage, renderPageCanvas } from "./render";
import { NOTE_ATTACHMENT_NAME, type Doc, type NoteFile, type Page, type Paper } from "./types";

export type Opened = { doc: Doc; release: () => void };

/** Neue, leere Notiz (A4 hoch). */
export function newNoteDoc(paper: Paper = "grid"): Doc {
  return { unit: 1, pages: [{ w: 595, h: 842, paper, items: [] }] };
}

function loadFresh(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Dieses Bildformat kann der Browser nicht öffnen."));
    img.src = url;
  });
}

/* ------------------------------------------------------------------ */
/* Fotos                                                               */
/* ------------------------------------------------------------------ */

/** Größte Kantenlänge beim Bearbeiten (iPhones schaffen größere Zeichenflächen nicht zuverlässig). */
const MAX_PHOTO_EDGE = 4096;

export async function openImage(blob: Blob): Promise<Opened> {
  let url = URL.createObjectURL(blob);
  try {
    const img = await loadFresh(url);
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (Math.max(w, h) > MAX_PHOTO_EDGE) {
      const s = MAX_PHOTO_EDGE / Math.max(w, h);
      w = Math.round(w * s);
      h = Math.round(h * s);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d")!.drawImage(img, 0, 0, w, h);
      const smaller = await canvasToBlob(c, "image/jpeg", 0.92);
      URL.revokeObjectURL(url);
      url = URL.createObjectURL(smaller);
    }
    const bg = url;
    return {
      // Auf Fotos dürfen Striche und Schrift etwas kräftiger sein als auf einer A4-Seite
      doc: { unit: Math.max(w, h) / 500, pages: [{ w, h, paper: "blank", bg, items: [] }] },
      release: () => {
        forgetImage(bg);
        URL.revokeObjectURL(bg);
      },
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

export async function exportImage(doc: Doc): Promise<Blob> {
  const canvas = await renderPageCanvas(doc.pages[0], doc.unit, 1);
  return canvasToBlob(canvas, "image/jpeg", 0.92);
}

/* ------------------------------------------------------------------ */
/* PDF beschriften                                                     */
/* ------------------------------------------------------------------ */

const MAX_PDF_PAGES = 40;

async function pdfjs() {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  return lib;
}

export async function openPdf(bytes: ArrayBuffer, onProgress: (f: number) => void): Promise<Opened> {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: new Uint8Array(bytes.slice(0)) });
  const pdf = await task.promise;
  const urls: string[] = [];
  const release = () => urls.forEach((u) => (forgetImage(u), URL.revokeObjectURL(u)));
  try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new Error(`Diese PDF hat ${pdf.numPages} Seiten. Bearbeiten geht bis ${MAX_PDF_PAGES} Seiten.`);
    const pages: Page[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2.5, 2600 / Math.max(base.width, base.height));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
      const url = URL.createObjectURL(await canvasToBlob(canvas, "image/jpeg", 0.9));
      urls.push(url);
      pages.push({ w: base.width, h: base.height, paper: "blank", bg: url, items: [] });
      canvas.width = canvas.height = 0;
      onProgress(i / pdf.numPages);
    }
    return { doc: { unit: 1, pages }, release };
  } catch (e) {
    release();
    throw e;
  } finally {
    void task.destroy();
  }
}

/** Legt die Beschriftung als durchsichtiges Bild über die Original-Seiten. */
export async function exportAnnotatedPdf(original: ArrayBuffer, doc: Doc): Promise<Blob> {
  const { PDFDocument, degrees } = await import("pdf-lib");
  let pdf;
  try {
    pdf = await PDFDocument.load(original);
  } catch {
    throw new Error("Diese PDF ist geschützt und kann nicht beschriftet gespeichert werden.");
  }
  const pages = pdf.getPages();
  for (let i = 0; i < doc.pages.length && i < pages.length; i++) {
    const p = doc.pages[i];
    if (!p.items.length) continue;
    const scale = Math.min(3, 3000 / Math.max(p.w, p.h));
    const canvas = await renderPageCanvas(p, doc.unit, scale, false);
    const png = await pdf.embedPng(await (await canvasToBlob(canvas, "image/png")).arrayBuffer());
    const page = pages[i];
    const c = page.getCropBox();
    const rot = (((page.getRotation().angle ?? 0) % 360) + 360) % 360;
    if (rot === 90) page.drawImage(png, { x: c.x + c.width, y: c.y, width: c.height, height: c.width, rotate: degrees(90) });
    else if (rot === 180) page.drawImage(png, { x: c.x + c.width, y: c.y + c.height, width: c.width, height: c.height, rotate: degrees(180) });
    else if (rot === 270) page.drawImage(png, { x: c.x, y: c.y + c.height, width: c.height, height: c.width, rotate: degrees(270) });
    else page.drawImage(png, { x: c.x, y: c.y, width: c.width, height: c.height });
  }
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

/* ------------------------------------------------------------------ */
/* Notizen                                                             */
/* ------------------------------------------------------------------ */

export async function exportNotePdf(doc: Doc, title: string): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator("Baustellen-App");
  pdf.setProducer("Baustellen-App");
  for (const p of doc.pages) {
    const canvas = await renderPageCanvas(p, doc.unit, 2.5, true);
    const photo = p.items.some((i) => i.type === "image");
    const blob = await canvasToBlob(canvas, photo ? "image/jpeg" : "image/png", 0.88);
    const bytes = await blob.arrayBuffer();
    const img = photo ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
    pdf.addPage([p.w, p.h]).drawImage(img, { x: 0, y: 0, width: p.w, height: p.h });
    canvas.width = canvas.height = 0;
  }
  const data: NoteFile = {
    app: "baustellen-app",
    type: "notiz",
    version: 1,
    doc: { unit: doc.unit, pages: doc.pages.map(({ bg: _bg, ...p }) => p) },
  };
  await pdf.attach(new TextEncoder().encode(JSON.stringify(data)), NOTE_ATTACHMENT_NAME, {
    mimeType: "application/json",
    description: "Daten der Baustellen-App zum Weiterbearbeiten",
  });
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

/** Liest die Notiz-Daten aus einer PDF. Gibt null zurück, wenn es keine Notiz der App ist. */
export async function readNote(bytes: ArrayBuffer): Promise<Doc | null> {
  const lib = await import("pdf-lib");
  const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, PDFStream, PDFString, PDFHexString, decodePDFRawStream } = lib;
  let pdf;
  try {
    pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch {
    return null;
  }
  const names = pdf.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
  const files = names?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict);
  const list = files?.lookupMaybe(PDFName.of("Names"), PDFArray);
  if (!list) return null;
  for (let i = 0; i + 1 < list.size(); i += 2) {
    const name = list.lookup(i);
    const text = name instanceof PDFString || name instanceof PDFHexString ? name.decodeText() : "";
    if (text !== NOTE_ATTACHMENT_NAME) continue;
    try {
      const spec = list.lookup(i + 1, PDFDict);
      const ef = spec.lookup(PDFName.of("EF"), PDFDict);
      const stream = ef.lookup(PDFName.of("F"));
      const raw = stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream instanceof PDFStream ? stream.getContents() : null;
      if (!raw) continue;
      const data = JSON.parse(new TextDecoder().decode(raw)) as NoteFile;
      if (data?.app === "baustellen-app" && data.type === "notiz" && Array.isArray(data.doc?.pages) && data.doc.pages.length) return data.doc;
    } catch {
      /* beschädigt → wie eine normale PDF behandeln */
    }
  }
  return null;
}

/** "Foto_001.jpg" → "Foto_001_bearbeitet.jpg" */
export function editedName(original: string, ext: string): string {
  const dot = original.lastIndexOf(".");
  let base = dot > 0 ? original.slice(0, dot) : original;
  base = base.replace(/_bearbeitet( \d+)?$/, "");
  return `${base}_bearbeitet.${ext}`;
}
