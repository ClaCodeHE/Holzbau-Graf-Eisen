/** Merkt sich zuletzt benutzte Aufträge im Browser (localStorage). */
import type { JobRef } from "./types";

const RECENT_KEY = "baustelle.recentJobs";
const LAST_UPLOAD_KEY = "baustelle.lastUpload";

type Stored = JobRef & { at: number };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Speicher nicht verfügbar (z. B. privater Modus) – dann ohne Merken */
  }
}

function same(a: JobRef, b: JobRef) {
  return a.customer === b.customer && a.job === b.job;
}

export function getRecentJobs(): Stored[] {
  return read<Stored[]>(RECENT_KEY, []);
}

export function touchRecentJob(ref: JobRef) {
  const list = getRecentJobs().filter((r) => !same(r, ref));
  list.unshift({ customer: ref.customer, job: ref.job, at: Date.now() });
  write(RECENT_KEY, list.slice(0, 12));
}

export function getLastUpload(): (JobRef & { categoryId: string }) | null {
  return read(LAST_UPLOAD_KEY, null);
}

export function setLastUpload(target: JobRef & { categoryId: string }) {
  write(LAST_UPLOAD_KEY, target);
  touchRecentJob(target);
}
