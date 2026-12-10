/**
 * TESTDATEN – alle Namen sind frei erfunden.
 * Die Daten liegen nur im Arbeitsspeicher. Beim Neuladen der Seite ist alles
 * wieder wie am Anfang. Hochgeladene Testdateien gehen dabei verloren.
 */
import { CATEGORIES } from "../config";
import { isImageName } from "../lib/naming";
import type { FileItem, FolderRef, JobDetail } from "../lib/types";
import type { DataSource } from "./source";
import { placeholderPhoto } from "./placeholder";

type MockJob = { name: string; modified: string; folders: Record<string, FileItem[]>; loose: FileItem[] };
type MockCustomer = { name: string; modified: string; jobs: MockJob[]; loose: FileItem[] };

let idCounter = 0;
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();

function file(name: string, age: number, size = 180_000): FileItem {
  const id = `f${++idCounter}`;
  const isImage = isImageName(name);
  const img = isImage ? placeholderPhoto(idCounter, `Foto ${name.match(/(\d{3})\.\w+$/)?.[1] ?? idCounter}`) : undefined;
  // folder wird unten beim Aufbau der Testdaten gesetzt
  return { id, name, size, modified: daysAgo(age), isImage, thumbnailUrl: img, url: img, folder: { customer: "" } };
}

function photos(day: string, job: string, count: number, age: number): FileItem[] {
  return Array.from({ length: count }, (_, i) =>
    file(`${day}_${job}_${String(i + 1).padStart(3, "0")}.jpg`, age, 2_400_000 + i * 90_000),
  );
}

function job(name: string, age: number, content: Partial<Record<string, FileItem[]>> = {}, loose: FileItem[] = []): MockJob {
  const folders: Record<string, FileItem[]> = {};
  for (const c of CATEGORIES) folders[c.id] = content[c.id] ?? [];
  return { name, modified: daysAgo(age), folders, loose };
}

const customers: MockCustomer[] = [
  {
    name: "Familie Mustermann",
    modified: daysAgo(1),
    loose: [file("Anfrage Dachsanierung.pdf", 120, 95_000), file("IMG_4711.JPG", 118, 3_100_000)],
    jobs: [
      job("Musterstraße 5", 1, {
        bilder: photos("2026-11-30", "Musterstraße-5", 7, 8),
        rechnungen: [file("2026-11-28_Abschlagsrechnung 1.pdf", 10, 120_000)],
        angebote: [file("2026-10-02_Angebot Dachstuhl.pdf", 67, 210_000)],
        plaene: [file("2026-10-15_Statik Dachstuhl.pdf", 54, 1_800_000)],
        emails: [file("2026-11-02_Terminabsprache Zimmerer.eml", 36, 24_000)],
      }),
      job("Gartenweg 12 – Carport", 40, {
        bilder: photos("2026-10-29", "Gartenweg-12-Carport", 3, 40),
        angebote: [file("2026-10-20_Angebot Carport.pdf", 49, 160_000)],
      }),
    ],
  },
  {
    name: "Erika Musterfrau",
    modified: daysAgo(3),
    loose: [],
    jobs: [
      job("Lindenallee 3", 3, {
        bilder: photos("2026-12-05", "Lindenallee-3", 4, 3),
        plaene: [file("2026-11-20_Grundriss Terrasse.pdf", 18, 700_000)],
      }, [file("Notizen Aufmaß.txt", 20, 2_000)]),
    ],
  },
  {
    // Typischer Fall heute: alles ungegliedert im Kundenordner, noch kein Auftrag
    name: "Beispiel GmbH",
    modified: daysAgo(15),
    loose: [
      file("Angebot_Hallendach.pdf", 90, 230_000),
      file("Rechnung_2026_041.pdf", 60, 110_000),
      file("IMG_2201.JPG", 75, 2_900_000),
      file("IMG_2202.JPG", 75, 3_050_000),
      file("IMG_2203.JPG", 75, 2_800_000),
      file("AW Termin Montage.msg", 15, 48_000),
    ],
    jobs: [],
  },
  { name: "Gemeinde Musterdorf (Test)", modified: daysAgo(30), loose: [], jobs: [job("Kindergarten Anbau", 30)] },
  { name: "Max Beispiel", modified: daysAgo(200), loose: [], jobs: [] },
  { name: "Anna Probe", modified: daysAgo(80), loose: [file("Skizze Gartenhaus.jpg", 80, 1_200_000)], jobs: [] },
  {
    name: "Peter Platzhalter",
    modified: daysAgo(12),
    loose: [],
    jobs: [job("Am Bach 7 – Balkon", 12, { bilder: photos("2026-11-26", "Am-Bach-7-Balkon", 2, 12) }), job("Am Bach 7 – Vordach", 100)],
  },
  { name: "Testkunde Holzfreunde e.V.", modified: daysAgo(55), loose: [file("Vereinsheim Anfrage.pdf", 55, 80_000)], jobs: [] },
  { name: "Zimmerei-Demo Schmidt", modified: daysAgo(150), loose: [], jobs: [job("Scheune Feldweg", 150)] },
];

// Jeder Datei ihren Ordner mitgeben
for (const c of customers) {
  for (const f of c.loose) f.folder = { customer: c.name };
  for (const j of c.jobs) {
    for (const f of j.loose) f.folder = { customer: c.name, job: j.name };
    for (const [categoryId, files] of Object.entries(j.folders))
      for (const f of files) f.folder = { customer: c.name, job: j.name, categoryId };
  }
}

