import { useMemo, useState } from "react";
import { Clock, Palmtree, Stethoscope, Trash2, TriangleAlert } from "lucide-react";
import { team, type SharedJob, type TimeEntry, type TimeInput, type TimeKind } from "../data/team";
import { saveTimeOrQueue } from "../lib/outboxSend";
import { addDays, EDIT_DAYS_BACK, fmtHoursLong, isoDate, legalPauseHint, toMinutes, workMinutes } from "../lib/time";
import { PrimaryButton, SecondaryButton, Sheet } from "./ui";

const LAST_KEY = "bga.lastTimes";
type Last = { start: string; end: string; pause: number; jobId: string | null; otherJob: string };
function loadLast(): Last {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (raw) return { start: "07:00", end: "16:00", pause: 30, jobId: null, otherJob: "", ...(JSON.parse(raw) as Partial<Last>) };
  } catch {
    /* egal */
  }
  return { start: "07:00", end: "16:00", pause: 30, jobId: null, otherJob: "" };
}

const OTHER = "__andere__";
const PAUSES = [0, 15, 30, 45, 60];

/**
 * Stunden eintragen oder ändern: Arbeit (Beginn, Ende, Pause, Baustelle), Urlaub oder Krank.
 * Ohne Internet wird ein neuer Eintrag auf dem Handy gespeichert und später gesendet.
 */
