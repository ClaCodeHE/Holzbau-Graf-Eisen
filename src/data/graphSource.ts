/**
 * Echte Daten aus OneDrive über Microsoft Graph.
 * Alle Pfade liegen unterhalb des Basisordners (VITE_ONEDRIVE_BASE_FOLDER).
 *
 * Sicherheitsregeln (wie in source.ts beschrieben):
 * - Nie verschieben.
 * - Hochladen mit gleichem Namen: OneDrive benennt um ("rename"),
 *   ersetzt wird nur bei ausdrücklicher Wahl ("replace", alte Fassung bleibt im Versionsverlauf).
 * - Löschen nur einzelner Dateien nach Rückfrage (landet im OneDrive-Papierkorb).
 */
import { BUILD_TIME, CATEGORIES, getCategory } from "../config";
import { getToken } from "../lib/auth";
import { isImageName } from "../lib/naming";
import type { Customer, CustomerDetail, FileItem, JobDetail, UploadTarget } from "../lib/types";
import type { ConflictMode, DataSource, Progress } from "./source";

const GRAPH = "https://graph.microsoft.com/v1.0";

export const BASE_FOLDER = ((import.meta.env.VITE_ONEDRIVE_BASE_FOLDER as string | undefined) ?? "").trim().replace(/^\/+|\/+$/g, "");

/** Größe der Teilstücke beim Hochladen (muss ein Vielfaches von 320 KiB sein). */
const CHUNK = 10 * 327_680;

type DriveItem = {
  id: string;
  name: string;
  size?: number;
  lastModifiedDateTime: string;
  webUrl?: string;
  folder?: { childCount: number };
  file?: { mimeType?: string };
  image?: object;
  photo?: object;
  parentReference?: { id?: string };
  thumbnails?: { medium?: { url: string }; large?: { url: string } }[];
  "@microsoft.graph.downloadUrl"?: string;
};

class GraphError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

function friendly(status: number, msg: string): string {
  if (status === 401) return "Die Anmeldung ist abgelaufen. Bitte neu anmelden.";
  if (status === 403) return "Keine Berechtigung für diesen Ordner.";
  if (status === 404) return "Ordner oder Datei nicht gefunden.";
  if (status === 409) return "Gibt es schon.";
  if (status === 429 || status === 503) return "OneDrive ist gerade ausgelastet. Bitte gleich nochmal versuchen.";
  if (status === 507) return "Der OneDrive-Speicher ist voll.";
  return msg || `Fehler von OneDrive (${status}).`;
}

async function graph<T = unknown>(path: string, init: RequestInit = {}, attempt = 0): Promise<T> {
  const token = await getToken();
  let res: Response;
  try {
    res = await fetch(path.startsWith("http") ? path : GRAPH + path, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(init.body && typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...init.headers },
    });
  } catch {
    throw new Error("Keine Verbindung. Bitte Internet prüfen.");
  }
  if ((res.status === 429 || res.status === 503) && attempt < 3) {
    const wait = Number(res.headers.get("Retry-After") ?? 2) * 1000;
    await new Promise((r) => setTimeout(r, Math.min(wait, 10_000)));
    return graph<T>(path, init, attempt + 1);
  }
  if (!res.ok) {
    let msg = "";
    try {
      msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? "";
    } catch {
      /* egal */
    }
    throw new GraphError(friendly(res.status, msg), res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Pfad unterhalb des Basisordners für die Graph-Adresse, jeder Teil einzeln kodiert. */
function itemPath(parts: string[]): string {
  if (!BASE_FOLDER) throw new Error("Der Basisordner ist nicht eingestellt (VITE_ONEDRIVE_BASE_FOLDER).");
  const all = [...BASE_FOLDER.split("/"), ...parts].filter(Boolean);
  return `/me/drive/root:/${all.map(encodeURIComponent).join("/")}:`;
}

async function children(parts: string[]): Promise<DriveItem[]> {
  const out: DriveItem[] = [];
  let url: string | undefined = `${itemPath(parts)}/children?$top=200&$expand=thumbnails`;
  while (url) {
    const page: { value: DriveItem[]; "@odata.nextLink"?: string } = await graph(url);
    out.push(...page.value);
    url = page["@odata.nextLink"];
  }
  return out;
}

function toFile(i: DriveItem): FileItem {
  const isImage = !!(i.image || i.photo) || isImageName(i.name);
  const t = i.thumbnails?.[0];
  return {
    id: i.id,
    name: i.name,
    size: i.size ?? 0,
    modified: i.lastModifiedDateTime,
    isImage,
    thumbnailUrl: isImage ? t?.medium?.url : undefined,
    // Bilder: großes Vorschaubild für die Ansicht; andere Dateien öffnen sich in OneDrive
    url: isImage ? (t?.large?.url ?? i.webUrl) : i.webUrl,
  };
}

const files = (items: DriveItem[]) => items.filter((i) => i.file).map(toFile);
const folders = (items: DriveItem[]) => items.filter((i) => i.folder);

async function getItem(id: string): Promise<DriveItem> {
  return graph<DriveItem>(`/me/drive/items/${id}?$select=id,name,parentReference`);
}

/** Ordner anlegen; gibt es ihn schon, ist das auch in Ordnung (nie überschreiben). */
async function createFolder(parentParts: string[], name: string, mustBeNew: boolean): Promise<void> {
  try {
    await graph(`${itemPath(parentParts)}/children`, {
      method: "POST",
      body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }),
    });
  } catch (e) {
    if (e instanceof GraphError && e.status === 409) {
      if (mustBeNew) throw new Error(`„${name}" gibt es schon.`);
      return;
    }
    throw e;
  }
}

