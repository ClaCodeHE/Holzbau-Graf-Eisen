/**
 * MITARBEITER-BEREICH: Anmeldung (Code + Passwort), Rollen, Team, Baustellen-Freigabe.
 *
 * Echte Daten liegen in Supabase (VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY).
 * Mit VITE_SUPABASE_URL=mock läuft alles mit Testdaten im Browser (zum Ausprobieren).
 * Welche Daten jemand sehen darf, entscheidet die Datenbank (Row Level Security),
 * nicht die App.
 */
import { useSyncExternalStore } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type Role = "chef" | "mitarbeiter";
export type Me = { email: string; name: string; role: Role };
export type StaffMember = {
  email: string;
  name: string;
  role: Role;
  active: boolean;
  hasAccount: boolean;
  /** Bis wann der offene Einladungscode gilt (ISO), sonst null. */
  inviteExpires: string | null;
};
export type SharedJob = { id: string; customer: string; job: string; visible: boolean; done: boolean };

/** Eine Datei im Briefkasten (von Mitarbeitern gesendet, wartet aufs Einsortieren). */
export type InboxItem = {
  id: string;
  userEmail: string;
  customer: string | null;
  job: string | null;
  category: string;
  fileName: string;
  contentType: string;
  size: number;
  status: "neu" | "in_arbeit" | "erledigt";
  createdAt: string;
  doneAt: string | null;
  claimedAt: string | null;
  onedriveName: string | null;
  error: string | null;
  storagePath: string;
};

export type SendArgs = {
  /** Feste ID (vom Handy erzeugt), damit doppeltes Senden erkannt wird. */
  id: string;
  customer: string;
  job: string;
  categoryId: string;
  file: Blob;
  fileName: string;
  onProgress: (f: number) => void;
};

// ---- Zeiterfassung ----
export type TimeKind = "arbeit" | "urlaub" | "krank";
/** Ein Eintrag, wie ihn die App speichert. Zeiten als "HH:MM", Datum als "JJJJ-MM-TT". */
export type TimeInput = {
  id: string;
  workDate: string;
  kind: TimeKind;
  jobId: string | null;
  otherJob: string | null;
  start: string | null;
  end: string | null;
  pauseMinutes: number;
  note: string;
};
export type TimeEntry = TimeInput & { userEmail: string; customer: string | null; job: string | null };

export interface TeamSource {
  mock: boolean;
  /** Angemeldete Person (oder null). Wirft, wenn der Zugang gesperrt ist. */
  me(): Promise<Me | null>;
  signIn(email: string, password: string): Promise<Me>;
  register(email: string, code: string, password: string): Promise<Me>;
  signOut(): Promise<void>;
  staff(): Promise<StaffMember[]>;
  /** Einladen (neu) oder neuen Code ausstellen. Gibt den Code zurück. */
  invite(email: string, name?: string): Promise<string>;
  /** Zugang zurücksetzen (Passwort vergessen / neues Handy). Gibt einen neuen Code zurück. */
  resetAccess(email: string): Promise<string>;
  setActive(email: string, active: boolean): Promise<void>;
  /** Mitarbeiter: freigegebene offene Baustellen. Chef: alle eingetragenen. */
  jobs(): Promise<SharedJob[]>;
  setJobVisible(customer: string, job: string, visible: boolean): Promise<void>;

  // ---- Briefkasten ----
  /** Mitarbeiter (und Chef): Datei für eine Baustelle in den Briefkasten legen. */
  send(args: SendArgs): Promise<InboxItem>;
  /** Mitarbeiter: zuletzt gesendete eigene Dateien. */
  mySent(): Promise<InboxItem[]>;
  /** Chef: Dateien, die einsortiert werden müssen. */
  pending(): Promise<InboxItem[]>;
  /** Chef: alles, was noch nicht einsortiert ist (auch gerade in Arbeit) – für die Anzeige. */
  waiting(): Promise<InboxItem[]>;
  /** Chef: Datei zum Einsortieren reservieren (damit nicht zwei Geräte dieselbe nehmen). */
  claim(item: InboxItem): Promise<boolean>;
  download(item: InboxItem): Promise<Blob>;
  /** Chef: eingeordnet → als erledigt markieren und aus dem Briefkasten löschen. */
  finish(item: InboxItem, onedriveName: string): Promise<void>;
  /** Chef: Einsortieren fehlgeschlagen → später nochmal. */
  release(item: InboxItem, error: string): Promise<void>;
  /** Chef: zuletzt eingegangene Dateien. */
  recent(): Promise<InboxItem[]>;

