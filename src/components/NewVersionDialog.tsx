import { useEffect, useState } from "react";
import { CopyPlus, FileText, Loader2, RefreshCw } from "lucide-react";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { formatSize } from "../lib/format";
import type { FileItem } from "../lib/types";
import { Sheet } from "./ui";

function ext(name: string) {
  const i = name.lastIndexOf(".");
  let e = i > 0 ? name.slice(i + 1).toLowerCase() : "";
  if (e === "jpeg") e = "jpg";
  return e;
}

/**
 * Fragt nach dem Auswählen einer neuen Version: alte Datei ersetzen oder als neue Datei speichern?
 */
export function NewVersionDialog({ existing, file, onClose }: { existing: FileItem; file: File; onClose: () => void }) {
  const { refresh, toast } = useApp();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Ersetzen nur bei gleichem Dateityp, sonst passt der Name nicht mehr zum Inhalt
  const sameType = ext(existing.name) === ext(file.name);

  async function run(mode: "replace" | "copy") {
    setError(null);
    setProgress(0);
    try {
      const saved =
        mode === "replace"
          ? await dataSource.replaceFile(existing, file, setProgress)
          : await dataSource.uploadNextTo(existing, file, existing.name, setProgress);
      refresh();
      toast(mode === "replace" ? `„${saved.name}" ersetzt` : `Als „${saved.name}" gespeichert`);
      onClose();
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const busy = progress !== null;
  return (
    <Sheet title="Neue Version" onClose={busy ? undefined : onClose}>
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
          <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-stone-100 text-stone-500">
            {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <FileText className="size-8" />}
          </div>
          <div className="min-w-0">
            <div className="text-sm text-stone-500">Neue Version für</div>
            <div className="truncate font-bold">{existing.name}</div>
            <div className="truncate text-sm text-stone-500">
              {file.name} · {formatSize(file.size)}
            </div>
          </div>
        </div>

        {busy ? (
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2 font-bold">
              <Loader2 className="size-5 animate-spin" /> Wird hochgeladen … {Math.round((progress ?? 0) * 100)} %
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-stone-100">
              <div className="h-full rounded-full bg-brand-500 transition-[width]" style={{ width: `${(progress ?? 0) * 100}%` }} />
            </div>
          </div>
        ) : (
          <>
            <button
              disabled={!sameType}
              onClick={() => run("replace")}
              className="press flex min-h-20 items-center gap-4 rounded-3xl bg-brand-600 p-4 text-left text-white shadow-lg shadow-brand-600/25 disabled:bg-stone-300 disabled:shadow-none"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/20">
                <RefreshCw className="size-7" />
              </span>
              <span>
                <span className="block text-lg font-extrabold">Alte Datei ersetzen</span>
                <span className="text-sm opacity-85">
                  {sameType ? "Gleicher Name. Die alte Version bleibt im OneDrive-Versionsverlauf." : "Geht nicht: anderer Dateityp als die alte Datei."}
                </span>
              </span>
            </button>
            <button onClick={() => run("copy")} className="press flex min-h-20 items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-sm">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-wood-100 text-wood-700">
                <CopyPlus className="size-7" />
              </span>
              <span>
                <span className="block text-lg font-extrabold">Als neue Datei speichern</span>
                <span className="text-sm text-stone-500">Beide Dateien bleiben im selben Ordner.</span>
              </span>
            </button>
          </>
        )}
        {error && <p className="font-semibold text-red-700">{error}</p>}
      </div>
    </Sheet>
  );
}
