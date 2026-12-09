/**
 * TESTDATEN – alle Namen sind frei erfunden.
 * Die Daten liegen nur im Arbeitsspeicher. Beim Neuladen der Seite ist alles
 * wieder wie am Anfang. Hochgeladene, bearbeitete und gelöschte Testdateien
 * sind dann wieder wie vorher.
 */
import { CATEGORIES } from "../config";
import { isImageName } from "../lib/naming";
import type { FileItem, JobDetail } from "../lib/types";
import type { DataSource } from "./source";
import { placeholderPhoto, placeholderPhotoBlob } from "./placeholder";
import { samplePdf } from "./samplePdf";

type MockJob = { name: string; modified: string; folders: Record<string, FileItem[]>; loose: FileItem[] };
type MockCustomer = { name: string; modified: string; jobs: MockJob[]; loose: FileItem[] };

let idCounter = 0;
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();

/** Inhalt der Testdateien: hochgeladene/bearbeitete als Blob, die anderen werden bei Bedarf erzeugt. */
const blobs = new Map<string, Blob>();
const generators = new Map<string, () => Promise<Blob>>();

function file(name: string, age: number, size = 180_000): FileItem {
  const id = `f${++idCounter}`;
  const seed = idCounter;
  const isImage = isImageName(name);
  const caption = `Foto ${name.match(/(\d{3})\.\w+$/)?.[1] ?? seed}`;
  const img = isImage ? placeholderPhoto(seed, caption) : undefined;
  if (isImage) generators.set(id, () => placeholderPhotoBlob(seed, caption));
  else if (/\.pdf$/i.test(name)) generators.set(id, () => samplePdf(name));
  else generators.set(id, async () => new Blob([`Testdatei „${name}" – kein echter Inhalt.`], { type: "text/plain" }));
  return { id, name, size, modified: daysAgo(age), isImage, thumbnailUrl: img, url: img };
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

/** Sucht den Ordner (die Liste), in dem eine Datei liegt. */
function locate(id: string): { list: FileItem[]; index: number; customer: MockCustomer; job?: MockJob } {
  for (const c of customers) {
    let index = c.loose.findIndex((f) => f.id === id);
    if (index >= 0) return { list: c.loose, index, customer: c };
    for (const j of c.jobs) {
      for (const list of [j.loose, ...Object.values(j.folders)]) {
        index = list.findIndex((f) => f.id === id);
        if (index >= 0) return { list, index, customer: c, job: j };
      }
    }
  }
  throw new Error("Die Datei gibt es nicht mehr.");
}

function touch(where: { customer: MockCustomer; job?: MockJob }, iso: string) {
  where.customer.modified = iso;
  if (where.job) where.job.modified = iso;
}

async function simulateTransfer(size: number, onProgress: (f: number) => void) {
  const steps = Math.min(30, Math.max(6, Math.round(size / 300_000)));
  for (let i = 1; i <= steps; i++) {
    await delay(60);
    onProgress(i / steps);
  }
}

/** Legt eine neue Testdatei an (beim Hochladen und beim Speichern einer Kopie). */
function storeNew(list: FileItem[], content: Blob, fileName: string): FileItem {
  const id = `f${++idCounter}`;
  blobs.set(id, content);
  const url = URL.createObjectURL(content);
  const isImage = content.type.startsWith("image/") || isImageName(fileName);
  const item: FileItem = {
    id,
    name: uniqueName(fileName, list),
    size: content.size,
    modified: new Date().toISOString(),
    isImage,
    thumbnailUrl: isImage ? url : undefined,
    url,
  };
  list.push(item);
  return item;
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
    const customer = findCustomer(target.customer);
    const j = findJob(target.customer, target.job);
    const folder = (j.folders[target.categoryId] ??= []);
    const existing = folder.find((x) => sameName(x.name, fileName));
    if (existing && conflict === "replace") return mockSource.replaceFile(existing, f, onProgress);
    // Upload simulieren: Dauer abhängig von der Dateigröße
    await simulateTransfer(f.size, onProgress);
    const item = storeNew(folder, f, fileName);
    touch({ customer, job: j }, item.modified);
    return item;
  },

  async getFileContent(f) {
    await delay(150);
    const stored = blobs.get(f.id);
    if (stored) return stored;
    const gen = generators.get(f.id);
    if (!gen) throw new Error("Für diese Testdatei gibt es keinen Inhalt.");
    const blob = await gen();
    blobs.set(f.id, blob);
    return blob;
  },

  async uploadNextTo(original, content, fileName, onProgress) {
    const where = locate(original.id);
    await simulateTransfer(content.size, onProgress);
    const item = storeNew(where.list, content, fileName);
    touch(where, item.modified);
    return item;
  },

  async replaceFile(f, content, onProgress) {
    const where = locate(f.id);
    await simulateTransfer(content.size, onProgress);
    const old = where.list[where.index];
    if (old.url?.startsWith("blob:")) URL.revokeObjectURL(old.url);
    blobs.set(f.id, content);
    const url = URL.createObjectURL(content);
    const item: FileItem = {
      ...old,
      size: content.size,
      modified: new Date().toISOString(),
      url,
      thumbnailUrl: old.isImage ? url : undefined,
    };
    where.list[where.index] = item;
    touch(where, item.modified);
    return item;
  },

  async deleteFile(f) {
    await delay(300);
    const where = locate(f.id);
    where.list.splice(where.index, 1);
    blobs.delete(f.id);
    generators.delete(f.id);
  },
};