  // ---- Zeiterfassung ----
  /** Einträge im Zeitraum (Mitarbeiter: eigene, Chef: alle). Datum "JJJJ-MM-TT". */
  times(from: string, to: string): Promise<TimeEntry[]>;
  /** Neuer Eintrag. Doppelt gesendet (gleiche ID) zählt als erfolgreich. */
  addTime(input: TimeInput): Promise<void>;
  updateTime(input: TimeInput): Promise<void>;
  deleteTime(id: string): Promise<void>;
}

// Nur die Grundadresse (https://xyz.supabase.co): Schrägstrich oder "/rest/v1" am Ende abschneiden
const URL_ = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "")
  .trim()
  .replace(/^["']|["']$/g, "")
  .replace(/\/+$/, "")
  .replace(/\/rest\/v1$/i, "");
const KEY = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? "").trim().replace(/^["']|["']$/g, "");
const IS_MOCK = URL_.toLowerCase() === "mock";

/** Ist der Mitarbeiter-Bereich eingerichtet? */
export const teamConfigured = IS_MOCK || (/^https:\/\//.test(URL_) && KEY.length > 0);

export const normEmail = (e: string) => e.trim().toLowerCase();
export const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const MIN_PASSWORD = 8;

// ---------------------------------------------------------------------------
// Fehlermeldungen verständlich machen
// ---------------------------------------------------------------------------
const OFFLINE = "Keine Verbindung zum Server. Bitte Internet prüfen und nochmal versuchen.";
/** Ohne Netz (Flugmodus, Funkloch) sofort abbrechen statt lange zu warten. */
function requireOnline() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error(OFFLINE);
}
/** Ist der Fehler "kein Internet"? (Dann kann man es später nochmal versuchen.) */
export const isOfflineError = (e: unknown) => e instanceof Error && e.message === OFFLINE;

function isNetwork(e: unknown) {
  // Supabase meldet Verbindungsfehler als einfaches Objekt { message: "TypeError: Load failed" }
  const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e);
  return e instanceof TypeError || (e instanceof DOMException && e.name === "AbortError") || /fetch|network|load failed|abort|timed out/i.test(m);
}

export function friendlyTeamError(e: unknown): string {
  const err = e as { code?: string; status?: number; message?: string; name?: string };
  const code = err?.code ?? "";
  const msg = err?.message ?? String(e);
  if (isNetwork(e) || err?.name === "AuthRetryableFetchError") return OFFLINE;
  if (code === "invalid_credentials" || /invalid login credentials/i.test(msg)) return "E-Mail oder Passwort ist falsch.";
  if (code === "user_already_exists" || /already registered/i.test(msg))
    return "Für diese E-Mail-Adresse gibt es schon einen Zugang. Bitte oben „Anmelden“ wählen.";
  if (code === "weak_password" || /password should/i.test(msg)) return `Das Passwort ist zu kurz (mindestens ${MIN_PASSWORD} Zeichen).`;
  if (code === "email_not_confirmed") return "In Supabase ist „Confirm email“ noch eingeschaltet – bitte ausschalten.";
  if (code === "signup_disabled") return "In Supabase ist „Allow new users to sign up“ ausgeschaltet – bitte einschalten.";
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || err?.status === 429)
    return "Zu viele Versuche. Bitte in ein paar Minuten nochmal.";
  if (code === "unexpected_failure" || /database error saving new user/i.test(msg))
    return "E-Mail-Adresse oder Einladungscode stimmt nicht – oder der Code ist abgelaufen. Bitte beim Chef einen neuen Code holen.";
  if (code === "PGRST202" || code === "PGRST204" || /could not find the (function|.* column)/i.test(msg))
    return "Die Datenbank ist noch nicht ganz eingerichtet (Nachtrag im SQL Editor fehlt).";
  if (/time_entries_one_absence_per_day/.test(msg)) return "Für diesen Tag ist schon Urlaub oder Krank eingetragen.";
  if (/time_entries_kind_check/.test(msg)) return "Eintrag ungültig: Ende muss nach Beginn liegen und die Pause kürzer als die Arbeitszeit sein.";
  if (code === "42501" || /row-level security/i.test(msg))
    return "Das ist nicht erlaubt (z. B. Tag liegt mehr als 14 Tage zurück oder Baustelle nicht freigegeben).";
  // Meldungen aus unseren Datenbank-Funktionen sind schon deutsch
  return msg;
}

/** Wirft eine verständliche Fehlermeldung. */
function fail(e: unknown): never {
  throw new Error(friendlyTeamError(e));
}

// ---------------------------------------------------------------------------
// Merken, wer angemeldet ist (für alle Bildschirme)
// ---------------------------------------------------------------------------
const CACHE_KEY = "bga.team.me";
let current: Me | null = null;
const listeners = new Set<() => void>();

export function setTeamMe(me: Me | null) {
  current = me;
  try {
    if (me) localStorage.setItem(CACHE_KEY, JSON.stringify(me));
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    /* privater Modus */
  }
  listeners.forEach((l) => l());
}
export const getTeamMe = () => current;
export function useTeamMe(): Me | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
function cachedMe(): Me | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}

