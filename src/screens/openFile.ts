import type { FileItem } from "../lib/types";

export function openFile(f: FileItem, toast: (m: string) => void) {
  if (f.url) window.open(f.url, "_blank", "noopener");
  else toast("Das ist nur eine Testdatei ohne Inhalt. Ab Schritt 2 öffnet sich hier die echte Datei.");
}
