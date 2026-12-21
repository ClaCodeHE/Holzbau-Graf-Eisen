/**
 * AUSGANG (Offline-Warteschlange) für Mitarbeiter.
 *
 * Ohne Internet werden Fotos, Notizen, Dateien und Stunden hier auf dem Handy
 * gespeichert (IndexedDB) und automatisch gesendet, sobald wieder Internet da ist
 * und die App geöffnet ist. Jeder Eintrag hat eine feste ID: Wird er doppelt
 * gesendet (z. B. Funkloch mitten im Senden), erkennt die Datenbank das.
 */
import { useSyncExternalStore } from "react";

export type OutFile = {
  id: string;
  kind: "file";
  owner: string;
  createdAt: string;
  customer: string;
  job: string;
  categoryId: string;
  fileName: string;
  blob: Blob;
  error?: string;
};
export type OutTime = {
  id: string;
  kind: "time";
  owner: string;
  createdAt: string;
  /** Daten für team.addTime */
  entry: import("../data/team").TimeInput;
  error?: string;
};
export type OutItem = OutFile | OutTime;

const DB = "bga-ausgang";
const STORE = "items";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r ? (r.result as T) : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

// ---- Im Speicher gespiegelte Liste (für die Anzeige) ----
let items: OutItem[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function reload() {
  try {
    items = ((await tx<OutItem[]>("readonly", (s) => s.getAll() as IDBRequest<OutItem[]>)) ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    items = [];
  }
  loaded = true;
  emit();
}

export async function outboxAdd(item: OutItem) {
  await tx("readwrite", (s) => s.put(item));
  await reload();
}
export async function outboxRemove(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  await reload();
}
async function outboxSetError(id: string, error: string) {
  const it = items.find((i) => i.id === id);
  if (!it) return;
  await tx("readwrite", (s) => s.put({ ...it, error }));
  await reload();
}

export function useOutbox(owner: string | undefined): OutItem[] {
  const all = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      if (!loaded) void reload();
      return () => listeners.delete(l);
    },
    () => items,
  );
  return owner ? all.filter((i) => i.owner === owner) : [];
}

export async function outboxCount(owner: string): Promise<number> {
  if (!loaded) await reload();
  return items.filter((i) => i.owner === owner).length;
}

// ---- Senden ----
export type Sender = (item: OutItem) => Promise<void>;
/** Ist der Fehler "kein Internet"? Dann bleibt der Eintrag einfach liegen. */
export type IsOffline = (e: unknown) => boolean;

let flushing: Promise<number> | null = null;

/** Alle wartenden Einträge dieses Benutzers senden. Gibt die Zahl der gesendeten zurück. */
export function outboxFlush(owner: string, send: Sender, isOffline: IsOffline): Promise<number> {
  if (!flushing)
    flushing = (async () => {
      if (!loaded) await reload();
      let sent = 0;
      for (const it of items.filter((i) => i.owner === owner)) {
        try {
          await send(it);
          await outboxRemove(it.id);
          sent++;
        } catch (e) {
          if (isOffline(e)) break; // weiterhin kein Internet: später nochmal
          await outboxSetError(it.id, e instanceof Error ? e.message : String(e));
        }
      }
      return sent;
    })().finally(() => (flushing = null));
  return flushing;
}
