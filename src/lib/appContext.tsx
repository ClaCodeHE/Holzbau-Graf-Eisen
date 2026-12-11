import { createContext, useContext } from "react";
import type { FileItem, JobRef } from "./types";

export type UploadPreset = Partial<JobRef> & { categoryId?: string; /** schon gewählte Dateien (z. B. Schnell-Foto) */ files?: File[] };

export type AppContextValue = {
  /** Zählt bei jeder Änderung hoch, damit Listen neu laden. */
  version: number;
  refresh: () => void;
  openUpload: (preset?: UploadPreset) => void;
  toast: (message: string) => void;
  /** Datei im Editor öffnen (Foto/PDF beschriften, Notiz weiterschreiben). */
  editFile: (file: FileItem) => void;
  /** Neue Notiz anfangen (Auftrag wird vorgeschlagen, falls bekannt). */
  newNote: (target?: JobRef | null) => void;
  /** Gewählte, noch nicht hochgeladene Datei bearbeiten; das Ergebnis kommt über onResult zurück. */
  editLocal: (file: File, onResult: (file: File) => void) => void;
};

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("AppContext fehlt");
  return ctx;
}
