/**
 * Öffnet eine Datei (oder eine neue Notiz) im Editor und speichert das Ergebnis.
 * - Foto/PDF: "Speichern" legt eine Kopie "…_bearbeitet" neben das Original.
 * - Notiz: beim ersten Speichern Titel und Auftrag wählen, danach wird sie aktualisiert.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ChevronRight, HardHat, Loader2, TriangleAlert } from "lucide-react";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { NOTES_CATEGORY_ID } from "../config";
import { cleanName, datePrefix } from "../lib/naming";
import { touchRecentJob } from "../lib/recent";
import type { FileItem, JobRef } from "../lib/types";
import { JobPicker } from "../components/JobPicker";
import { PrimaryButton, SecondaryButton, Sheet } from "../components/ui";
import type { Doc } from "./types";
import type { SaveResult } from "./Editor";
import { editedName, exportAnnotatedPdf, exportImage, exportNotePdf, newNoteDoc, openImage, openPdf, readNote, type Opened } from "./io";

const Editor = lazy(() => import("./Editor").then((m) => ({ default: m.Editor })));

export type EditRequest = { kind: "file"; file: FileItem } | { kind: "newNote"; target: JobRef | null };

type Session =
  | { mode: "image"; file: FileItem; opened: Opened }
  | { mode: "pdf"; file: FileItem; opened: Opened; original: ArrayBuffer }
  | { mode: "note"; file: FileItem | null; doc: Doc; target: JobRef | null; title: string };

export function isEditable(f: FileItem): boolean {
  return f.isImage || /\.pdf$/i.test(f.name);
}

/** "2026-12-09_Aufmaß Terrasse.pdf" → "Aufmaß Terrasse" */
function noteTitle(fileName: string): string {
  return fileName.replace(/\.pdf$/i, "").replace(/^\d{4}-\d{2}-\d{2}_/, "") || "Notiz";
}

export function EditorHost({ request, onDone }: { request: EditRequest; onDone: () => void }) {
  const { refresh, toast } = useApp();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<{ progress?: number } | null>(request.kind === "file" ? {} : null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [ask, setAsk] = useState<{ doc: Doc; resolve: (r: SaveResult) => void } | null>(null);
  const releaseRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (request.kind === "newNote") {
        setSession({ mode: "note", file: null, doc: newNoteDoc(), target: request.target, title: "" });
        return;
      }
      const file = request.file;
      const blob = await dataSource.getFileContent(file);
      if (file.isImage || blob.type.startsWith("image/")) {
        const opened = await openImage(blob);
        if (!alive) return opened.release();
        releaseRef.current = opened.release;
        setSession({ mode: "image", file, opened });
      } else if (/\.pdf$/i.test(file.name) || blob.type === "application/pdf") {
        const bytes = await blob.arrayBuffer();
        const note = await readNote(bytes);
        if (!alive) return;
        if (note) {
          setSession({ mode: "note", file, doc: note, target: null, title: noteTitle(file.name) });
        } else {
          const opened = await openPdf(bytes, (p) => alive && setLoading({ progress: p }));
          if (!alive) return opened.release();
          releaseRef.current = opened.release;
          setSession({ mode: "pdf", file, opened, original: bytes });
        }
      } else {
        throw new Error("Diese Datei kann man nicht bearbeiten. Bearbeiten geht bei Fotos, PDFs und Notizen.");
      }
    })()
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoading(null));
    return () => {
      alive = false;
      releaseRef.current?.();
    };
    // nur einmal beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(work: () => Promise<SaveResult>): Promise<SaveResult> {
    setProgress(0);
    try {
      return await work();
    } catch (e) {
      toast(`Nicht gespeichert: ${e instanceof Error ? e.message : String(e)}`);
      return "cancel";
    } finally {
      setProgress(null);
    }
  }

  async function saveNewNote(doc: Doc, title: string, target: JobRef): Promise<SaveResult> {
    return run(async () => {
      const blob = await exportNotePdf(doc, title);
      const name = `${datePrefix()}_${cleanName(title) || "Notiz"}.pdf`;
      const saved = await dataSource.uploadFile({ ...target, categoryId: NOTES_CATEGORY_ID }, new File([blob], name, { type: "application/pdf" }), name, setProgress);
      touchRecentJob(target);
      setSession({ mode: "note", file: saved, doc, target, title });
      refresh();
      toast(`Notiz gespeichert in „${target.job}"`);
      return "stay";
    });
  }

  async function onSave(doc: Doc): Promise<SaveResult> {
    if (!session) return "cancel";
    switch (session.mode) {
      case "image":
        return run(async () => {
          const blob = await exportImage(doc);
          const saved = await dataSource.uploadNextTo(session.file, blob, editedName(session.file.name, "jpg"), setProgress);
          refresh();
          toast(`Gespeichert als „${saved.name}". Das Original ist unverändert.`);
          return "close";
        });
      case "pdf":
        return run(async () => {
          const blob = await exportAnnotatedPdf(session.original, doc);
          const saved = await dataSource.uploadNextTo(session.file, blob, editedName(session.file.name, "pdf"), setProgress);
          refresh();
          toast(`Gespeichert als „${saved.name}". Das Original ist unverändert.`);
          return "close";
        });
      case "note":
        if (session.file) {
          const file = session.file;
          return run(async () => {
            const blob = await exportNotePdf(doc, session.title);
            const saved = await dataSource.replaceFile(file, blob, setProgress);
            setSession({ ...session, file: saved, doc });
            refresh();
            toast("Notiz gespeichert");
            return "stay";
          });
        }
        // Neue Notiz: erst Titel und Auftrag abfragen
        return new Promise<SaveResult>((resolve) => setAsk({ doc, resolve }));
    }
  }

  if (error) {
    return (
      <Sheet title="Öffnen nicht möglich" onClose={onDone}>
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 text-red-800">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
          <PrimaryButton onClick={onDone}>OK</PrimaryButton>
        </div>
      </Sheet>
    );
  }

  const busyOverlay = (text: string, value?: number) => (
    <div className="fixed inset-0 z-50 grid place-items-center bg-wood-900/50 p-6">
      <div className="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl">
        <Loader2 className="mx-auto size-10 animate-spin text-brand-600" />
        <div className="mt-3 text-lg font-bold">{text}</div>
        {value !== undefined && (
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-brand-500 transition-[width]" style={{ width: `${Math.round(value * 100)}%` }} />
          </div>
        )}
      </div>
    </div>
  );

  if (loading || !session) return busyOverlay("Wird geöffnet …", loading?.progress);

  const doc = session.mode === "note" ? session.doc : session.opened.doc;
  const title = session.mode === "note" ? session.title || "Neue Notiz" : session.file.name;
  const subtitle =
    session.mode === "note"
      ? session.target
        ? `Notiz · ${session.target.job}`
        : session.file
          ? "Notiz"
          : "Neue Notiz – Auftrag beim Speichern wählen"
      : "Speichern legt eine Kopie an, das Original bleibt";

  return (
    <>
      <Suspense fallback={busyOverlay("Wird geöffnet …")}>
        <Editor
          key={session.mode === "note" ? "note" : session.file.id}
          mode={session.mode}
          title={title}
          subtitle={subtitle}
          initial={doc}
          onSave={onSave}
          onClose={onDone}
        />
      </Suspense>
      {ask && session.mode === "note" && (
        <NoteSaveDialog
          initialTarget={session.target}
          onCancel={() => {
            ask.resolve("cancel");
            setAsk(null);
          }}
          onSave={async (title, target) => {
            const { doc: d, resolve } = ask;
            setAsk(null);
            resolve(await saveNewNote(d, title, target));
          }}
        />
      )}
      {progress !== null && busyOverlay("Wird gespeichert …", progress)}
    </>
  );
}