const BLOCKED = "Dein Zugang ist gesperrt oder wurde entfernt. Bitte beim Chef melden.";

/**
 * Ohne Internet die zuletzt geladenen Daten zeigen (Baustellen, eigene Stunden …).
 * Gespeichert pro angemeldeter Person.
 */
async function withCache<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const k = `bga.cache.${current?.email ?? "?"}.${key}`;
  try {
    requireOnline();
    const v = await fn();
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* Speicher voll: egal */
    }
    return v;
  } catch (e) {
    if (isOfflineError(e)) {
      const raw = localStorage.getItem(k);
      if (raw) return JSON.parse(raw) as T;
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Echte Daten: Supabase
// ---------------------------------------------------------------------------
let client: SupabaseClient | null = null;
function sb(): SupabaseClient {
  if (!client)
    client = createClient(URL_, KEY, {
      auth: {
        persistSession: true, // bleibt angemeldet
        autoRefreshToken: true, // verlängert die Anmeldung von selbst
        detectSessionInUrl: false, // die Adresse (#…) gehört der App und der Microsoft-Anmeldung
        storageKey: "bga.team.session",
      },
      // Schlechtes Netz: nach 20 Sekunden aufgeben (dann greift „später senden“)
      global: { fetch: fetchWithTimeout },
    });
  return client;
}

async function lookupMe(email: string): Promise<Me | null> {
  const { data, error } = await sb().from("staff").select("email,name,role").eq("email", normEmail(email)).maybeSingle();
  if (error) fail(error);
  return data ? { email: data.email, name: data.name, role: data.role as Role } : null;
}

const supabaseSource: TeamSource = {
  mock: false,

  async me() {
    // Ohne Netz nicht auf die Verlängerung der Anmeldung warten (kann sonst 30 Sekunden dauern)
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const raw = localStorage.getItem("bga.team.session");
      return raw ? cachedMe() : null;
    }
    const { data, error } = await sb().auth.getSession();
    // Ohne Internet kann die Anmeldung nicht verlängert werden: letzten Stand verwenden
    if (error && friendlyTeamError(error) === OFFLINE) return cachedMe();
    const email = data.session?.user.email;
    if (!email) return null;
    try {
      const me = await lookupMe(email);
      if (!me) {
        await sb().auth.signOut({ scope: "local" });
        throw new Error(BLOCKED);
      }
      return me;
    } catch (e) {
      // Ohne Internet: letzten bekannten Stand verwenden
      if (e instanceof Error && e.message === OFFLINE) {
        const c = cachedMe();
        if (c && c.email === normEmail(email)) return c;
      }
      throw e;
    }
  },

  async signIn(email, password) {
    const { error } = await sb().auth.signInWithPassword({ email: normEmail(email), password });
    if (error) fail(error);
    const me = await this.me();
    if (!me) throw new Error(BLOCKED);
    return me;
  },

  async register(email, code, password) {
    const { data, error } = await sb().auth.signUp({
      email: normEmail(email),
      password,
      options: { data: { invite_code: normCode(code) } },
    });
    if (error) fail(error);
    if (!data.session) throw new Error("In Supabase ist „Confirm email“ noch eingeschaltet – bitte ausschalten, dann nochmal versuchen.");
    const me = await this.me();
    if (!me) throw new Error(BLOCKED);
    return me;
  },

  async signOut() {
    await sb().auth.signOut({ scope: "local" });
  },

  async staff() {
    const { data, error } = await sb().rpc("staff_overview");
    if (error) fail(error);
    return (data as Array<Record<string, unknown>>).map((r) => ({
      email: String(r.email),
      name: String(r.name),
      role: r.role as Role,
      active: Boolean(r.active),
      hasAccount: Boolean(r.has_account),
      inviteExpires: (r.invite_expires as string | null) ?? null,
    }));
  },

  async invite(email, name) {
    const { data, error } = await sb().rpc("create_invite", { p_email: normEmail(email), p_name: name?.trim() || null });
    if (error) fail(error);
    return String(data);
  },

  async resetAccess(email) {
    const { data, error } = await sb().rpc("reset_access", { p_email: normEmail(email) });
    if (error) fail(error);
    return String(data);
  },

  async setActive(email, active) {
    const { error } = await sb().from("staff").update({ active }).eq("email", normEmail(email));
    if (error) fail(error);
  },

  async jobs() {
    return withCache("jobs", async () => {
      const { data, error } = await sb().from("jobs").select("id,customer,job,visible,done").order("customer").order("job");
      if (error) fail(error);
      return data as SharedJob[];
    });
  },

  async setJobVisible(customer, job, visible) {
    const { error } = await sb().from("jobs").upsert({ customer, job, visible }, { onConflict: "customer,job" });
    if (error) fail(error);
  },

  async send({ id, customer, job, categoryId, file, fileName, onProgress }) {
    requireOnline();
    const { data: s, error: sErr } = await sb().auth.getSession();
    if (sErr) fail(sErr);
    const session = s.session;
    if (!session) throw new Error("Bitte neu anmelden.");
    const { data: jobRow, error: jErr } = await sb().from("jobs").select("id").eq("customer", customer).eq("job", job).maybeSingle();
    if (jErr) fail(jErr);
    if (!jobRow) throw new Error("Diese Baustelle ist nicht (mehr) freigegeben.");
    const ext = (/\.([a-z0-9]{1,8})$/i.exec(fileName)?.[1] ?? "bin").toLowerCase();
    const path = `${session.user.id}/${id}.${ext}`;
    const type = file.type || "application/octet-stream";
    try {
      await uploadWithProgress(`${URL_}/storage/v1/object/eingang/${path}`, session.access_token, file, type, onProgress);
    } catch (e) {
      // Schon da (vorheriger Versuch kam doch an): weitermachen
      if (!(e instanceof Error && /already exists|duplicate/i.test(e.message))) throw e;
    }
    const { data, error } = await sb()
      .from("inbox_photos")
      .insert({ id, job_id: jobRow.id, category: categoryId, storage_path: path, file_name: fileName, content_type: type, size: file.size })
      .select(INBOX_COLS)
      .single();
    if (error) {
      if (error.code !== "23505") fail(error);
      // Eintrag gab es schon: den vorhandenen zurückgeben
      const { data: old, error: oErr } = await sb().from("inbox_photos").select(INBOX_COLS).eq("id", id).single();
      if (oErr) fail(oErr);
      return toInbox(old);
    }
    return toInbox(data);
  },

  async mySent() {
    return withCache("sent", async () => {
      const { data, error } = await sb().from("inbox_photos").select(INBOX_COLS).order("created_at", { ascending: false }).limit(15);
      if (error) fail(error);
      return (data ?? []).map(toInbox);
    });
  },

  async pending() {
    const stale = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const { data, error } = await sb()
      .from("inbox_photos")
      .select(INBOX_COLS)
      .or(`status.eq.neu,and(status.eq.in_arbeit,claimed_at.lt."${stale}")`)
      .order("created_at")
      .limit(50);
    if (error) fail(error);
    return (data ?? []).map(toInbox);
  },

  async waiting() {
    const { data, error } = await sb().from("inbox_photos").select(INBOX_COLS).neq("status", "erledigt").order("created_at").limit(50);
    if (error) fail(error);
    return (data ?? []).map(toInbox);
  },

  async claim(item) {
    const stale = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const { data, error } = await sb()
      .from("inbox_photos")
      .update({ status: "in_arbeit", claimed_at: new Date().toISOString() })
      .eq("id", item.id)
      .or(`status.eq.neu,and(status.eq.in_arbeit,claimed_at.lt."${stale}")`)
      .select("id");
    if (error) fail(error);
    return (data ?? []).length === 1;
  },

  async download(item) {
    const { data, error } = await sb().storage.from("eingang").download(item.storagePath);
    if (error || !data) fail(error ?? new Error("Datei im Briefkasten nicht gefunden."));
    return data;
  },

  async finish(item, onedriveName) {
    const { error } = await sb()
      .from("inbox_photos")
      .update({ status: "erledigt", done_at: new Date().toISOString(), onedrive_name: onedriveName, error: null })
      .eq("id", item.id);
    if (error) fail(error);
    // Datei aus dem Briefkasten löschen (liegt jetzt in OneDrive)
    await sb().storage.from("eingang").remove([item.storagePath]);
  },

  async release(item, message) {
    const { error } = await sb().from("inbox_photos").update({ status: "neu", claimed_at: null, error: message.slice(0, 500) }).eq("id", item.id);
    if (error) fail(error);
  },

  async recent() {
    const { data, error } = await sb()
      .from("inbox_photos")
      .select(INBOX_COLS)
      .eq("status", "erledigt")
      .order("done_at", { ascending: false })
      .limit(20);
    if (error) fail(error);
    return (data ?? []).map(toInbox);
  },

  async times(from, to) {
    return withCache(`times.${from}.${to}`, async () => {
      const { data, error } = await sb()
        .from("time_entries")
        .select(TIME_COLS)
        .gte("work_date", from)
        .lte("work_date", to)
        .order("work_date")
        .order("start_time", { nullsFirst: true })
        .limit(5000);
      if (error) fail(error);
      return (data ?? []).map(toTime);
    });
  },

  async addTime(t) {
    requireOnline();
    const { error } = await sb().from("time_entries").insert({ id: t.id, ...timeRow(t) });
    // Gleiche ID schon gespeichert (doppelt gesendet): alles gut
    if (error && !(error.code === "23505" && /time_entries_pkey/.test(error.message))) fail(error);
  },

  async updateTime(t) {
    requireOnline();
    const { data, error } = await sb().from("time_entries").update(timeRow(t)).eq("id", t.id).select("id");
    if (error) fail(error);
    if (!data?.length) throw new Error("Dieser Eintrag kann nicht mehr geändert werden (älter als 14 Tage).");
  },

  async deleteTime(id) {
    requireOnline();
    const { data, error } = await sb().from("time_entries").delete().eq("id", id).select("id");
    if (error) fail(error);
    if (!data?.length)
      throw new Error("Löschen hat nicht geklappt. Ist der Nachtrag 006 in Supabase eingespielt? Sonst bitte den Chef fragen.");
  },
};

/** fetch mit Zeitlimit (schlechtes Netz auf der Baustelle). */
function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  // Dateien herunterladen darf länger dauern
  if (String(input instanceof Request ? input.url : input).includes("/storage/v1/")) return fetch(input, init);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20_000);
  init.signal?.addEventListener("abort", () => ctrl.abort());
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(t));
}