/** Die Dateiliste eines Ordners (zum Ändern). */
function folderFiles(ref: FolderRef): FileItem[] {
  const c = findCustomer(ref.customer);
  if (!ref.job) return c.loose;
  const j = findJob(ref.customer, ref.job);
  if (!ref.categoryId) return j.loose;
  return (j.folders[ref.categoryId] ??= []);
}

/** Upload simulieren: Dauer abhängig von der Dateigröße. */
async function fakeTransfer(size: number, onProgress: (p: number) => void) {
  const steps = Math.min(30, Math.max(6, Math.round(size / 300_000)));
  for (let i = 1; i <= steps; i++) {
    await delay(60);
    onProgress(i / steps);
  }
}

function touch(ref: FolderRef, when: string) {
  const c = findCustomer(ref.customer);
  c.modified = when;
  if (ref.job) findJob(ref.customer, ref.job).modified = when;
}

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const sameName = (a: string, b: string) => a.toLocaleLowerCase("de") === b.toLocaleLowerCase("de");

function findCustomer(name: string): MockCustomer {
  const c = customers.find((x) => x.name === name);
  if (!c) throw new Error(`Kunde „${name}" nicht gefunden.`);
  return c;
}
function findJob(customer: string, jobName: string): MockJob {
  const j = findCustomer(customer).jobs.find((x) => x.name === jobName);
  if (!j) throw new Error(`Auftrag „${jobName}" nicht gefunden.`);
  return j;
}

/** Wie OneDrive mit conflictBehavior "rename": "Name.jpg" → "Name 1.jpg". */
function uniqueName(name: string, existing: FileItem[]): string {
  if (!existing.some((f) => sameName(f.name, name))) return name;
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 1; ; i++) {
    const candidate = `${base} ${i}${ext}`;
    if (!existing.some((f) => sameName(f.name, candidate))) return candidate;
  }
}

/** Ersetzt den Inhalt einer Datei; Name und Ort bleiben gleich. */
function replaceContent(item: FileItem, f: File): FileItem {
  const url = URL.createObjectURL(f);
  item.size = f.size;
  item.modified = new Date().toISOString();
  item.url = url;
  if (item.isImage) item.thumbnailUrl = url;
  touch(item.folder, item.modified);
  return { ...item };
}

export const mockSource: DataSource = {
  label: "Testdaten",

  async listCustomers() {
    await delay();
    return customers.map((c) => ({ name: c.name, modified: c.modified }));
  },

  async getCustomer(name) {
    await delay();
    const c = findCustomer(name);
    return {
      name: c.name,
      jobs: c.jobs.map((j) => ({ name: j.name, modified: j.modified })),
      looseFiles: [...c.loose],
    };
  },

  async getJob(customer, jobName): Promise<JobDetail> {
    await delay();
    const c = findCustomer(customer);
    const j = findJob(customer, jobName);
    const counts: Record<string, number> = {};
    for (const cat of CATEGORIES) counts[cat.id] = j.folders[cat.id]?.length ?? 0;
    return { customer, name: j.name, counts, looseFiles: [...j.loose], customerLooseFiles: [...c.loose] };
  },

  async listCategoryFiles(customer, jobName, categoryId) {
    await delay();
    return [...(findJob(customer, jobName).folders[categoryId] ?? [])];
  },

  async createCustomer(name) {
    await delay(400);
    if (customers.some((c) => sameName(c.name, name))) throw new Error("Diesen Kunden gibt es schon.");
    customers.push({ name, modified: new Date().toISOString(), loose: [], jobs: [] });
  },

  async createJob(customer, jobName) {
    await delay(400);
    const c = findCustomer(customer);
    if (c.jobs.some((j) => sameName(j.name, jobName))) throw new Error("Diesen Auftrag gibt es schon.");
    c.jobs.push(job(jobName, 0));
    c.modified = new Date().toISOString();
  },

  async uploadFile(target, f, fileName, onProgress, conflict = "rename") {
    const ref: FolderRef = { customer: target.customer, job: target.job, categoryId: target.categoryId };
    const folder = folderFiles(ref);
    await fakeTransfer(f.size, onProgress);
    const existing = folder.find((x) => sameName(x.name, fileName));
    if (existing && conflict === "replace") return replaceContent(existing, f);
    const url = URL.createObjectURL(f);
    const isImage = f.type.startsWith("image/") || isImageName(fileName);
    const item: FileItem = {
      id: `f${++idCounter}`,
      name: uniqueName(fileName, folder),
      size: f.size,
      modified: new Date().toISOString(),
      isImage,
      thumbnailUrl: isImage ? url : undefined,
      url,
      folder: ref,
    };
    folder.push(item);
    touch(ref, item.modified);
    return item;
  },

  async uploadNewVersion(existing, f, mode, onProgress) {
    const folder = folderFiles(existing.folder);
    const current = folder.find((x) => x.id === existing.id);
    if (!current) throw new Error("Die ursprüngliche Datei wurde nicht gefunden.");
    await fakeTransfer(f.size, onProgress);
    if (mode === "replace") return replaceContent(current, f);
    const url = URL.createObjectURL(f);
    const item: FileItem = {
      ...current,
      id: `f${++idCounter}`,
      name: uniqueName(current.name, folder),
      size: f.size,
      modified: new Date().toISOString(),
      thumbnailUrl: current.isImage ? url : undefined,
      url,
    };
    folder.push(item);
    touch(current.folder, item.modified);
    return item;
  },
};
