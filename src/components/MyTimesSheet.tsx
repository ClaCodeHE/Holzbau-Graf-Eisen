import { useState } from "react";
import { ChevronLeft, ChevronRight, CloudOff, Plus } from "lucide-react";
import { team, type Me, type SharedJob, type TimeEntry } from "../data/team";
import { useApp } from "../lib/appContext";
import { useOutbox } from "../lib/outbox";
import { useAsync } from "../lib/useAsync";
import { addDays, editableDate, fmtDay, fmtHours, isoDate, isoWeek, placeOf, summarize, weekStart, workMinutes } from "../lib/time";
import { ErrorBox, Loading, Sheet } from "./ui";
import { TimeEntrySheet } from "./TimeEntrySheet";

/** Einträge aus dem Ausgang (noch nicht gesendet) wie normale Einträge darstellen. */
export function useQueuedTimes(me: Me): (TimeEntry & { queued: true })[] {
  const items = useOutbox(me.email);
  return items.flatMap((it) => (it.kind === "time" ? [{ ...it.entry, userEmail: me.email, customer: null, job: null, queued: true as const }] : []));
}

/** Eine Zeile im Stunden-Verlauf. */
export function EntryRow({ e, jobs, onClick }: { e: TimeEntry & { queued?: boolean }; jobs: SharedJob[]; onClick?: () => void }) {
  const job = e.job ?? jobs.find((j) => j.id === e.jobId)?.job ?? null;
  const absent = e.kind !== "arbeit";
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-bold ${absent ? (e.kind === "urlaub" ? "text-sky-700" : "text-rose-700") : ""}`}>{placeOf({ ...e, job })}</span>
        <span className="block truncate text-sm text-stone-500">
          {absent ? "ganzer Tag" : `${e.start}–${e.end} · Pause ${e.pauseMinutes} Min.`}
          {e.note ? ` · ${e.note}` : ""}
        </span>
      </span>
      {e.queued && <CloudOff className="size-4 shrink-0 text-brand-600" aria-label="wartet auf Internet" />}
      {!absent && <span className="shrink-0 font-extrabold tabular-nums">{fmtHours(workMinutes(e))}</span>}
    </>
  );
  return onClick ? (
    <button onClick={onClick} className="press flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm">
      {body}
    </button>
  ) : (
    <div className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">{body}</div>
  );
}

/** Mitarbeiter: eigene Stunden Woche für Woche, mit Ändern und Nachtragen. */
export function MyTimesSheet({ me, jobs, onClose }: { me: Me; jobs: SharedJob[]; onClose: () => void }) {
  const { version, refresh, toast } = useApp();
  const [monday, setMonday] = useState(() => weekStart(new Date()));
  const [edit, setEdit] = useState<{ entry?: TimeEntry; date?: string } | null>(null);
  const from = isoDate(monday);
  const to = isoDate(addDays(monday, 6));
  const times = useAsync(() => team.times(from, to), [from, to, version]);
  const queued = useQueuedTimes(me).filter((q) => q.workDate >= from && q.workDate <= to);
  const all = [...(times.data ?? []), ...queued];
  const sum = summarize(all);
  const thisWeek = isoDate(weekStart(new Date())) === from;

  return (
    <Sheet title="Meine Stunden" onClose={onClose} full>
      <div className="flex flex-col gap-3 pb-2">
        <div className="flex items-center gap-2">
          <button aria-label="Woche zurück" onClick={() => setMonday(addDays(monday, -7))} className="press grid size-12 place-items-center rounded-2xl bg-white shadow-sm">
            <ChevronLeft className="size-6" />
          </button>
          <div className="flex-1 text-center">
            <div className="font-extrabold">{thisWeek ? "Diese Woche" : `KW ${isoWeek(monday)}`}</div>
            <div className="text-sm text-stone-500">
              {fmtDay(from)} – {fmtDay(to)}
            </div>
          </div>
          <button
            aria-label="Woche vor"
            disabled={thisWeek}
            onClick={() => setMonday(addDays(monday, 7))}
            className="press grid size-12 place-items-center rounded-2xl bg-white shadow-sm disabled:opacity-30"
          >
            <ChevronRight className="size-6" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-wood-900 p-3 text-white">
            <div className="text-xs font-semibold text-wood-300">Arbeitszeit</div>
            <div className="text-xl font-extrabold text-brand-400">{fmtHours(sum.minutes)}</div>
          </div>
          <div className="rounded-2xl bg-white p-3 shadow-sm">
            <div className="text-xs font-semibold text-stone-500">Urlaub</div>
            <div className="text-xl font-extrabold text-sky-700">{sum.urlaub} T.</div>
          </div>
          <div className="rounded-2xl bg-white p-3 shadow-sm">
            <div className="text-xs font-semibold text-stone-500">Krank</div>
            <div className="text-xl font-extrabold text-rose-700">{sum.krank} T.</div>
          </div>
        </div>

        {times.loading && !times.data && <Loading text="Stunden werden geladen …" />}
        {times.error && <ErrorBox message={times.error} />}

        {Array.from({ length: 7 }, (_, i) => isoDate(addDays(monday, i))).map((day) => {
          const list = all.filter((e) => e.workDate === day);
          const can = editableDate(day) && day <= isoDate(new Date());
          if (!list.length && !can) return null;
          return (
            <section key={day}>
              <div className="mb-1 flex items-center gap-2 px-1">
                <h3 className="flex-1 font-bold text-stone-600">
                  {fmtDay(day)}
                  {day === isoDate(new Date()) && <span className="ml-2 text-sm text-brand-700">heute</span>}
                </h3>
                {list.some((e) => e.kind === "arbeit") && <span className="text-sm font-bold text-stone-500">{fmtHours(summarize(list).minutes)}</span>}
                {can && (
                  <button aria-label={`Eintrag am ${fmtDay(day)}`} onClick={() => setEdit({ date: day })} className="press grid size-10 place-items-center rounded-xl text-brand-700">
                    <Plus className="size-5" />
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {list.map((e) => (
                  <EntryRow key={e.id} e={e} jobs={jobs} onClick={"queued" in e || !editableDate(e.workDate) ? undefined : () => setEdit({ entry: e })} />
                ))}
                {!list.length && <div className="rounded-2xl border-2 border-dashed border-stone-200 p-3 text-sm text-stone-400">Nichts eingetragen</div>}
              </div>
            </section>
          );
        })}
        <p className="px-1 text-sm text-stone-500">Ändern geht bis 14 Tage zurück. Ältere Fehler bitte dem Chef sagen.</p>
      </div>

      {edit && (
        <TimeEntrySheet
          jobs={jobs}
          others={all}
          initial={edit.entry}
          date={edit.date}
          onClose={() => setEdit(null)}
          onSaved={(msg) => {
            setEdit(null);
            toast(msg);
            refresh();
          }}
        />
      )}
    </Sheet>
  );
}