const TIME_COLS = "id,user_email,work_date,kind,job_id,other_job,start_time,end_time,pause_minutes,note,jobs(customer,job)";

function timeRow(t: TimeInput) {
  const work = t.kind === "arbeit";
  return {
    work_date: t.workDate,
    kind: t.kind,
    job_id: work ? t.jobId : null,
    other_job: work && !t.jobId ? t.otherJob : null,
    start_time: work ? t.start : null,
    end_time: work ? t.end : null,
    pause_minutes: work ? t.pauseMinutes : 0,
    note: t.note,
  };
}

function toTime(r: Record<string, unknown>): TimeEntry {
  const j = (Array.isArray(r.jobs) ? r.jobs[0] : r.jobs) as { customer?: string; job?: string } | null;
  const hm = (v: unknown) => (typeof v === "string" ? v.slice(0, 5) : null);
  return {
    id: String(r.id),
    userEmail: String(r.user_email),
    workDate: String(r.work_date),
    kind: r.kind as TimeKind,
    jobId: (r.job_id as string | null) ?? null,
    otherJob: (r.other_job as string | null) ?? null,
    customer: j?.customer ?? null,
    job: j?.job ?? null,
    start: hm(r.start_time),
    end: hm(r.end_time),
    pauseMinutes: Number(r.pause_minutes ?? 0),
    note: String(r.note ?? ""),
  };
}

