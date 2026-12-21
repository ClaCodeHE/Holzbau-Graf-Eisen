import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, Camera, Pencil, Check, CheckCircle2, ChevronRight, FileUp, FolderOpen, HardHat, Images, Loader2, Plus, RotateCcw, X, FileText, NotebookPen,
} from "lucide-react";
import { CATEGORIES, PHOTO_CATEGORY_ID, getCategory } from "../config";
import { dataSource, type ConflictMode } from "../data/source";
import { useApp, type UploadPreset } from "../lib/appContext";
import { buildFileNames, isPhoto } from "../lib/naming";
import { setLastUpload } from "../lib/recent";
import { navigate } from "../lib/router";
import { formatSize, plural } from "../lib/format";
import type { JobRef } from "../lib/types";
import { JobPicker } from "./JobPicker";
import { PrimaryButton, SecondaryButton, Sheet } from "./ui";
import { FilePick } from "./FilePick";
import { isEditableLocal } from "../editor/EditorHost";

type Picked = { id: string; file: File; preview?: string };
type Status = { state: "waiting" | "uploading" | "done" | "error"; progress: number; savedName?: string; error?: string; queued?: boolean };
type Phase = "target" | "choose" | "review" | "uploading" | "done";

let pickId = 0;

export function UploadFlow({ preset, onClose }: { preset?: UploadPreset; onClose: () => void }) {
  const { refresh, newNote, editLocal } = useApp();
  // Ohne vorgewählten Auftrag kommt immer zuerst die Auswahl von Kunde und Auftrag
  const presetJob = preset?.customer && preset.job ? { customer: preset.customer, job: preset.job } : null;
  const presetFiles = preset?.files ?? [];
  const [items, setItems] = useState<Picked[]>([]);
  const [phase, setPhase] = useState<Phase>(presetJob ? (presetFiles.length ? "review" : "choose") : "target");
  const [target, setTarget] = useState<JobRef | null>(presetJob);
  const [categoryId, setCategoryId] = useState<string | null>(
    preset?.categoryId ?? (presetFiles.length && presetFiles.every(isPhoto) ? PHOTO_CATEGORY_ID : null),
  );
  const [userChoseCategory, setUserChoseCategory] = useState(!!preset?.categoryId);
  const [picking, setPicking] = useState(false);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [existingNames, setExistingNames] = useState<string[]>([]);
  // Dateien, deren Name im Zielordner schon existiert: Nutzer wird gefragt
  const [conflicts, setConflicts] = useState<string[] | null>(null);
  const [conflictMode, setConflictMode] = useState<ConflictMode>("rename");


  // Vorschaubilder wieder freigeben, wenn das Fenster geschlossen wird
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => itemsRef.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview)), []);

  // Schon gewählte Dateien (Schnell-Foto) übernehmen; Vorschau erst hier erzeugen
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || presetFiles.length === 0) return;
    seeded.current = true;
    setItems(presetFiles.map((file) => ({ id: `p${++pickId}`, file, preview: isPhoto(file) ? URL.createObjectURL(file) : undefined })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Während des Hochladens warnen, falls die Seite geschlossen wird
  useEffect(() => {
    if (phase !== "uploading") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  // Vorhandene Dateinamen im Zielordner laden (für die laufende Nummer)
  useEffect(() => {
    if (!target || !categoryId) return setExistingNames([]);
    let alive = true;
    dataSource.listCategoryFiles(target.customer, target.job, categoryId).then(
      (files) => alive && setExistingNames(files.map((f) => f.name)),
      () => alive && setExistingNames([]),
    );
    return () => {
      alive = false;
    };
  }, [target, categoryId]);

  function addFiles(list: File[]) {
    if (list.length === 0) return;
    const added: Picked[] = list.map((file) => ({
      id: `p${++pickId}`,
      file,
      preview: isPhoto(file) ? URL.createObjectURL(file) : undefined,
    }));
    const all = [...items, ...added];
    setItems(all);
    if (!userChoseCategory) setCategoryId(all.every((i) => isPhoto(i.file)) ? PHOTO_CATEGORY_ID : null);
    setPhase("review");
  }

  /** Gewählte Datei vor dem Hochladen bearbeiten; das Ergebnis ersetzt sie in der Liste. */
  function editItem(id: string) {
    const it = items.find((i) => i.id === id);
    if (!it) return;
    editLocal(it.file, (edited) => {
      setItems((list) =>
        list.map((i) => {
          if (i.id !== id) return i;
          if (i.preview) URL.revokeObjectURL(i.preview);
          return { ...i, file: edited, preview: isPhoto(edited) ? URL.createObjectURL(edited) : undefined };
        }),
      );
    });
  }

  function removeItem(id: string) {
    const it = items.find((i) => i.id === id);
    if (it?.preview) URL.revokeObjectURL(it.preview);
    const rest = items.filter((i) => i.id !== id);
    setItems(rest);
    if (rest.length === 0) setPhase("choose");
  }

  const plannedNames = useMemo(
    () => (target ? buildFileNames(items.map((i) => i.file), target.job, existingNames) : []),
    [items, target, existingNames],
  );

  async function upload(onlyFailed = false, decided?: ConflictMode) {
    if (!target || !categoryId) return;
    setConflicts(null);
    setPhase("uploading");
    // Frisch nachsehen, welche Namen es im Ordner schon gibt
    let existing = existingNames;
    try {
      existing = (await dataSource.listCategoryFiles(target.customer, target.job, categoryId)).map((f) => f.name);
    } catch {
      /* dann mit bekannter Liste weiter; OneDrive benennt notfalls selbst um */
    }
    const todo = onlyFailed ? items.filter((i) => status[i.id]?.state === "error") : items;
    const names = buildFileNames(todo.map((i) => i.file), target.job, existing);
    // Gibt es gleichnamige Dateien schon? Dann erst fragen: ersetzen oder neue Datei?
    const lower = new Set(existing.map((n) => n.toLowerCase()));
    const clashes = names.filter((n) => lower.has(n.toLowerCase()));
    const mode = decided ?? (onlyFailed ? conflictMode : undefined);
    if (clashes.length > 0 && !mode) {
      setConflicts(clashes);
      setPhase("review");
      return;
    }
    if (mode) setConflictMode(mode);
    setStatus((s) => {
      const next = { ...s };
      for (const i of todo) next[i.id] = { state: "waiting", progress: 0 };
      return next;
    });

    let failures = 0;
    // Nacheinander hochladen: das ist im Mobilfunknetz zuverlässiger
    for (let n = 0; n < todo.length; n++) {
      const it = todo[n];
      const set = (st: Status) => setStatus((s) => ({ ...s, [it.id]: st }));
      set({ state: "uploading", progress: 0 });
      try {
        const saved = await dataSource.uploadFile(
          { ...target, categoryId },
          it.file,
          names[n],
          (p) => set({ state: "uploading", progress: p }),
          mode ?? "rename",
        );
        set({ state: "done", progress: 1, savedName: saved.name, queued: saved.queued });
      } catch (e) {
        failures++;
        set({ state: "error", progress: 0, error: e instanceof Error ? e.message : String(e) });
      }
    }
    setLastUpload({ ...target, categoryId });
    refresh();
    if (failures === 0) setPhase("done");
  }

  function startOver() {
    items.forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
    setItems([]);
    setStatus({});
    setPhase("choose");
  }

  const statuses = items.map((i) => status[i.id]);
  const doneCount = statuses.filter((s) => s?.state === "done").length;
  const failedCount = statuses.filter((s) => s?.state === "error").length;
  const queuedCount = statuses.filter((s) => s?.queued).length;
  const running = phase === "uploading" && statuses.some((s) => s?.state === "waiting" || s?.state === "uploading");
  const overall = items.length ? statuses.reduce((sum, s) => sum + (s?.progress ?? 0), 0) / items.length : 0;
  const allPhotos = items.length > 0 && items.every((i) => isPhoto(i.file));
  const noun = allPhotos ? ["Foto", "Fotos"] : ["Datei", "Dateien"];
  const cat = categoryId ? getCategory(categoryId) : undefined;


  // ---------- 1. Kunde und Auftrag wählen ----------
  if (phase === "target") {
    return (
      <JobPicker
        title="Für welchen Auftrag?"
        current={target}
        initialCustomer={preset?.customer}
        onClose={onClose}
        onPick={(r) => {
          setTarget(r);
          setPhase(items.length ? "review" : "choose");
        }}
      />
    );
  }

  // ---------- 2. Quelle wählen ----------
  if (phase === "choose") {
    const sources = [
      { label: "Foto machen", sub: "Kamera öffnen", icon: Camera, accept: "image/*", capture: "environment" as const, multiple: false, cls: "bg-brand-600 text-white shadow-lg shadow-brand-600/30", iconCls: "bg-white/20" },
      { label: "Aus der Galerie", sub: "Mehrere Fotos auf einmal", icon: Images, accept: "image/*", capture: undefined, multiple: true, cls: "bg-white", iconCls: "bg-wood-100 text-wood-700" },
      { label: "Datei wählen", sub: "PDF, E-Mail, Dokument …", icon: FileUp, accept: undefined, capture: undefined, multiple: true, cls: "bg-white", iconCls: "bg-wood-100 text-wood-700" },
    ];
    return (
      <Sheet title="Hinzufügen" onClose={onClose}>
        {target && (
          <button onClick={() => setPhase("target")} className="press mb-3 flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-700">
              <HardHat className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{target.job}</span>
              <span className="block truncate text-sm text-stone-500">{target.customer}</span>
            </span>
            <span className="font-semibold text-brand-700">Ändern</span>
          </button>
        )}
        <div className="flex flex-col gap-3 pb-2">
          {sources.map((s) => (
            <FilePick
              key={s.label}
              accept={s.accept}
              capture={s.capture}
              multiple={s.multiple}
              onFiles={addFiles}
              label={s.label}
              className={`press flex min-h-20 items-center gap-4 rounded-3xl p-4 text-left shadow-sm ${s.cls}`}
            >
              <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${s.iconCls}`}>
                <s.icon className="size-8" />
              </span>
              <span>
                <span className="block text-xl font-extrabold">{s.label}</span>
                <span className="opacity-75">{s.sub}</span>
              </span>
            </FilePick>
          ))}
          <button
            onClick={() => {
              onClose();
              newNote(target);
            }}
            className="press flex min-h-20 items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-sm"
          >
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-wood-900 text-brand-400">
              <NotebookPen className="size-8" />
            </span>
            <span>
              <span className="block text-xl font-extrabold">Notiz schreiben</span>
              <span className="opacity-75">Schreiben, zeichnen, Skizze, Maße</span>
            </span>
          </button>
        </div>
      </Sheet>
    );
  }

  // ---------- 4. Erfolg ----------
  if (phase === "done") {
    return (
      <Sheet>
        <div className="flex flex-col items-center px-2 pt-6 pb-2 text-center">
          <div className="animate-pop grid size-28 place-items-center rounded-full bg-emerald-500 text-white shadow-xl shadow-emerald-500/30">
            <Check className="size-16" strokeWidth={3} />
          </div>
          <h2 className="mt-6 text-3xl font-extrabold">{dataSource.writeOnly && !queuedCount ? "Gesendet!" : "Gespeichert!"}</h2>
          <p className="mt-2 text-lg text-stone-600">
            {plural(doneCount, noun[0], noun[1])} in <b>{target?.job}</b> › <b>{cat?.label}</b>
          </p>
          <p className="text-stone-500">{target?.customer}</p>
          {dataSource.writeOnly && !queuedCount && <p className="mt-3 text-sm text-stone-500">Der Chef bekommt es automatisch in seinen Ordner.</p>}
          {queuedCount > 0 && (
            <p className="mt-3 rounded-2xl bg-brand-100 p-3 text-sm font-medium text-brand-800">
              Kein Internet: Auf dem Handy gespeichert. Wird automatisch gesendet, sobald du wieder Empfang hast und die App offen ist.
            </p>
          )}
          <div className="mt-8 flex w-full flex-col gap-3">
            <PrimaryButton onClick={startOver}>
              <Plus className="size-6" /> Noch mehr hinzufügen
            </PrimaryButton>
            <div className={`grid gap-3 ${dataSource.writeOnly ? "" : "grid-cols-2"}`}>
              {!dataSource.writeOnly && <SecondaryButton
                onClick={() => {
                  if (target && categoryId) navigate({ name: "category", customer: target.customer, job: target.job, category: categoryId });
                  onClose();
                }}
              >
                <FolderOpen className="size-5" /> Ansehen
              </SecondaryButton>}
              <SecondaryButton onClick={onClose}>Fertig</SecondaryButton>
            </div>
          </div>
        </div>
      </Sheet>
    );
  }

  // ---------- 2. Prüfen & Ziel wählen / 3. Hochladen ----------
  const uploading = phase === "uploading";
  return (
    <Sheet title={uploading ? (running ? "Wird hochgeladen …" : "Hochladen unterbrochen") : plural(items.length, noun[0], noun[1])} onClose={running ? undefined : onClose} full>
      <div className="flex flex-col gap-5 pb-4">
        {/* Vorschau */}
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pt-1 pb-1">
          {items.map((it, idx) => {
            const st = status[it.id];
            return (
              <div key={it.id} className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-stone-200">
                {it.preview ? (
                  <img src={it.preview} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />
                ) : (
                  <div className="flex size-full flex-col items-center justify-center gap-1 p-2 text-stone-500">
                    <FileText className="size-8" />
                    <span className="line-clamp-2 text-center text-[10px] leading-tight break-all">{it.file.name}</span>
                  </div>
                )}
                {!uploading && !st && isEditableLocal(it.file) && (
                  <button
                    onClick={() => editItem(it.id)}
                    aria-label={`${it.file.name} bearbeiten`}
                    className="absolute inset-x-1 bottom-1 flex h-8 items-center justify-center gap-1 rounded-full bg-wood-900/80 text-xs font-bold text-white backdrop-blur"
                  >
                    <Pencil className="size-3.5" /> Bearbeiten
                  </button>
                )}
                {!uploading && (
                  <button onClick={() => removeItem(it.id)} aria-label="Entfernen" className="absolute top-1 right-1 grid size-8 place-items-center rounded-full bg-black/55 text-white">
                    <X className="size-4" />
                  </button>
                )}
                {st && st.state !== "done" && st.state !== "error" && (
                  <div className="absolute inset-0 flex items-end bg-black/30 p-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/40">
                      <div className="h-full bg-white transition-[width]" style={{ width: `${st.progress * 100}%` }} />
                    </div>
                  </div>
                )}
                {st?.state === "done" && (
                  <div className="absolute inset-0 grid place-items-center bg-emerald-600/45">
                    <CheckCircle2 className="size-10 text-white" />
                  </div>
                )}
                {st?.state === "error" && (
                  <div className="absolute inset-0 grid place-items-center bg-red-600/55">
                    <AlertCircle className="size-10 text-white" />
                  </div>
                )}
                <span className="sr-only">{plannedNames[idx]}</span>
              </div>
            );
          })}
          {!uploading && (
            <FilePick
              accept={allPhotos ? "image/*" : undefined}
              multiple
              onFiles={addFiles}
              label="Weitere hinzufügen"
              className="press grid size-24 shrink-0 place-items-center rounded-2xl border-2 border-dashed border-brand-300 text-brand-700"
            >
              <span className="flex flex-col items-center text-sm font-bold">
                <Plus className="size-7" /> mehr
              </span>
            </FilePick>
          )}
        </div>

        {uploading ? (
          <UploadProgress overall={overall} doneCount={doneCount} total={items.length} failedCount={failedCount} running={running} items={items} status={status} />
        ) : (
          <>
            {/* Auftrag */}
            <section>
              <h3 className="mb-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">Auftrag</h3>
              <button onClick={() => setPicking(true)} className="press flex min-h-20 w-full items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-sm ring-2 ring-transparent hover:ring-brand-200">
                <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${target ? "bg-brand-100 text-brand-700" : "bg-stone-100 text-stone-400"}`}>
                  <HardHat className="size-7" />
                </span>
                <span className="min-w-0 flex-1">
                  {target ? (
                    <>
                      <span className="block truncate text-lg font-bold">{target.job}</span>
                      <span className="block truncate text-stone-500">{target.customer}</span>
                    </>
                  ) : (
                    <span className="text-lg font-bold text-brand-700">Auftrag wählen</span>
                  )}
                </span>
                <span className="flex items-center font-semibold text-brand-700">
                  {target ? "Ändern" : ""} <ChevronRight className="size-5" />
                </span>
              </button>
            </section>

            {/* Kategorie */}
            <section>
              <h3 className="mb-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">Kategorie</h3>
              <div className="grid grid-cols-3 gap-2">
                {CATEGORIES.map((c) => {
                  const selected = c.id === categoryId;
                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        setCategoryId(c.id);
                        setUserChoseCategory(true);
                      }}
                      className={`press relative flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl p-2 ${c.tile} ${selected ? "ring-4 ring-brand-500" : ""}`}
                    >
                      <c.icon className={`size-8 ${c.iconColor}`} />
                      <span className="text-sm font-bold">{c.label}</span>
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-brand-600 text-white">
                          <Check className="size-4" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {target && categoryId && plannedNames.length > 0 && !dataSource.writeOnly && (
              <p className="px-1 text-sm text-stone-500">
                Wird gespeichert als <span className="font-mono text-stone-700">{plannedNames[0]}</span>
                {plannedNames.length > 1 && ` und ${plannedNames.length - 1} weitere`} · {formatSize(items.reduce((s, i) => s + i.file.size, 0))}
              </p>
            )}
          </>
        )}
      </div>

      {/* Knopf unten */}
      <div className="sticky bottom-0 -mx-5 bg-gradient-to-t from-brand-50 via-brand-50 to-brand-50/0 px-5 pt-4">
        {!uploading && (
          <PrimaryButton className="w-full" disabled={!target || !categoryId} onClick={() => upload()}>
            {!target ? "Erst Auftrag wählen" : !categoryId ? "Erst Kategorie wählen" : `${plural(items.length, noun[0], noun[1])} ${dataSource.writeOnly ? "senden" : "hochladen"}`}
          </PrimaryButton>
        )}
        {uploading && !running && failedCount > 0 && (
          <div className="flex flex-col gap-2">
            <PrimaryButton className="w-full" onClick={() => upload(true)}>
              <RotateCcw className="size-5" /> Fehlgeschlagene erneut versuchen
            </PrimaryButton>
            <SecondaryButton onClick={onClose}>Abbrechen</SecondaryButton>
          </div>
        )}
      </div>

      {conflicts && (
        <Sheet title="Gibt es schon" onClose={() => setConflicts(null)}>
          <div className="flex flex-col gap-3 pb-2">
            <p className="text-stone-600">
              {conflicts.length === 1 ? "Eine Datei mit diesem Namen liegt schon im Ordner:" : `${conflicts.length} Dateien mit diesen Namen liegen schon im Ordner:`}
            </p>
            <ul className="rounded-2xl bg-white p-3 text-sm font-semibold shadow-sm">
              {conflicts.map((n) => (
                <li key={n} className="truncate">
                  {n}
                </li>
              ))}
            </ul>
            <PrimaryButton onClick={() => upload(false, "replace")}>
              <RotateCcw className="size-5" /> Alte {conflicts.length === 1 ? "Datei" : "Dateien"} ersetzen
            </PrimaryButton>
            <p className="-mt-1 px-1 text-center text-sm text-stone-500">Die alte Version bleibt im OneDrive-Versionsverlauf.</p>
            <SecondaryButton onClick={() => upload(false, "rename")}>Als neue {conflicts.length === 1 ? "Datei" : "Dateien"} speichern</SecondaryButton>
          </div>
        </Sheet>
      )}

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

function UploadProgress({
  overall, doneCount, total, failedCount, running, items, status,
}: {
  overall: number; doneCount: number; total: number; failedCount: number; running: boolean; items: Picked[]; status: Record<string, Status>;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-baseline justify-between">
          <span className="text-lg font-bold">
            {doneCount} von {total} fertig
          </span>
          <span className="text-2xl font-extrabold text-brand-700">{Math.round(overall * 100)} %</span>
        </div>
        <div className="h-4 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full bg-brand-500 transition-[width] duration-200" style={{ width: `${overall * 100}%` }} />
        </div>
        {running && <p className="mt-3 text-sm text-stone-500">Bitte die App geöffnet lassen, bis alles hochgeladen ist.</p>}
      </div>
      {failedCount > 0 && !running && (
        <div className="rounded-2xl bg-red-50 p-4 text-red-800">
          <div className="font-bold">{plural(failedCount, "Datei konnte", "Dateien konnten")} nicht hochgeladen werden.</div>
          <ul className="mt-1 text-sm">
            {items
              .filter((i) => status[i.id]?.state === "error")
              .map((i) => (
                <li key={i.id} className="truncate">
                  {i.file.name}: {status[i.id]?.error}
                </li>
              ))}
          </ul>
        </div>
      )}
      {running && (
        <div className="flex items-center justify-center gap-2 text-stone-500">
          <Loader2 className="size-5 animate-spin" /> Lädt hoch …
        </div>
      )}
    </section>
  );
}