/** Beim ersten Speichern einer Notiz: Titel und Auftrag. */
function NoteSaveDialog({ initialTarget, onCancel, onSave }: { initialTarget: JobRef | null; onCancel: () => void; onSave: (title: string, target: JobRef) => void }) {
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState<JobRef | null>(initialTarget);
  const [picking, setPicking] = useState(false);
  const name = `${datePrefix()}_${cleanName(title) || "Notiz"}.pdf`;
  return (
    <Sheet title="Notiz speichern" onClose={onCancel}>
      <form
        className="flex flex-col gap-4 pt-1 pb-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (target) onSave(title.trim() || "Notiz", target);
        }}
      >
        <label className="flex flex-col gap-2">
          <span className="font-bold">Titel</span>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="z. B. Aufmaß Terrasse"
            className="h-14 rounded-2xl bg-white px-5 text-lg shadow-sm ring-1 ring-stone-200 outline-none focus:ring-2 focus:ring-brand-500"
          />
        </label>
        <div>
          <span className="mb-2 block font-bold">Auftrag</span>
          <button type="button" onClick={() => setPicking(true)} className="press flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm">
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${target ? "bg-brand-100 text-brand-700" : "bg-stone-100 text-stone-400"}`}>
              <HardHat className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              {target ? (
                <>
                  <span className="block truncate font-bold">{target.job}</span>
                  <span className="block truncate text-sm text-stone-500">{target.customer}</span>
                </>
              ) : (
                <span className="font-bold text-brand-700">Auftrag wählen</span>
              )}
            </span>
            <ChevronRight className="size-5 text-brand-700" />
          </button>
        </div>
        <p className="px-1 text-sm text-stone-500">
          Wird gespeichert als <span className="font-mono text-stone-700">{name}</span> im Ordner „Notizen". Am PC öffnet sie sich als normale PDF.
        </p>
        <PrimaryButton type="submit" disabled={!target}>
          {target ? "Speichern" : "Erst Auftrag wählen"}
        </PrimaryButton>
        <SecondaryButton type="button" onClick={onCancel}>
          Zurück zur Notiz
        </SecondaryButton>
      </form>
      {picking && (
        <JobPicker
          current={target}
          onClose={() => setPicking(false)}
          onPick={(r) => {
            setTarget(r);
            setPicking(false);
          }}
        />
      )}
    </Sheet>
  );
}
