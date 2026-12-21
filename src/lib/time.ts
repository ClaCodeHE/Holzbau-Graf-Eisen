/** Rechnen und Anzeigen von Arbeitszeiten. */
import type { TimeEntry, TimeInput } from "../data/team";

/** "07:30" → 450 */
export function toMinutes(hm: string | null | undefined): number | null {
  if (!hm) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(hm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Arbeitszeit eines Eintrags in Minuten (Ende − Beginn − Pause). Urlaub/Krank: 0. */
export function workMinutes(e: Pick<TimeInput, "kind" | "start" | "end" | "pauseMinutes">): number {
  if (e.kind !== "arbeit") return 0;
  const s = toMinutes(e.start);
  const en = toMinutes(e.end);
  if (s == null || en == null || en <= s) return 0;
  return Math.max(0, en - s - (e.pauseMinutes || 0));
}

/** 525 → "8:45 Std." */
export function fmtHours(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}:${String(m).padStart(2, "0")} Std.`;
}
/** 525 → "8 Std. 45 Min." */
export function fmtHoursLong(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} Min.`;
  return m ? `${h} Std. ${m} Min.` : `${h} Std.`;
}
/** 525 → 8.75 (für Excel) */
export const decimalHours = (min: number) => Math.round((min / 60) * 100) / 100;

/** Datum als "JJJJ-MM-TT" in Ortszeit. */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function parseIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
/** Montag der Woche. */
export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const wd = (x.getDay() + 6) % 7; // Mo = 0
  return addDays(x, -wd);
}
/** Kalenderwoche nach ISO 8601. */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y.getTime()) / 86400000 + 1) / 7);
}
export function monthRange(year: number, month0: number): { from: string; to: string } {
  return { from: isoDate(new Date(year, month0, 1)), to: isoDate(new Date(year, month0 + 1, 0)) };
}

export const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** "Mo, 21.12." */
export function fmtDay(iso: string): string {
  const d = parseIso(iso);
  return `${WEEKDAYS[(d.getDay() + 6) % 7]}, ${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.`;
}

/** Wie weit zurück Mitarbeiter eintragen/ändern dürfen (wie in der Datenbank). */
export const EDIT_DAYS_BACK = 14;
export function editableDate(iso: string, today = new Date()): boolean {
  return iso >= isoDate(addDays(today, -EDIT_DAYS_BACK)) && iso <= isoDate(addDays(today, 1));
}

/** Gesetzliche Mindestpause (ArbZG): über 6 Std. 30 Min., über 9 Std. 45 Min. */
export function legalPauseHint(grossMinutes: number, pause: number): string | null {
  if (grossMinutes - pause > 9 * 60 && pause < 45) return "Hinweis: Bei über 9 Stunden sind mindestens 45 Minuten Pause vorgeschrieben.";
  if (grossMinutes - pause > 6 * 60 && pause < 30) return "Hinweis: Bei über 6 Stunden sind mindestens 30 Minuten Pause vorgeschrieben.";
  return null;
}

/** Summen für eine Liste von Einträgen. */
export function summarize(list: TimeEntry[]) {
  let minutes = 0;
  const workDays = new Set<string>();
  const urlaub = new Set<string>();
  const krank = new Set<string>();
  for (const e of list) {
    if (e.kind === "arbeit") {
      minutes += workMinutes(e);
      workDays.add(e.workDate);
    } else if (e.kind === "urlaub") urlaub.add(e.workDate);
    else krank.add(e.workDate);
  }
  return { minutes, workDays: workDays.size, urlaub: urlaub.size, krank: krank.size };
}

/** Anzeige-Name der Baustelle eines Eintrags. */
export function placeOf(e: Pick<TimeEntry, "kind" | "job" | "customer" | "otherJob" | "jobId">): string {
  if (e.kind === "urlaub") return "Urlaub";
  if (e.kind === "krank") return "Krank";
  if (e.job) return e.job;
  if (e.otherJob) return e.otherJob;
  return e.jobId ? "Baustelle (nicht mehr freigegeben)" : "–";
}
