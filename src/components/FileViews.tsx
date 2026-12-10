import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, FileImage, Mail, File, ExternalLink, X, SquarePen, NotebookPen } from "lucide-react";
import { FileActions } from "./FileActions";
import type { FileItem } from "../lib/types";
import { formatDate, formatSize } from "../lib/format";

function iconFor(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["pdf", "doc", "docx", "txt", "xls", "xlsx"].includes(ext)) return { Icon: FileText, cls: "bg-brand-100 text-brand-700" };
  if (["eml", "msg"].includes(ext)) return { Icon: Mail, cls: "bg-wood-100 text-wood-700" };
  if (["jpg", "jpeg", "png", "heic", "heif", "webp"].includes(ext)) return { Icon: FileImage, cls: "bg-wood-100 text-wood-700" };
  return { Icon: File, cls: "bg-stone-100 text-stone-600" };
}

/**
 * Zeigt Bilder als Vorschau-Raster und andere Dateien als Liste.
 * Jede Datei hat einen "Bearbeiten"-Knopf (bearbeiten oder löschen).
 * isNote: Notizen-Ordner – Antippen öffnet die Notiz direkt im Editor.
 */
export function FileBrowser({ files, onOpenOther, isNote }: { files: FileItem[]; onOpenOther: (f: FileItem) => void; isNote?: boolean }) {
  const [viewer, setViewer] = useState<number | null>(null);
  const [actions, setActions] = useState<FileItem | null>(null);
  const sorted = [...files].sort((a, b) => b.modified.localeCompare(a.modified) || a.name.localeCompare(b.name, "de"));
  const images = sorted.filter((f) => f.isImage && f.thumbnailUrl);
  const others = sorted.filter((f) => !(f.isImage && f.thumbnailUrl));

  return (
    <div className="flex flex-col gap-6">
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {images.map((f, i) => (
            <button key={f.id} onClick={() => setViewer(i)} className="press aspect-square overflow-hidden rounded-xl bg-stone-200">
              <img src={f.thumbnailUrl} alt={f.name} loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <ul className="flex flex-col gap-2">
          {others.map((f) => {
            const { Icon, cls } = isNote && /\.pdf$/i.test(f.name) ? { Icon: NotebookPen, cls: "bg-wood-900 text-brand-400" } : iconFor(f.name);
            return (
              <li key={f.id} className="flex items-stretch gap-1 rounded-2xl bg-white shadow-sm">
                <button onClick={() => onOpenOther(f)} className="press flex min-w-0 flex-1 items-center gap-3 p-3 text-left">
                  <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${cls}`}>
                    <Icon className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{f.name}</span>
                    <span className="text-sm text-stone-500">
                      {formatDate(f.modified)} · {formatSize(f.size)}
                    </span>
                  </span>
                </button>
                <button
                  onClick={() => setActions(f)}
                  aria-label={`${f.name} bearbeiten`}
                  title="Bearbeiten"
                  className="press my-2 mr-2 flex w-14 shrink-0 flex-col items-center justify-center rounded-xl text-brand-700 hover:bg-brand-50"
                >
                  <SquarePen className="size-6" />
                  <span className="text-[10px] font-bold">Bearbeiten</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {viewer !== null && images[viewer] && (
        <Lightbox files={images} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} onActions={(f) => setActions(f)} />
      )}
      {actions && <FileActions file={actions} isNote={isNote} onClose={() => setActions(null)} onDone={() => setViewer(null)} />}
    </div>
  );
}

function Lightbox({
  files,
  index,
  onIndex,
  onClose,
  onActions,
}: {
  files: FileItem[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onActions: (f: FileItem) => void;
}) {
  const f = files[index];
  const prev = () => onIndex((index - 1 + files.length) % files.length);
  const next = () => onIndex((index + 1) % files.length);
  const [touchX, setTouchX] = useState<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex flex-col bg-black"
      onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX === null) return;
        const dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
        setTouchX(null);
      }}
    >
      <div className="pt-safe flex items-center gap-2 p-3 text-white">
        <div className="min-w-0 flex-1 pl-2">
          <div className="truncate font-semibold">{f.name}</div>
          <div className="text-sm text-white/60">
            {index + 1} von {files.length} · {formatDate(f.modified)} · {formatSize(f.size)}
          </div>
        </div>
        <button onClick={() => onActions(f)} className="press flex h-12 items-center gap-2 rounded-full bg-brand-600 px-4 font-bold">
          <SquarePen className="size-5" /> Bearbeiten
        </button>
        {f.url && (
          <a href={f.url} target="_blank" rel="noreferrer" aria-label="In neuem Tab öffnen" className="hidden size-12 place-items-center rounded-full bg-white/10 sm:grid">
            <ExternalLink className="size-5" />
          </a>
        )}
        <button onClick={onClose} aria-label="Schließen" className="grid size-12 place-items-center rounded-full bg-white/10">
          <X className="size-6" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <img src={f.url ?? f.thumbnailUrl} alt={f.name} className="max-h-full max-w-full object-contain" />
        {files.length > 1 && (
          <>
            <button onClick={prev} aria-label="Vorheriges Bild" className="absolute left-2 hidden size-12 place-items-center rounded-full bg-white/15 text-white sm:grid">
              <ChevronLeft className="size-7" />
            </button>
            <button onClick={next} aria-label="Nächstes Bild" className="absolute right-2 hidden size-12 place-items-center rounded-full bg-white/15 text-white sm:grid">
              <ChevronRight className="size-7" />
            </button>
          </>
        )}
      </div>
      <div className="pb-safe" />
    </div>
  );
}
