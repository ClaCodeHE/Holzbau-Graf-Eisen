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
export type SharedJob = { customer: string; job: string; visible: boolean; done: boolean };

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
}

const URL_ = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "").trim().replace(/^["']|["']$/g, "");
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

function isNetwork(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  return e instanceof TypeError || /fetch|network|load failed/i.test(m);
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
  if (code === "PGRST202" || /could not find the function/i.test(msg))
    return "Die Datenbank ist noch nicht ganz eingerichtet (Nachtrag im SQL Editor fehlt).";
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
    const { data, error } = await sb().from("jobs").select("customer,job,visible,done").order("customer").order("job");
    if (error) fail(error);
    return data as SharedJob[];
  },

  async setJobVisible(customer, job, visible) {
    const { error } = await sb().from("jobs").upsert({ customer, job, visible }, { onConflict: "customer,job" });
    if (error) fail(error);
  },
};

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
  { customer: "Familie Mustermann", job: "Gartenweg 12 – Carport", visible: true, done: false },
  { customer: "Beispiel GmbH", job: "Hallendach", visible: true, done: false },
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
    const me = mockStaff.find((s) => s.email === mockSessionEmail() && s.active && s.hasAccount);
    if (!me) return [];
    const list = me.role === "chef" ? mockJobs : mockJobs.filter((j) => j.visible && !j.done);
    return list.map((j) => ({ ...j }));
  },
  async setJobVisible(customer, job, visible) {
    await wait();
    mockRequireChef();
    const j = mockJobs.find((x) => x.customer === customer && x.job === job);
    if (j) j.visible = visible;
    else mockJobs.push({ customer, job, visible, done: false });
  },
};

export const team: TeamSource = IS_MOCK ? mockTeamSource : supabaseSource;

/** Beim Start: Ist auf diesem Gerät jemand im Mitarbeiter-Bereich angemeldet? */
export async function initTeam(): Promise<{ me: Me | null; error: string | null }> {
  if (!teamConfigured) return { me: null, error: null };
  try {
    // Höchstens 6 Sekunden warten (schlechtes Netz auf der Baustelle): dann letzter bekannter Stand
    const timeout = new Promise<"timeout">((r) => setTimeout(() => r("timeout"), 6000));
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