const INBOX_COLS =
  "id,user_email,category,file_name,content_type,size,status,created_at,done_at,claimed_at,onedrive_name,error,storage_path,jobs(customer,job)";

function toInbox(r: Record<string, unknown>): InboxItem {
  const j = (Array.isArray(r.jobs) ? r.jobs[0] : r.jobs) as { customer?: string; job?: string } | null;
  return {
    id: String(r.id),
    userEmail: String(r.user_email),
    customer: j?.customer ?? null,
    job: j?.job ?? null,
    category: String(r.category),
    fileName: String(r.file_name),
    contentType: String(r.content_type ?? ""),
    size: Number(r.size ?? 0),
    status: r.status as InboxItem["status"],
    createdAt: String(r.created_at),
    doneAt: (r.done_at as string | null) ?? null,
    claimedAt: (r.claimed_at as string | null) ?? null,
    onedriveName: (r.onedrive_name as string | null) ?? null,
    error: (r.error as string | null) ?? null,
    storagePath: String(r.storage_path),
  };
}

/** Hochladen in den Briefkasten-Speicher mit Fortschrittsanzeige. */
function uploadWithProgress(url: string, token: string, body: Blob, type: string, onProgress: (f: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", KEY);
    xhr.setRequestHeader("Content-Type", type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.min(0.98, e.loaded / e.total));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `Fehler ${xhr.status}`;
      try {
        msg = (JSON.parse(xhr.responseText) as { message?: string }).message ?? msg;
      } catch {
        /* keine Details */
      }
      if (xhr.status === 413 || /maximum allowed size|too large/i.test(msg)) msg = "Die Datei ist zu groß (höchstens 50 MB).";
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error(OFFLINE));
    xhr.send(body);
  });
}

