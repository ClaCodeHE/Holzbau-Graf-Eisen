import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Download, Loader2 } from "lucide-react";
import { team, useTeamMe, type TimeEntry } from "../data/team";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { navigate } from "../lib/router";
import { fmtDay, fmtHours, isoDate, MONTHS, monthRange, parseIso, summarize, WEEKDAYS, weekStart } from "../lib/time";
import { EntryRow } from "../components/MyTimesSheet";
import { TimeEntrySheet } from "../components/TimeEntrySheet";
import { ErrorBox, Header, Loading, PrimaryButton, SecondaryButton } from "../components/ui";

const firstName = (n: string) => n.split(/\s+/)[0] || n;

/**
 * Chef: Stunden aller Mitarbeiter.
 * Oben die wichtigsten Zahlen auf einen Blick, mit „Mehr“ der Kalender mit allen Tagen.
 */
export function HoursScreen() {
  const me = useTeamMe();
  const { version, refresh, toast } = useApp();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [more, setMore] = useState(false);
  const [person, setPerson] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [edit, setEdit] = useState<TimeEntry | null>(null);
  const [exporting, setExporting] = useState(false);

  const { from, to } = monthRange(ym.y, ym.m);
  const isChef = me?.role === "chef";
  const times = useAsync(() => (isChef ? team.times(from, to) : Promise.resolve([])), [from, to, version, isChef]);
  const staff = useAsync(() => (isChef ? team.staff() : Promise.resolve([])), [isChef]);
  const jobs = useAsync(() => (isChef ? team.jobs() : Promise.resolve([])), [isChef, version]);

  const names = useMemo(() => new Map((staff.data ?? []).map((s) => [s.email, s.name])), [staff.data]);
  const nameOf = (email: string) => names.get(email) ?? email;
  const all = times.data ?? [];
  // Wer kommt in der Übersicht vor: alle aktiven Mitarbeiter + alle, die in diesem Monat etwas eingetragen haben
  const people = useMemo(() => {
    const set = new Set((staff.data ?? []).filter((s) => s.active && s.role !== "chef").map((s) => s.email));
    all.forEach((e) => set.add(e.userEmail));
    return [...set].sort((a, b) => nameOf(a).localeCompare(nameOf(b), "de"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff.data, all, names]);

  const thisMonth = ym.y === now.getFullYear() && ym.m === now.getMonth();
  const today = isoDate(now);
  const wFrom = isoDate(weekStart(now));
  const filtered = person ? all.filter((e) => e.userEmail === person) : all;
  const total = summarize(filtered);

  function shiftMonth(d: number) {
    const x = new Date(ym.y, ym.m + d, 1);
    setYm({ y: x.getFullYear(), m: x.getMonth() });
    setDay(null);
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const { exportMonth } = await import("../lib/timesExport");
      await exportMonth(ym.y, ym.m, all, nameOf, jobs.data ?? []);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) toast(`Export ging nicht: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExporting(false);
    }
  }

  const header = <Header title="Stunden" subtitle="Zeiterfassung" onBack={() => navigate({ name: "home" })} />;
  if (!isChef)
    return (
      <div className="mx-auto max-w-2xl">
        {header}
        <div className="p-4">
          <ErrorBox message="Bitte zuerst im Team-Bereich mit dem Chef-Zugang anmelden." />
          <PrimaryButton className="w-full" onClick={() => navigate({ name: "team" })}>
            Zum Team-Bereich
          </PrimaryButton>
        </div>
      </div>
    );

  // Kalender: Tage des Monats, beginnend am Montag
  const first = parseIso(from);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = parseIso(to).getDate();
  const byDay = new Map<string, TimeEntry[]>();
  filtered.forEach((e) => byDay.set(e.workDate, [...(byDay.get(e.workDate) ?? []), e]));
  const dayList = day ? (byDay.get(day) ?? []) : [];

  return (
    <div className="mx-auto max-w-2xl">
      {header}
      <div className="px-4 pb-16">
        {/* Monat wählen */}
        <div className="mt-4 flex items-center gap-2">
          <button aria-label="Monat zurück" onClick={() => shiftMonth(-1)} className="press grid size-12 place-items-center rounded-2xl bg-white shadow-sm">
            <ChevronLeft className="size-6" />
          </button>
          <div className="flex-1 text-center text-xl font-extrabold">
            {MONTHS[ym.m]} {ym.y}
          </div>
          <button aria-label="Monat vor" onClick={() => shiftMonth(1)} disabled={thisMonth} className="press grid size-12 place-items-center rounded-2xl bg-white shadow-sm disabled:opacity-30">
            <ChevronRight className="size-6" />
          </button>
        </div>

        {times.loading && !times.data && <Loading text="Stunden werden geladen …" />}
        {times.error && <ErrorBox message={times.error} />}

        {/* Auf einen Blick */}
        {times.data && (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-wood-900 p-3 text-white">
                <div className="text-xs font-semibold text-wood-300">Stunden</div>
                <div className="text-xl font-extrabold text-brand-400 tabular-nums">{fmtHours(total.minutes).replace(" Std.", "")}</div>
              </div>
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <div className="text-xs font-semibold text-stone-500">Urlaub</div>
                <div className="text-xl font-extrabold text-sky-700">{total.urlaub} T.</div>
              </div>
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <div className="text-xs font-semibold text-stone-500">Krank</div>
                <div className="text-xl font-extrabold text-rose-700">{total.krank} T.</div>
              </div>
            </div>

            <ul className="mt-3 flex flex-col gap-2">
              {people.map((email) => {
                const mine = all.filter((e) => e.userEmail === email);
                const s = summarize(mine);
                const week = summarize(mine.filter((e) => e.workDate >= wFrom));
                const todayDone = mine.some((e) => e.workDate === today);
                const active = person === email;
                return (
                  <li key={email}>
                    <button
                      onClick={() => {
                        setPerson(active ? null : email);
                        setMore(true);
                      }}
                      className={`press flex min-h-16 w-full items-center gap-3 rounded-2xl p-3 text-left shadow-sm ${active ? "bg-brand-100 ring-2 ring-brand-500" : "bg-white"}`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{nameOf(email)}</span>
                        <span className="block text-sm text-stone-500">
                          {s.workDays} Arbeitstage
                          {s.urlaub ? ` · ${s.urlaub} Urlaub` : ""}
                          {s.krank ? ` · ${s.krank} krank` : ""}
                          {thisMonth ? ` · diese Woche ${fmtHours(week.minutes)}` : ""}
                        </span>
                      </span>
                      {thisMonth && (
                        <span
                          className={`size-2.5 shrink-0 rounded-full ${todayDone ? "bg-green-500" : "bg-stone-300"}`}
                          title={todayDone ? "Heute eingetragen" : "Heute noch nichts"}
                        />
                      )}
                      <span className="shrink-0 text-lg font-extrabold tabular-nums">{fmtHours(s.minutes)}</span>
                    </button>
                  </li>
                );
              })}
              {!people.length && <li className="rounded-2xl bg-white p-4 text-stone-500 shadow-sm">Noch keine Mitarbeiter eingeladen.</li>}
            </ul>
            {thisMonth && people.length > 0 && (
              <p className="mt-1 flex items-center gap-1.5 px-1 text-xs text-stone-500">
                <span className="size-2 rounded-full bg-green-500" /> heute schon eingetragen
              </p>
            )}

            {!more ? (
              <SecondaryButton className="mt-4 w-full" onClick={() => setMore(true)}>
                <CalendarDays className="size-5" /> Mehr: alle Tage im Kalender
              </SecondaryButton>
            ) : (
              <section className="mt-6">
                {/* Wer wird angezeigt */}
                <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
                  {[null, ...people].map((p) => (
                    <button
                      key={p ?? "alle"}
                      onClick={() => setPerson(p)}
                      className={`press min-h-11 shrink-0 rounded-full px-4 font-bold ${person === p ? "bg-wood-900 text-white" : "bg-white text-stone-700 shadow-sm"}`}
                    >
                      {p ? firstName(nameOf(p)) : "Alle"}
                    </button>
                  ))}
                </div>

                <div className="mt-2 rounded-3xl bg-white p-2 shadow-sm">
                  <div className="grid grid-cols-7 text-center text-xs font-bold text-stone-400">
                    {WEEKDAYS.map((w) => (
                      <div key={w} className="py-1">
                        {w}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: lead }, (_, i) => (
                      <div key={`l${i}`} />
                    ))}
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const d = isoDate(new Date(ym.y, ym.m, i + 1));
                      const list = byDay.get(d) ?? [];
                      const s = summarize(list);
                      const sel = day === d;
                      const weekend = [0, 6].includes(new Date(ym.y, ym.m, i + 1).getDay());
                      return (
                        <button
                          key={d}
                          onClick={() => setDay(sel ? null : d)}
                          aria-label={fmtDay(d)}
                          className={`press flex min-h-16 flex-col items-center rounded-xl p-1 ${
                            sel ? "bg-wood-900 text-white" : d === today ? "bg-brand-100" : weekend ? "bg-stone-50" : "bg-stone-100/60"
                          }`}
                        >
                          <span className={`text-sm font-bold ${sel ? "text-white" : weekend ? "text-stone-400" : ""}`}>{i + 1}</span>
                          {s.minutes > 0 && (
                            <span className={`text-[11px] leading-tight font-extrabold tabular-nums ${sel ? "text-brand-300" : "text-brand-700"}`}>
                              {(s.minutes / 60).toLocaleString("de-DE", { maximumFractionDigits: 1 })}h
                            </span>
                          )}
                          <span className="mt-auto flex gap-0.5">
                            {s.urlaub > 0 && <span className="size-1.5 rounded-full bg-sky-500" />}
                            {s.krank > 0 && <span className="size-1.5 rounded-full bg-rose-500" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 px-1 pb-1 text-xs text-stone-500">
                    <span className="flex items-center gap-1">
                      <span className="size-2 rounded-full bg-sky-500" /> Urlaub
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="size-2 rounded-full bg-rose-500" /> Krank
                    </span>
                    <span>Zahl = Stunden an dem Tag</span>
                  </div>
                </div>

                {day && (
                  <div className="mt-4">
                    <h3 className="mb-2 px-1 font-extrabold">
                      {fmtDay(day)} {summarize(dayList).minutes > 0 && <span className="text-stone-500">· {fmtHours(summarize(dayList).minutes)}</span>}
                    </h3>
                    {!dayList.length && <div className="rounded-2xl bg-white p-4 text-stone-500 shadow-sm">An diesem Tag ist nichts eingetragen.</div>}
                    {(person ? [person] : people)
                      .filter((p) => dayList.some((e) => e.userEmail === p))
                      .map((p) => (
                        <div key={p} className="mb-3">
                          <div className="mb-1 px-1 text-sm font-bold text-stone-500">{nameOf(p)}</div>
                          <div className="flex flex-col gap-1.5">
                            {dayList
                              .filter((e) => e.userEmail === p)
                              .map((e) => (
                                <EntryRow key={e.id} e={e} jobs={jobs.data ?? []} onClick={() => setEdit(e)} />
                              ))}
                          </div>
                        </div>
                      ))}
                    {dayList.length > 0 && <p className="px-1 text-xs text-stone-500">Antippen zum Korrigieren. Jede Änderung wird protokolliert.</p>}
                  </div>
                )}
                {!day && (
                  <p className="mt-3 flex items-center gap-2 px-1 text-sm text-stone-500">
                    <Clock className="size-4" /> Tag antippen, um alle Einträge zu sehen.
                  </p>
                )}
              </section>
            )}

            <SecondaryButton className="mt-6 w-full" disabled={exporting || !all.length} onClick={exportExcel}>
              {exporting ? <Loader2 className="size-5 animate-spin" /> : <Download className="size-5" />} {MONTHS[ym.m]} als Excel
            </SecondaryButton>
            <p className="mt-1 px-1 text-center text-xs text-stone-500">Zum Speichern (z. B. in OneDrive) oder Weiterschicken an den Steuerberater.</p>
          </>
        )}
      </div>

      {edit && (
        <TimeEntrySheet
          chef
          jobs={jobs.data ?? []}
          others={all.filter((x) => x.userEmail === edit.userEmail)}
          initial={edit}
          onClose={() => setEdit(null)}
          onSaved={(msg) => {
            setEdit(null);
            toast(msg);
            refresh();
          }}
        />
      )}
    </div>
  );
}

