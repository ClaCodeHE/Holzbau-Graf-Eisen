import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, FileImage, Mail, File, ExternalLink, RefreshCw, X } from "lucide-react";
import { NewVersionDialog } from "./NewVersionDialog";
import type { FileItem } from "../lib/types";
import { formatDate, formatSize } from "../lib/format";

function iconFor(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["pdf", "doc", "docx", "txt", "xls", "xlsx"].includes(ext)) return { Icon: FileText, cls: "bg-red-50 text-red-600" };
  if (["eml", "msg"].includes(ext)) return { Icon: Mail, cls: "bg-violet-50 text-violet-600" };
  if (["jpg", "jpeg", "png", "heic", "heif", "webp"].includes(ext)) return { Icon: FileImage, cls: "bg-sky-50 text-sky-600" };
  return { Icon: File, cls: "bg-stone-100 text-stone-600" };
}

/** Zeigt Bilder als Vorschau-Raster und andere Dateien als Liste. */
export function FileBrowser({ files, onOpenOther }: { files: FileItem[]; onOpenOther: (f: FileItem) => void }) {
  const [viewer, setViewer] = useState<number | null>(null);
  // "Neue Version": erst Datei auswählen, dann fragen, ob ersetzt oder neu gespeichert wird
  const inputRef = useRef<HTMLInputElement>(null);
  const [versionFor, setVersionFor] = useState<FileItem | null>(null);
  const [newFile, setNewFile] = useState<File | null>(null);
  function pickNewVersion(f: FileItem) {
    setVersionFor(f);
    setNewFile(null);
    if (inputRef.current) {
      inputRef.current.accept = f.isImage ? "image/*" : "";
      inputRef.current.click();
    }
  }
  const sorted = [...files].sort((a, b) => b.modified.localeCompare(a.modified) || a.name.localeCompare(b.name, "de"));
  const images = sorted.filter((f) => f.isImage && f.thumbnailUrl);
  const others = sorted.filter((f) => !(f.isImage && f.thumbnailUrl));

  return (
    <div className="flex flex-col gap-6">
      <input
        ref={inputRef}
        type="file"
        hidden
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          if (chosen) setNewFile(chosen);
          e.target.value = "";
        }}
      />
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
            const { Icon, cls } = iconFor(f.name);
            return (
              <li key={f.id} className="flex items-stretch gap-2">
                <button onClick={() => onOpenOther(f)} className="press flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm">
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
                  onClick={() => pickNewVersion(f)}
                  aria-label={`Neue Version von ${f.name}`}
                  title="Neue Version hochladen"
                  className="press grid w-14 shrink-0 place-items-center rounded-2xl bg-white text-brand-700 shadow-sm"
                >
                  <RefreshCw className="size-6" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {viewer !== null && (
        <Lightbox files={images} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} onNewVersion={pickNewVersion} />
      )}
      {versionFor && newFile && (
        <NewVersionDialog
          existing={versionFor}
          file={newFile}
          onClose={() => {
            setVersionFor(null);
            setNewFile(null);
            setViewer(null);
          }}
        />
      )}
    </div>
  );
}

function Lightbox({
  files,
  index,
  onIndex,
  onClose,
  onNewVersion,
}: {
  files: FileItem[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onNewVersion: (f: FileItem) => void;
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
        <button
          onClick={() => onNewVersion(f)}
          className="flex h-12 items-center gap-2 rounded-full bg-white/15 px-4 font-semibold"
          title="Bearbeitetes Bild hochladen"
          aria-label="Neue Version hochladen"
        >
          <RefreshCw className="size-5" /> <span className="hidden min-[400px]:inline">Neue Version</span>
        </button>
        {f.url && (
          <a href={f.url} target="_blank" rel="noreferrer" aria-label="In neuem Tab öffnen" className="grid size-12 place-items-center rounded-full bg-white/10">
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