// ---------------------------------------------------------------------------
// Testdaten (VITE_SUPABASE_URL=mock): Anmeldung mit Passwort "test1234"
// ---------------------------------------------------------------------------
type MockStaff = StaffMember & { password?: string; code?: string };
const MOCK_SESSION = "bga.mockTeam.session";
const day = 24 * 3600 * 1000;
const mockStaff: MockStaff[] = [
  { email: "chef@test.de", name: "Chef (Test)", role: "chef", active: true, hasAccount: true, inviteExpires: null, password: "test1234" },
  { email: "max@test.de", name: "Max Muster", role: "mitarbeiter", active: true, hasAccount: true, inviteExpires: null, password: "test1234" },
  { email: "eva@test.de", name: "Eva Beispiel", role: "mitarbeiter", active: true, hasAccount: false, inviteExpires: new Date(Date.now() + 5 * day).toISOString(), code: "TEST2345" },
];
const mockJobs: SharedJob[] = [
  { id: "j1", customer: "Familie Mustermann", job: "Gartenweg 12 – Carport", visible: true, done: false },
  { id: "j2", customer: "Beispiel GmbH", job: "Hallendach", visible: true, done: false },
];
// Briefkasten mit einem Beispiel-Foto von Max (kleines PNG)
const MOCK_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAcklEQVR42u3YMQ2AMBCG0UIaTOACT+hASD1hhZ0JBZSN6yXvX1l46TfddB1ryby5JB8AAABA7Orbh63do/3ruS8SSpRQ/+H+XD9mCQEAAAAAAAAAAAAAAAAAAAAAAETs+7Q44JlaQikSCj9KSwgAACDFHmhUCvEDt7ucAAAAAElFTkSuQmCC";
const mockFiles = new Map<string, Blob>([["max/beispiel.png", new Blob([Uint8Array.from(atob(MOCK_PNG), (c) => c.charCodeAt(0))], { type: "image/png" })]]);
const mockInbox: InboxItem[] = [
  {
    id: "i1", userEmail: "max@test.de", customer: "Familie Mustermann", job: "Gartenweg 12 – Carport", category: "bilder",
    fileName: "IMG_0001.png", contentType: "image/png", size: 200, status: "neu", createdAt: new Date().toISOString(),
    doneAt: null, claimedAt: null, onedriveName: null, error: null, storagePath: "max/beispiel.png",
  },
];
const wait = () => new Promise((r) => setTimeout(r, 250));
function mockCode() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(b, (x) => a[x % 32]).join("");
}
const fmtCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
function mockSessionEmail() {
  return localStorage.getItem(MOCK_SESSION);
}
function mockRequireChef() {
  const me = mockStaff.find((s) => s.email === mockSessionEmail() && s.active);
  if (me?.role !== "chef") throw new Error("Nur der Chef kann das.");
  return me;
}

