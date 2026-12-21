/**
 * Briefkasten einsortieren (nur in der App des Chefs):
 * Dateien, die Mitarbeiter gesendet haben, kommen in OneDrive in
 * Kunde → Auftrag → Kategorie. Nichts wird überschrieben (gleicher Name → umbenennen).
 * Danach wird die Datei aus dem Briefkasten gelöscht.
 */
import { team, type InboxItem } from "../data/team";
import { chefSource } from "../data/source";
import { cleanName, datePrefix, isPhoto } from "./naming";
import { getCategory } from "../config";

export const INBOX_EVENT = "bga-inbox-changed";

function ext(name: string) {
  const m = /\.([a-z0-9]{1,8})$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}
function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Name in OneDrive:
 * - Fotos:  "2026-12-21 Max 1.jpg" (Nummer zählt pro Tag und Mitarbeiter hoch)
 * - Andere: "2026-12-21_Aufmaß (Max).pdf"
 */
export function inboxFileName(item: Pick<InboxItem, "fileName" | "contentType" | "createdAt">, first: string, existing: string[]): string {
  const who = cleanName(first) || "Mitarbeiter";
  if (isPhoto({ name: item.fileName, type: item.contentType })) {
    let e = ext(item.fileName) || item.contentType.split("/")[1] || "jpg";
    if (e === "jpeg") e = "jpg";
    const prefix = `${datePrefix(new Date(item.createdAt))} ${who} `;
    const re = new RegExp(`^${escapeRe(prefix)}(\\d+)\\.`, "i");
    let n = 1;
    for (const name of existing) {
      const m = re.exec(name);
      if (m) n = Math.max(n, Number(m[1]) + 1);
    }
    return `${prefix}${n}.${e}`;
  }
  const e = ext(item.fileName);
  const base = cleanName(e ? item.fileName.slice(0, -(e.length + 1)) : item.fileName) || "Datei";
  return `${base} (${who})${e ? `.${e}` : ""}`;
}

export type ImportResult = { done: number; failed: number; skipped: number; lastError: string | null };

let running: Promise<ImportResult> | null = null;

/** Alles Wartende einsortieren. Läuft nie doppelt gleichzeitig. */
export function importInbox(): Promise<ImportResult> {
  if (!running) running = run().finally(() => (running = null));
  return running;
}

async function run(): Promise<ImportResult> {
  const r: ImportResult = { done: 0, failed: 0, skipped: 0, lastError: null };
  const all = await team.pending();
  // Ohne Baustelle (z. B. Freigabe gelöscht) kann nicht automatisch einsortiert werden
  const items = all.filter((i) => i.customer && i.job);
  r.skipped = all.length - items.length;
  if (items.length === 0) return r;
  const firstNames = new Map((await team.staff()).map((s) => [s.email, s.name.split(/\s+/)[0] || s.name]));
  for (const item of items) {
    let claimed = false;
    try {
      claimed = await team.claim(item);
      if (!claimed) continue; // anderes Gerät ist schon dran
      const categoryId = getCategory(item.category) ? item.category : "sonstiges";
      const customer = item.customer!;
      const job = item.job!;
      const blob = await team.download(item);
      const existing = (await chefSource.listCategoryFiles(customer, job, categoryId)).map((f) => f.name);
      const name = inboxFileName(item, firstNames.get(item.userEmail) ?? item.userEmail.split("@")[0], existing);
      const file = new File([blob], name, { type: item.contentType || blob.type });
      const saved = await chefSource.uploadFile({ customer, job, categoryId }, file, name, () => {}, "rename");
      await team.finish(item, saved.name);
      r.done++;
    } catch (e) {
      r.failed++;
      r.lastError = e instanceof Error ? e.message : String(e);
      if (claimed) await team.release(item, r.lastError).catch(() => {});
    }
  }
  if (r.done || r.failed) window.dispatchEvent(new Event(INBOX_EVENT));
  return r;
}