/**
 * ZENTRALE EINSTELLUNGEN
 * Hier kannst du die Kategorien ändern, ohne den Rest des Codes anzufassen.
 *
 * - id:     interner Name (nicht ändern, wenn schon Dateien hochgeladen wurden)
 * - label:  Anzeige in der App
 * - folder: genauer Ordnername in OneDrive
 * - icon:   Symbol aus https://lucide.dev/icons
 * - tile / iconColor: Farben der Kachel (Tailwind-Klassen)
 */
import { Camera, Mail, Receipt, FileSignature, DraftingCompass, Folder, NotebookPen, type LucideIcon } from "lucide-react";

export type Category = {
  id: string;
  label: string;
  folder: string;
  icon: LucideIcon;
  tile: string;
  iconColor: string;
};

// Einheitlicher, ruhiger Look: weiße Kachel, oranges Symbol auf Holzton
const TILE = "bg-white ring-1 ring-wood-200 shadow-sm";
const ICON = "text-brand-600";

export const CATEGORIES: Category[] = [
  { id: "bilder", label: "Bilder", folder: "Bilder", icon: Camera, tile: TILE, iconColor: ICON },
  { id: "notizen", label: "Notizen", folder: "Notizen", icon: NotebookPen, tile: TILE, iconColor: ICON },
  { id: "emails", label: "E-Mails", folder: "E-Mails", icon: Mail, tile: TILE, iconColor: ICON },
  { id: "rechnungen", label: "Rechnungen", folder: "Rechnungen", icon: Receipt, tile: TILE, iconColor: ICON },
  { id: "angebote", label: "Angebote", folder: "Angebote", icon: FileSignature, tile: TILE, iconColor: ICON },
  { id: "plaene", label: "Pläne", folder: "Pläne", icon: DraftingCompass, tile: TILE, iconColor: ICON },
  { id: "sonstiges", label: "Sonstiges", folder: "Sonstiges", icon: Folder, tile: TILE, iconColor: ICON },
];

/** Kategorie, die beim Hochladen von Fotos automatisch vorgeschlagen wird. */
export const PHOTO_CATEGORY_ID = "bilder";

/** Kategorie, in der Notizen gespeichert werden (als PDF, das die App wieder öffnen kann). */
export const NOTES_CATEGORY_ID = "notizen";

/** Interne ID für Dateien, die direkt im Kunden- oder Auftragsordner liegen. */
export const UNCATEGORIZED_ID = "ohne";
export const UNCATEGORIZED_LABEL = "Ohne Kategorie";

/** Wie viele "zuletzt benutzte" Aufträge auf der Startseite stehen. */
export const RECENT_JOBS_SHOWN = 4;

export function getCategory(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

/** Wann diese Version gebaut wurde, z. B. "12.12.2026, 18:05". */
export const BUILD_TIME = new Date(__BUILD_TIME__).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

/** Datenquelle aus der .env-Datei (Schritt 1: immer Testdaten). */
export const DATA_SOURCE = ((import.meta.env.VITE_DATA_SOURCE as string | undefined) ?? "test").trim().toLowerCase().replace(/^["']|["']$/g, "");