const mockTeamSource: TeamSource = {
  mock: true,
  async me() {
    await wait();
    const email = mockSessionEmail();
    if (!email) return null;
    const s = mockStaff.find((x) => x.email === email);
    if (!s || !s.active || !s.hasAccount) {
      localStorage.removeItem(MOCK_SESSION);
      throw new Error(BLOCKED);
    }
    return { email: s.email, name: s.name, role: s.role };
  },
  async signIn(email, password) {
    await wait();
    const s = mockStaff.find((x) => x.email === normEmail(email));
    if (!s?.hasAccount || s.password !== password) throw new Error("E-Mail oder Passwort ist falsch.");
    localStorage.setItem(MOCK_SESSION, s.email);
    const me = await this.me();
    return me!;
  },
  async register(email, code, password) {
    await wait();
    if (password.length < MIN_PASSWORD) throw new Error(`Das Passwort ist zu kurz (mindestens ${MIN_PASSWORD} Zeichen).`);
    const s = mockStaff.find((x) => x.email === normEmail(email));
    if (s?.hasAccount) throw new Error(friendlyTeamError({ code: "user_already_exists" }));
    if (!s || !s.active || !s.code || s.code !== normCode(code) || !s.inviteExpires || new Date(s.inviteExpires) < new Date())
      throw new Error(friendlyTeamError({ code: "unexpected_failure" }));
    Object.assign(s, { hasAccount: true, password, code: undefined, inviteExpires: null });
    localStorage.setItem(MOCK_SESSION, s.email);
    return (await this.me())!;
  },
  async signOut() {
    localStorage.removeItem(MOCK_SESSION);
  },
  async staff() {
    await wait();
    mockRequireChef();
    return mockStaff.map((s) => ({
      email: s.email,
      name: s.name,
      role: s.role,
      active: s.active,
      hasAccount: s.hasAccount,
      inviteExpires: s.inviteExpires && new Date(s.inviteExpires) > new Date() ? s.inviteExpires : null,
    }));
  },
  async invite(email, name) {
    await wait();
    mockRequireChef();
    const e = normEmail(email);
    let s = mockStaff.find((x) => x.email === e);
    if (s?.hasAccount) throw new Error("Für diese E-Mail-Adresse gibt es schon einen Zugang.");
    if (!s) {
      if (!name?.trim()) throw new Error("Bitte einen Namen angeben.");
      s = { email: e, name: name.trim(), role: "mitarbeiter", active: true, hasAccount: false, inviteExpires: null };
      mockStaff.push(s);
    }
    s.active = true;
    s.code = mockCode();
    s.inviteExpires = new Date(Date.now() + 7 * day).toISOString();
    return fmtCode(s.code);
  },
  async resetAccess(email) {
    await wait();
    const me = mockRequireChef();
    const s = mockStaff.find((x) => x.email === normEmail(email));
    if (!s) throw new Error("Unbekannte E-Mail-Adresse.");
    if (s.email === me.email) throw new Error("Den eigenen Zugang kann man hier nicht zurücksetzen.");
    if (!s.active) throw new Error("Der Zugang ist gesperrt. Bitte erst entsperren.");
    Object.assign(s, { hasAccount: false, password: undefined, code: mockCode(), inviteExpires: new Date(Date.now() + 7 * day).toISOString() });
    return fmtCode(s.code!);
  },
  async setActive(email, active) {
    await wait();
    const me = mockRequireChef();
    if (normEmail(email) === me.email) throw new Error("Den eigenen Zugang kann man nicht sperren oder ändern.");
    const s = mockStaff.find((x) => x.email === normEmail(email));
    if (s) s.active = active;
  },
  async jobs() {
    await wait();
    return withCache("jobs", async () => {
      mockOnline();
      const me = mockStaff.find((s) => s.email === mockSessionEmail() && s.active && s.hasAccount);
      if (!me) return [];
      const list = me.role === "chef" ? mockJobs : mockJobs.filter((j) => j.visible && !j.done);
      return list.map((j) => ({ ...j }));
    });
  },
  async setJobVisible(customer, job, visible) {
    await wait();
    mockRequireChef();
    const j = mockJobs.find((x) => x.customer === customer && x.job === job);
    if (j) j.visible = visible;
    else mockJobs.push({ id: `j${mockJobs.length + 1}`, customer, job, visible, done: false });
  },
  async send({ id, customer, job, categoryId, file, fileName, onProgress }) {
    mockOnline();
    const dup = mockInbox.find((i) => i.id === id);
    if (dup) return { ...dup };
    const me = mockStaff.find((s) => s.email === mockSessionEmail() && s.active && s.hasAccount);
    if (!me) throw new Error("Bitte neu anmelden.");
    const j = mockJobs.find((x) => x.customer === customer && x.job === job && (me.role === "chef" || (x.visible && !x.done)));
    if (!j) throw new Error("Diese Baustelle ist nicht (mehr) freigegeben.");
    for (const p of [0.3, 0.7, 1]) {
      await new Promise((r) => setTimeout(r, 120));
      onProgress(p);
    }
    const path = `${me.email}/${crypto.randomUUID()}`;
    mockFiles.set(path, file);
    const item: InboxItem = {
      id, userEmail: me.email, customer, job, category: categoryId, fileName, contentType: file.type,
      size: file.size, status: "neu", createdAt: new Date().toISOString(), doneAt: null, claimedAt: null, onedriveName: null, error: null, storagePath: path,
    };
    mockInbox.push(item);
    return { ...item };
  },
  async mySent() {
    await wait();
    return withCache("sent", async () => {
      mockOnline();
      const email = mockSessionEmail();
      return mockInbox.filter((i) => i.userEmail === email).reverse().slice(0, 15).map((i) => ({ ...i }));
    });
  },
  async pending() {
    await wait();
    mockRequireChef();
    return mockInbox.filter((i) => i.status === "neu").map((i) => ({ ...i }));
  },
  async waiting() {
    await wait();
    mockRequireChef();
    return mockInbox.filter((i) => i.status !== "erledigt").map((i) => ({ ...i }));
  },
  async claim(item) {
    const i = mockInbox.find((x) => x.id === item.id);
    if (!i || i.status !== "neu") return false;
    i.status = "in_arbeit";
    return true;
  },
  async download(item) {
    const b = mockFiles.get(item.storagePath);
    if (!b) throw new Error("Datei im Briefkasten nicht gefunden.");
    return b;
  },
  async finish(item, onedriveName) {
    const i = mockInbox.find((x) => x.id === item.id);
    if (i) Object.assign(i, { status: "erledigt", doneAt: new Date().toISOString(), onedriveName, error: null });
    mockFiles.delete(item.storagePath);
  },
  async release(item, message) {
    const i = mockInbox.find((x) => x.id === item.id);
    if (i) Object.assign(i, { status: "neu", error: message });
  },
  async recent() {
    await wait();
    mockRequireChef();
    return mockInbox.filter((i) => i.status === "erledigt").reverse().map((i) => ({ ...i }));
  },
  async times(from, to) {
    await wait();
    return withCache(`times.${from}.${to}`, async () => {
      mockOnline();
      const me = mockStaff.find((s) => s.email === mockSessionEmail() && s.active && s.hasAccount);
      if (!me) return [];
      return mockTimes
        .filter((t) => t.workDate >= from && t.workDate <= to && (me.role === "chef" || t.userEmail === me.email))
        .sort((a, b) => (a.workDate + (a.start ?? "")).localeCompare(b.workDate + (b.start ?? "")))
        .map((t) => ({ ...t }));
    });
  },
  async addTime(t) {
    await wait();
    mockOnline();
    if (mockTimes.some((x) => x.id === t.id)) return;
    const me = mockStaff.find((s) => s.email === mockSessionEmail() && s.active && s.hasAccount);
    if (!me) throw new Error("Bitte neu anmelden.");
    mockCheckTime(t, me.email);
    mockTimes.push(mockTimeEntry(t, me.email));
  },
  async updateTime(t) {
    await wait();
    mockOnline();
    const i = mockTimes.findIndex((x) => x.id === t.id);
    if (i < 0) throw new Error("Eintrag nicht gefunden.");
    mockCheckTime(t, mockTimes[i].userEmail, t.id);
    mockTimes[i] = mockTimeEntry(t, mockTimes[i].userEmail);
  },
  async deleteTime(id) {
    await wait();
    mockOnline();
    const i = mockTimes.findIndex((x) => x.id === id);
    if (i >= 0) mockTimes.splice(i, 1);
  },
};

