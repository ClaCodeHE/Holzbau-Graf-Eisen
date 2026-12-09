/**
 * "Bearbeiten"-Menü einer Datei: bearbeiten (hineinschreiben/zeichnen),
 * neue Version hochladen oder löschen. Löschen nur nach Rückfrage.
 */
import { useRef, useState } from "react";
import { ChevronRight, Loader2, RefreshCw, SquarePen, Trash2, TriangleAlert } from "lucide-react";
import { NewVersionDialog } from "./NewVersionDialog";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { isEditable } from "../editor/EditorHost";
import type { FileItem } from "../lib/types";
import { formatDate, formatSize } from "../lib/format";
import { SecondaryButton, Sheet } from "./ui";

export function FileActions({ file, isNote, onClose, onDone }: { file: FileItem; isNote?: boolean; onClose: () => void; onDone?: () => void }) {
  const { editFile, refresh, toast } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "Neue Version hochladen": erst Datei wählen, dann fragt der Dialog "ersetzen oder zusätzlich"
  const inputRef = useRef<HTMLInputElement>(null);
  const [newFile, setNewFile] = useState<File | null>(null);
  const editable = isEditable(file);
  const isPdf = /\.pdf$/i.test(file.name);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await dataSource.deleteFile(file);
      refresh();
      toast(`„${file.name}" gelöscht`);
      onClose();
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const preview = (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
      {file.isImage && file.thumbnailUrl ? (
        <img src={file.thumbnailUrl} alt="" className="size-16 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-stone-100 text-xs font-bold text-stone-500 uppercase">
          {file.name.split(".").pop()}
        </span>
      )}
      <div className="min-w-0">
        <div className="truncate font-bold">{file.name}</div>
        <div className="text-sm text-stone-500">
          {formatDate(file.modified)} · {formatSize(file.size)}
        </div>
      </div>
    </div>
  );

  if (newFile) {
    return (
      <NewVersionDialog
        existing={file}
        file={newFile}
        onClose={() => {
          onClose();
          onDone?.();
        }}
      />
    );
  }

  if (confirm) {
    return (
      <Sheet title="Datei löschen?" onClose={busy ? undefined : onClose}>
        <div className="flex flex-col gap-4 pb-2">
          {preview}
          <p className="text-stone-600">
            {dataSource.label === "Testdaten"
              ? "Testdaten: Die Datei verschwindet nur bis zum Neuladen der Seite."
              : "Die Datei wird aus OneDrive gelöscht. Sie liegt danach noch im OneDrive-Papierkorb und kann dort wiederhergestellt werden."}
          </p>
          {error && (
            <div className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 text-red-800">
              <TriangleAlert className="mt-0.5 size-5 shrink-0" />
              <span className="font-medium">{error}</span>
            </div>
          )}
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="press flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-red-600 px-6 text-lg font-bold text-white shadow-lg shadow-red-600/25 disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <Trash2 className="size-5" />} Endgültig löschen
          </button>
          <SecondaryButton onClick={() => (busy ? undefined : setConfirm(false))} disabled={busy}>
            Abbrechen
          </SecondaryButton>
        </div>
      </Sheet>
    );
  }

  const editText = isNote ? "Notiz öffnen und weiterschreiben" : isPdf ? "In die PDF schreiben und zeichnen" : "Ins Bild schreiben, zeichnen, Maße eintragen";

  return (
    <Sheet title="Bearbeiten" onClose={onClose}>
      <div className="flex flex-col gap-3 pb-2">
        {preview}
        <button
          type="button"
          disabled={!editable}
          onClick={() => {
            onClose();
            onDone?.();
            editFile(file);
          }}
          className="press flex min-h-20 items-center gap-4 rounded-3xl bg-brand-600 p-4 text-left text-white shadow-lg shadow-brand-600/30 disabled:bg-stone-200 disabled:text-stone-500 disabled:shadow-none"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20">
            <SquarePen className="size-8" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xl font-extrabold">Bearbeiten</span>
            <span className="opacity-80">{editable ? editText : "Geht nur bei Fotos, PDFs und Notizen"}</span>
          </span>
          {editable && <ChevronRight className="size-6 shrink-0" />}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={file.isImage ? "image/*" : undefined}
          hidden
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            if (chosen) setNewFile(chosen);
            e.target.value = "";
          }}
        />
        {!isNote && (
          <button type="button" onClick={() => inputRef.current?.click()} className="press flex min-h-20 items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-sm">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-sky-100 text-sky-600">
              <RefreshCw className="size-8" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-extrabold">Neue Version hochladen</span>
              <span className="text-stone-500">Geänderte Datei vom Handy oder PC wählen</span>
            </span>
          </button>
        )}
        <button type="button" onClick={() => setConfirm(true)} className="press flex min-h-20 items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-sm">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-red-100 text-red-600">
            <Trash2 className="size-8" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xl font-extrabold text-red-700">Löschen</span>
            <span className="text-stone-500">Datei aus dem Auftrag entfernen</span>
          </span>
        </button>
        {!isNote && <p className="px-1 text-sm text-stone-500">Beim Speichern kannst du wählen: Original ersetzen oder zusätzlich speichern.</p>}
      </div>
    </Sheet>
  );
}
