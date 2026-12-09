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

export const CATEGORIES: Category[] = [
  { id: "bilder", label: "Bilder", folder: "Bilder", icon: Camera, tile: "bg-sky-100", iconColor: "text-sky-600" },
  { id: "notizen", label: "Notizen", folder: "Notizen", icon: NotebookPen, tile: "bg-lime-100", iconColor: "text-lime-700" },
  { id: "emails", label: "E-Mails", folder: "E-Mails", icon: Mail, tile: "bg-violet-100", iconColor: "text-violet-600" },
  { id: "rechnungen", label: "Rechnungen", folder: "Rechnungen", icon: Receipt, tile: "bg-emerald-100", iconColor: "text-emerald-600" },
  { id: "angebote", label: "Angebote", folder: "Angebote", icon: FileSignature, tile: "bg-amber-100", iconColor: "text-amber-600" },
  { id: "plaene", label: "Pläne", folder: "Pläne", icon: DraftingCompass, tile: "bg-rose-100", iconColor: "text-rose-600" },
  { id: "sonstiges", label: "Sonstiges", folder: "Sonstiges", icon: Folder, tile: "bg-stone-200", iconColor: "text-stone-600" },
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

/** Datenquelle aus der .env-Datei (Schritt 1: immer Testdaten). */
export const DATA_SOURCE = (import.meta.env.VITE_DATA_SOURCE as string | undefined) ?? "test";