// Ohne Internet (Test: Browser offline) verhalten sich die Testdaten wie das echte Supabase
function mockOnline() {
  if (!navigator.onLine) throw new Error(OFFLINE);
}
function mockTimeEntry(t: TimeInput, email: string): TimeEntry {
  const j = mockJobs.find((x) => x.id === t.jobId);
  return { ...t, userEmail: email, customer: j?.customer ?? null, job: j?.job ?? null };
}
function mockCheckTime(t: TimeInput, email: string, selfId?: string) {
  if (t.kind !== "arbeit" && mockTimes.some((x) => x.id !== selfId && x.userEmail === email && x.workDate === t.workDate && x.kind !== "arbeit"))
    throw new Error("Für diesen Tag ist schon Urlaub oder Krank eingetragen.");
}
// Beispiel-Stunden für Max und Eva im aktuellen Monat
const mockTimes: TimeEntry[] = (() => {
  const list: TimeEntry[] = [];
  const now = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  for (let day = 1; day < now.getDate(); day++) {
    const d = new Date(now.getFullYear(), now.getMonth(), day);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    const date = iso(d);
    if (day === 3) list.push({ id: `t-u-${day}`, userEmail: "max@test.de", workDate: date, kind: "urlaub", jobId: null, otherJob: null, start: null, end: null, pauseMinutes: 0, note: "", customer: null, job: null });
    else
      list.push({ id: `t-m-${day}`, userEmail: "max@test.de", workDate: date, kind: "arbeit", jobId: "j1", otherJob: null, start: "07:00", end: "16:15", pauseMinutes: 45, note: "", customer: "Familie Mustermann", job: "Gartenweg 12 – Carport" });
    if (day === 9) list.push({ id: `t-k-${day}`, userEmail: "eva@test.de", workDate: date, kind: "krank", jobId: null, otherJob: null, start: null, end: null, pauseMinutes: 0, note: "", customer: null, job: null });
    else if (day % 2 === 0)
      list.push({ id: `t-e-${day}`, userEmail: "eva@test.de", workDate: date, kind: "arbeit", jobId: "j2", otherJob: null, start: "06:30", end: "15:00", pauseMinutes: 30, note: "", customer: "Beispiel GmbH", job: "Hallendach" });
  }
  return list;
})();

export const team: TeamSource = IS_MOCK ? mockTeamSource : supabaseSource;

/** Beim Start: Ist auf diesem Gerät jemand im Mitarbeiter-Bereich angemeldet? */
export async function initTeam(): Promise<{ me: Me | null; error: string | null }> {
  if (!teamConfigured) return { me: null, error: null };
  try {
    // Höchstens 3 Sekunden warten (schlechtes Netz auf der Baustelle): dann letzter bekannter Stand
    const timeout = new Promise<"timeout">((r) => setTimeout(() => r("timeout"), 3000));
    const res = await Promise.race([team.me(), timeout]);
    const me = res === "timeout" ? cachedMe() : res;
    setTeamMe(me);
    return { me, error: null };
  } catch (e) {
    setTeamMe(null);
    return { me: null, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Abmelden im Mitarbeiter-Bereich. */
export async function teamSignOut() {
  try {
    await team.signOut();
  } finally {
    setTeamMe(null);
  }
}
