/** Regeln für Ordner- und Dateinamen. */

const INVALID_CHARS = /["*:<>?/\\|#%]/g;

/** Entfernt Zeichen, die in OneDrive nicht erlaubt sind, und doppelte Leerzeichen. */
export function cleanName(s: string): string {
  return s.replace(INVALID_CHARS, "").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");
}

/** Prüft einen neuen Ordnernamen. Gibt eine Fehlermeldung zurück oder null. */
export function validateFolderName(input: string, existing: string[]): string | null {
  const name = cleanName(input);
  if (!name) return "Bitte einen Namen eingeben.";
  if (name.length > 100) return "Der Name ist zu lang (höchstens 100 Zeichen).";
  if (existing.some((e) => e.toLocaleLowerCase("de") === name.toLocaleLowerCase("de")))
    return "Diesen Namen gibt es schon.";
  return null;
}

/** "Musterstraße 5" → "Musterstraße-5" (für Dateinamen). */
export function fileSlug(s: string): string {
  return cleanName(s).replace(/[ ,;]+/g, "-").replace(/-+/g, "-");
}

/** Heutiges Datum als JJJJ-MM-TT (Ortszeit). */
export function datePrefix(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const PHOTO_EXT = ["jpg", "jpeg", "heic", "heif", "png", "webp"];

function extension(name: string): string {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function isPhoto(file: { name: string; type: string }): boolean {
  return file.type.startsWith("image/") || PHOTO_EXT.includes(extension(file.name));
}

export function isImageName(name: string): boolean {
  return PHOTO_EXT.includes(extension(name));
}

/**
 * Baut die Zieldateinamen.
 * Fotos:  2026-12-08_Musterstraße-5_001.jpg (Nummer zählt hoch, passend zu vorhandenen Dateien)
 * Andere: 2026-12-08_Originalname.pdf
 * Doppelte Namen fängt zusätzlich OneDrive ab (es benennt um statt zu überschreiben).
 */
export function buildFileNames(
  files: { name: string; type: string }[],
  jobName: string,
  existingNames: string[],
  date = new Date(),
): string[] {
  const day = datePrefix(date);
  const prefix = `${day}_${fileSlug(jobName)}_`;
  const numberRe = new RegExp(`^${escapeRe(prefix)}(\\d{3,})\\.`, "i");
  let next = 1;
  for (const n of existingNames) {
    const m = numberRe.exec(n);
    if (m) next = Math.max(next, Number(m[1]) + 1);
  }
  return files.map((f) => {
    let name: string;
    if (isPhoto(f)) {
      let ext = extension(f.name) || f.type.split("/")[1] || "jpg";
      if (ext === "jpeg") ext = "jpg";
      name = `${prefix}${String(next++).padStart(3, "0")}.${ext}`;
    } else {
      const original = cleanName(f.name) || "Datei";
      name = original.startsWith(`${day}_`) ? original : `${day}_${original}`;
    }
    return name;
  });
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
