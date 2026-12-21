/**
 * Excel-Export der Stunden eines Monats. Wird erst beim Antippen von „Excel“
 * geladen, damit die App selbst klein und schnell bleibt.
 */
import writeXlsxFile, { type Row } from "write-excel-file/browser";
import type { SharedJob, TimeEntry } from "../data/team";
import { decimalHours, fmtDay, MONTHS, placeOf, summarize, workMinutes } from "./time";

const head = (value: string) => ({ value, fontWeight: "bold" as const, backgroundColor: "#F3E3D3" });

export async function exportMonth(year: number, month0: number, entries: TimeEntry[], nameOf: (email: string) => string, jobs: SharedJob[]) {
  const people = [...new Set(entries.map((e) => e.userEmail))].sort((a, b) => nameOf(a).localeCompare(nameOf(b), "de"));
  const jobName = (e: TimeEntry) => e.job ?? jobs.find((j) => j.id === e.jobId)?.job ?? null;
  const customerName = (e: TimeEntry) => e.customer ?? jobs.find((j) => j.id === e.jobId)?.customer ?? "";

  const overview: Row[] = [
    [{ value: `Stunden ${MONTHS[month0]} ${year}`, fontWeight: "bold", fontSize: 14 }],
    [],
    [head("Mitarbeiter"), head("Arbeitstage"), head("Stunden"), head("Urlaubstage"), head("Krankheitstage")],
    ...people.map((p): Row => {
      const s = summarize(entries.filter((e) => e.userEmail === p));
      return [nameOf(p), s.workDays, { value: decimalHours(s.minutes), format: "0.00" }, s.urlaub, s.krank];
    }),
  ];

  const sorted = [...entries].sort((a, b) =>
    (nameOf(a.userEmail) + a.workDate + (a.start ?? "")).localeCompare(nameOf(b.userEmail) + b.workDate + (b.start ?? ""), "de"),
  );
  const details: Row[] = [
    [head("Mitarbeiter"), head("Datum"), head("Tag"), head("Art"), head("Baustelle"), head("Kunde"), head("Beginn"), head("Ende"), head("Pause (Min.)"), head("Stunden"), head("Notiz")],
    ...sorted.map((e): Row => {
      const [y, m, d] = e.workDate.split("-").map(Number);
      return [
        nameOf(e.userEmail),
        { value: new Date(Date.UTC(y, m - 1, d)), format: "dd.mm.yyyy" },
        fmtDay(e.workDate).slice(0, 2),
        e.kind === "arbeit" ? "Arbeit" : e.kind === "urlaub" ? "Urlaub" : "Krank",
        e.kind === "arbeit" ? placeOf({ ...e, job: jobName(e) }) : "",
        e.kind === "arbeit" ? customerName(e) : "",
        e.start ?? "",
        e.end ?? "",
        e.kind === "arbeit" ? e.pauseMinutes : null,
        e.kind === "arbeit" ? { value: decimalHours(workMinutes(e)), format: "0.00" } : null,
        e.note,
      ];
    }),
  ];

  const fileName = `${year}-${String(month0 + 1).padStart(2, "0")} Stunden.xlsx`;
  const blob = await writeXlsxFile([
    { data: overview, sheet: "Übersicht", columns: [{ width: 26 }, { width: 12 }, { width: 10 }, { width: 12 }, { width: 14 }] },
    {
      data: details,
      sheet: "Alle Einträge",
      stickyRowsCount: 1,
      columns: [{ width: 22 }, { width: 11 }, { width: 5 }, { width: 8 }, { width: 28 }, { width: 22 }, { width: 7 }, { width: 7 }, { width: 11 }, { width: 8 }, { width: 30 }],
    },
  ]).toBlob();

  const file = new File([blob], fileName, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  // iPhone: Teilen-Menü (Speichern in Dateien/OneDrive, Mail …). Sonst normal herunterladen.
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: fileName });
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