/** ID eines Ordners; fehlt er, wird er angelegt. */
async function ensureFolder(parts: string[]): Promise<string> {
  try {
    return (await graph<DriveItem>(`${itemPath(parts)}?$select=id`)).id;
  } catch (e) {
    if (!(e instanceof GraphError && e.status === 404)) throw e;
  }
  await createFolder(parts.slice(0, -1), parts[parts.length - 1], false);
  return (await graph<DriveItem>(`${itemPath(parts)}?$select=id`)).id;
}

function putChunk(url: string, body: Blob, start: number, total: number, onProgress: Progress): Promise<{ status: number; json: unknown }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Range", `bytes ${start}-${start + body.size - 1}/${total}`);
    xhr.upload.onprogress = (e) => onProgress(Math.min(1, (start + e.loaded) / total));
    xhr.onload = () => {
      let json: unknown = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        /* leer */
      }
      resolve({ status: xhr.status, json });
    };
    xhr.onerror = () => reject(new Error("Verbindung beim Hochladen abgebrochen. Bitte nochmal versuchen."));
    xhr.send(body);
  });
}

/** Lädt in einen Ordner hoch (in Teilstücken, damit auch große Dateien im Mobilfunknetz klappen). */
async function uploadTo(folderId: string, name: string, content: Blob, conflict: ConflictMode, onProgress: Progress): Promise<FileItem> {
  const target = `/me/drive/items/${folderId}:/${encodeURIComponent(name)}:`;
  if (content.size === 0) {
    const item = await graph<DriveItem>(`${target}/content?@microsoft.graph.conflictBehavior=${conflict}`, { method: "PUT", body: content });
    onProgress(1);
    return toFile(item);
  }
  const session = await graph<{ uploadUrl: string }>(`${target}/createUploadSession`, {
    method: "POST",
    body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": conflict } }),
  });
  let start = 0;
  for (;;) {
    const part = content.slice(start, start + CHUNK);
    const r = await putChunk(session.uploadUrl, part, start, content.size, onProgress);
    if (r.status === 200 || r.status === 201) {
      onProgress(1);
      return toFile(r.json as DriveItem);
    }
    if (r.status !== 202) {
      const msg = (r.json as { error?: { message?: string } } | null)?.error?.message ?? "";
      throw new Error(friendly(r.status, msg));
    }
    start += part.size;
  }
}

function folderOf(categoryId: string): string {
  const c = getCategory(categoryId);
  if (!c) throw new Error("Unbekannte Kategorie.");
  return c.folder;
}