export function TimeEntrySheet({
  jobs,
  initial,
  date,
  onClose,
  onSaved,
  chef = false,
  others = [],
}: {
  /** Andere Einträge (zum Erkennen von Überschneidungen und doppelten Einträgen) */
  others?: Pick<TimeEntry, "id" | "workDate" | "kind" | "start" | "end">[];
  /** Chef ändert den Eintrag eines Mitarbeiters: keine 14-Tage-Grenze, alle Baustellen */
  chef?: boolean;
  jobs: SharedJob[];
  /** Vorhandener Eintrag (bearbeiten) */
  initial?: TimeEntry;
  /** Vorgeschlagener Tag für einen neuen Eintrag */
  date?: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const last = useMemo(loadLast, []);
  const shared = chef ? jobs : jobs.filter((j) => (j.visible && !j.done) || j.id === initial?.jobId);
  const today = new Date();
  const [kind, setKind] = useState<TimeKind>(initial?.kind ?? "arbeit");
  const [workDate, setWorkDate] = useState(initial?.workDate ?? date ?? isoDate(today));
  const [place, setPlace] = useState<string>(() => {
    if (initial) return initial.jobId ?? OTHER;
    if (last.jobId && shared.some((j) => j.id === last.jobId)) return last.jobId;
    return shared.length === 1 ? shared[0].id : "";
  });
  const [otherJob, setOtherJob] = useState(initial?.otherJob ?? (initial ? "" : last.otherJob));
  const [start, setStart] = useState(initial?.start ?? last.start);
  const [end, setEnd] = useState(initial?.end ?? last.end);
  const [pause, setPause] = useState(initial ? initial.pauseMinutes : last.pause);
  const [customPause, setCustomPause] = useState(() => !PAUSES.includes(initial ? initial.pauseMinutes : last.pause));
  const [note, setNote] = useState(initial?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const s = toMinutes(start);
  const e = toMinutes(end);
  const gross = s != null && e != null ? e - s : 0;
  const net = workMinutes({ kind: "arbeit", start, end, pauseMinutes: pause });
  const minDate = chef ? "2020-01-01" : isoDate(addDays(today, -EDIT_DAYS_BACK));
  const maxDate = isoDate(addDays(today, chef ? 366 : 1));

  const sameDay = others.filter((o) => o.workDate === workDate && o.id !== initial?.id);
  const overlap = sameDay.find((o) => {
    const os = toMinutes(o.start);
    const oe = toMinutes(o.end);
    return kind === "arbeit" && o.kind === "arbeit" && os != null && oe != null && s != null && e != null && s < oe && os < e;
  });

  // Zuerst Fehler bei den Zeiten (dann kann keine Arbeitszeit angezeigt werden), dann der Rest
  let timeProblem: string | null = null;
  if (kind === "arbeit") {
    if (s == null || e == null) timeProblem = "Bitte Beginn und Ende eintragen.";
    else if (e <= s) timeProblem = "Das Ende muss nach dem Beginn liegen.";
    else if (pause >= gross) timeProblem = "Die Pause ist länger als die Arbeitszeit.";
  }
  let problem: string | null = null;
  if (!workDate || workDate < minDate || workDate > maxDate) problem = `Datum: höchstens ${EDIT_DAYS_BACK} Tage zurück.`;
  else if (timeProblem) problem = timeProblem;
  else if (kind === "arbeit" && !place) problem = "Bitte eine Baustelle wählen.";
  else if (kind === "arbeit" && place === OTHER && !otherJob.trim()) problem = "Bitte kurz eintragen, wo gearbeitet wurde.";
  else if (overlap) problem = `An diesem Tag gibt es schon einen Eintrag von ${overlap.start} bis ${overlap.end}. Die Zeiten dürfen sich nicht überschneiden.`;
  else if (kind !== "arbeit" && sameDay.some((o) => o.kind !== "arbeit")) problem = "Für diesen Tag ist schon Urlaub oder Krank eingetragen.";
  const hint = kind === "arbeit" && !problem ? legalPauseHint(gross, pause) : null;

  async function save() {
    if (problem || busy) return;
    setBusy(true);
    setError(null);
    const input: TimeInput = {
      id: initial?.id ?? crypto.randomUUID(),
      workDate,
      kind,
      jobId: kind === "arbeit" && place !== OTHER ? place : null,
      otherJob: kind === "arbeit" && place === OTHER ? otherJob.trim() : null,
      start: kind === "arbeit" ? start : null,
      end: kind === "arbeit" ? end : null,
      pauseMinutes: kind === "arbeit" ? pause : 0,
      note: note.trim(),
    };
    try {
      if (initial) {
        await team.updateTime(input);
        onSaved("Änderung gespeichert");
      } else {
        const queued = await saveTimeOrQueue(input);
        onSaved(queued ? "Kein Internet: gespeichert, wird später gesendet" : "Gespeichert");
      }
      if (kind === "arbeit")
        localStorage.setItem(LAST_KEY, JSON.stringify({ start, end, pause, jobId: input.jobId, otherJob: input.otherJob ?? "" } satisfies Last));
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      setError(initial && /Verbindung/.test(m) ? "Ändern geht nur mit Internet. Bitte später nochmal." : m);
      setBusy(false);
    }
  }

  async function remove() {
    if (!initial) return;
    setBusy(true);
    try {
      await team.deleteTime(initial.id);
      onSaved("Eintrag gelöscht");
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      setError(/Verbindung/.test(m) ? "Löschen geht nur mit Internet. Bitte später nochmal." : m);
      setBusy(false);
    }
  }

  const field = "h-14 w-full rounded-2xl bg-white px-4 text-lg shadow-sm ring-1 ring-stone-200 outline-none focus:ring-2 focus:ring-brand-500";
  const label = "mb-1 block px-1 text-sm font-bold text-stone-600";

  return (
    <Sheet title={initial ? "Eintrag ändern" : "Stunden eintragen"} onClose={onClose} full>
      <div className="flex flex-col gap-4 pb-2">
        {/* Art */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-stone-200/70 p-1">
          {(
            [
              ["arbeit", "Arbeit", Clock],
              ["urlaub", "Urlaub", Palmtree],
              ["krank", "Krank", Stethoscope],
            ] as const
          ).map(([k, text, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`press flex min-h-12 items-center justify-center gap-1.5 rounded-xl font-bold ${kind === k ? "bg-white text-wood-950 shadow-sm" : "text-stone-600"}`}
            >
              <Icon className="size-5" /> {text}
            </button>
          ))}
        </div>

        <div>
          <label className={label} htmlFor="t-date">
            Tag
          </label>
          <input id="t-date" type="date" value={workDate} min={minDate} max={maxDate} onChange={(ev) => setWorkDate(ev.target.value)} className={field} />
        </div>

        {kind === "arbeit" ? (
          <>
            <div>
              <label className={label} htmlFor="t-place">
                Baustelle
              </label>
              <select id="t-place" value={place} onChange={(ev) => setPlace(ev.target.value)} className={`${field} appearance-none`}>
                <option value="" disabled>
                  Bitte wählen …
                </option>
                {shared.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.job} · {j.customer}
                  </option>
                ))}
                <option value={OTHER}>Andere (z. B. Werkstatt, Lager)</option>
              </select>
              {place === OTHER && (
                <input
                  aria-label="Wo gearbeitet"
                  value={otherJob}
                  onChange={(ev) => setOtherJob(ev.target.value)}
                  placeholder="z. B. Werkstatt"
                  className={`${field} mt-2`}
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label} htmlFor="t-start">
                  Beginn
                </label>
                <input id="t-start" type="time" step={300} value={start} onChange={(ev) => setStart(ev.target.value)} className={`${field} text-center text-2xl font-bold`} />
              </div>
              <div>
                <label className={label} htmlFor="t-end">
                  Ende
                </label>
                <input id="t-end" type="time" step={300} value={end} onChange={(ev) => setEnd(ev.target.value)} className={`${field} text-center text-2xl font-bold`} />
              </div>
            </div>

            <div>
              <span className={label}>Pause</span>
              <div className="flex flex-wrap gap-2">
                {PAUSES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setPause(p);
                      setCustomPause(false);
                    }}
                    className={`press min-h-12 min-w-14 rounded-xl px-3 font-bold ${!customPause && pause === p ? "bg-brand-500 text-white" : "bg-white text-stone-700 shadow-sm ring-1 ring-stone-200"}`}
                  >
                    {p} Min.
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCustomPause(true)}
                  className={`press min-h-12 rounded-xl px-3 font-bold ${customPause ? "bg-brand-500 text-white" : "bg-white text-stone-700 shadow-sm ring-1 ring-stone-200"}`}
                >
                  Andere
                </button>
              </div>
              {customPause && (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    aria-label="Pause in Minuten"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={600}
                    value={pause}
                    onChange={(ev) => setPause(Math.max(0, Math.min(600, Number(ev.target.value) || 0)))}
                    className={`${field} w-32 text-center text-xl font-bold`}
                  />
                  <span className="font-bold text-stone-600">Minuten</span>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-wood-900 p-4 text-center text-white">
              <div className="text-sm font-semibold text-wood-300">Arbeitszeit</div>
              <div className="text-3xl font-extrabold text-brand-400">{timeProblem ? "–" : fmtHoursLong(net)}</div>
            </div>
            {hint && (
              <p className="flex items-start gap-2 rounded-2xl bg-brand-100 p-3 text-sm font-medium text-brand-800">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {hint}
              </p>
            )}
          </>
        ) : (
          <p className="rounded-2xl bg-white p-4 text-stone-600 shadow-sm">
            {kind === "urlaub" ? "Ganzer Urlaubstag." : "Ganzer Krankheitstag."} Für halbe Tage bitte die gearbeiteten Stunden als „Arbeit“ eintragen.
          </p>
        )}

        <div>
          <label className={label} htmlFor="t-note">
            Notiz (freiwillig)
          </label>
          <input id="t-note" value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="z. B. Dachlatten montiert" className={field} />
        </div>

        {problem && <p className="px-1 text-sm font-medium text-stone-500">{problem}</p>}
        {error && <div className="rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-800">{error}</div>}

        <PrimaryButton disabled={!!problem || busy} onClick={save}>
          {busy ? "Bitte warten …" : initial ? "Änderung speichern" : "Speichern"}
        </PrimaryButton>

        {initial &&
          (confirmDelete ? (
            <div className="rounded-2xl bg-red-50 p-4">
              <p className="font-bold text-red-900">Diesen Eintrag wirklich löschen?</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <SecondaryButton disabled={busy} onClick={() => setConfirmDelete(false)}>
                  Abbrechen
                </SecondaryButton>
                <button disabled={busy} onClick={remove} className="press min-h-12 rounded-2xl bg-red-600 font-bold text-white disabled:opacity-50">
                  Löschen
                </button>
              </div>
            </div>
          ) : (
            <SecondaryButton disabled={busy} className="!text-red-700" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-5" /> Eintrag löschen
            </SecondaryButton>
          ))}
      </div>
    </Sheet>
  );
}