/** Hilfe, wenn der Basisordner fehlt: zeigt, welche Ordner es in "Eigene Dateien" gibt. */
async function missingBaseMessage(): Promise<string> {
  let msg = `Der Ordner „${BASE_FOLDER}" wurde in deinem OneDrive nicht gefunden.`;
  try {
    const me = await graph<{ userPrincipalName?: string; mail?: string }>("/me?$select=userPrincipalName,mail");
    const who = me.mail || me.userPrincipalName;
    if (who) msg += ` Angemeldet als: ${who}.`;
  } catch {
    /* egal */
  }
  try {
    const root = await graph<{ value: DriveItem[] }>("/me/drive/root/children?$top=200&$select=name,folder");
    const names = root.value.filter((i) => i.folder).map((i) => `„${i.name}"`);
    msg += names.length ? ` Ordner direkt in „Eigene Dateien": ${names.join(", ")}.` : ` In „Eigene Dateien" gibt es keine Ordner.`;
  } catch {
    /* egal */
  }
  return `${msg} (App-Version vom ${BUILD_TIME})`;
}

const same = (a: string, b: string) => a.toLocaleLowerCase("de") === b.toLocaleLowerCase("de");

export const graphSource: DataSource = {
  label: "OneDrive",

  async listCustomers(): Promise<Customer[]> {
    try {
      return folders(await children([])).map((f) => ({ name: f.name, modified: f.lastModifiedDateTime }));
    } catch (e) {
      if (e instanceof GraphError && e.status === 404) throw new Error(await missingBaseMessage());
      throw e;
    }
  },

  async getCustomer(customer: string): Promise<CustomerDetail> {
    const items = await children([customer]);
    return {
      name: customer,
      jobs: folders(items).map((f) => ({ name: f.name, modified: f.lastModifiedDateTime })),
      looseFiles: files(items),
    };
  },

  async getJob(customer: string, job: string): Promise<JobDetail> {
    const [items, customerItems] = await Promise.all([children([customer, job]), children([customer])]);
    const counts: Record<string, number> = {};
    for (const c of CATEGORIES) counts[c.id] = folders(items).find((f) => same(f.name, c.folder))?.folder?.childCount ?? 0;
    return { customer, name: job, counts, looseFiles: files(items), customerLooseFiles: files(customerItems) };
  },

  async listCategoryFiles(customer: string, job: string, categoryId: string): Promise<FileItem[]> {
    try {
      return files(await children([customer, job, folderOf(categoryId)]));
    } catch (e) {
      // Kategorie-Ordner gibt es (noch) nicht: dann ist er eben leer
      if (e instanceof GraphError && e.status === 404) return [];
      throw e;
    }
  },

  async createCustomer(name: string): Promise<void> {
    await createFolder([], name, true);
  },

  async createJob(customer: string, job: string): Promise<void> {
    await createFolder([customer], job, true);
    for (const c of CATEGORIES) await createFolder([customer, job], c.folder, false);
  },

  async uploadFile(target: UploadTarget, file: File, fileName: string, onProgress: Progress, conflict: ConflictMode = "rename"): Promise<FileItem> {
    const folderId = await ensureFolder([target.customer, target.job, folderOf(target.categoryId)]);
    return uploadTo(folderId, fileName, file, conflict, onProgress);
  },

  async getFileContent(file: FileItem): Promise<Blob> {
    const info = await graph<DriveItem>(`/me/drive/items/${file.id}?$select=id,@microsoft.graph.downloadUrl`);
    const url = info["@microsoft.graph.downloadUrl"];
    if (!url) throw new Error("Datei kann nicht geladen werden.");
    const res = await fetch(url);
    if (!res.ok) throw new Error(friendly(res.status, ""));
    return res.blob();
  },

  async uploadNextTo(original: FileItem, content: Blob, fileName: string, onProgress: Progress): Promise<FileItem> {
    const info = await getItem(original.id);
    if (!info.parentReference?.id) throw new Error("Ordner der Datei nicht gefunden.");
    return uploadTo(info.parentReference.id, fileName, content, "rename", onProgress);
  },

  async replaceFile(file: FileItem, content: Blob, onProgress: Progress): Promise<FileItem> {
    const info = await getItem(file.id);
    if (!info.parentReference?.id) throw new Error("Ordner der Datei nicht gefunden.");
    return uploadTo(info.parentReference.id, info.name, content, "replace", onProgress);
  },

  async deleteFile(file: FileItem): Promise<void> {
    await graph(`/me/drive/items/${file.id}`, { method: "DELETE" });
  },
};
