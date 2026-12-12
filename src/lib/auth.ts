/**
 * Microsoft-Anmeldung (MSAL). Die Anwendungs-ID kommt aus der .env bzw. aus
 * den Umgebungsvariablen bei Vercel (VITE_MSAL_CLIENT_ID), nicht aus dem Code.
 *
 * Angemeldet wird per Weiterleitung (Redirect): Das klappt auf dem iPhone
 * zuverlässiger als ein Pop-up-Fenster, auch wenn die App auf dem Home-Bildschirm liegt.
 */
import { InteractionRequiredAuthError, PublicClientApplication, type AccountInfo } from "@azure/msal-browser";

const CLIENT_ID = (import.meta.env.VITE_MSAL_CLIENT_ID as string | undefined)?.trim() ?? "";

/** Nur was die App braucht: Dateien lesen/schreiben und den eigenen Namen. */
export const SCOPES = ["Files.ReadWrite", "User.Read"];

let msal: PublicClientApplication | null = null;

function client(): PublicClientApplication {
  if (!msal) throw new Error("Anmeldung ist nicht eingerichtet.");
  return msal;
}

export function authConfigured(): boolean {
  return CLIENT_ID.length > 0;
}

/** Einmal beim Start: MSAL vorbereiten und eine Rückkehr von der Anmeldung verarbeiten. */
export async function initAuth(): Promise<void> {
  if (!authConfigured()) return;
  msal = new PublicClientApplication({
    auth: {
      clientId: CLIENT_ID,
      // "common": private Microsoft-Konten und Firmenkonten (Microsoft 365)
      authority: "https://login.microsoftonline.com/common",
      redirectUri: window.location.origin,
    },
    cache: { cacheLocation: "localStorage" },
  });
  await msal.initialize();
  const result = await msal.handleRedirectPromise({ navigateToLoginRequestUrl: false });
  if (result?.account) msal.setActiveAccount(result.account);
  else {
    const all = msal.getAllAccounts();
    if (all.length > 0) msal.setActiveAccount(all[0]);
  }
  // Reste der Anmeldung (#code=…) aus der Adresse entfernen
  if (/[#&?](code|error|state)=/.test(window.location.href)) {
    window.history.replaceState(null, "", window.location.pathname + "#/");
  }
}

export function getAccount(): AccountInfo | null {
  return msal?.getActiveAccount() ?? null;
}

export async function signIn(): Promise<void> {
  await client().loginRedirect({ scopes: SCOPES, prompt: "select_account" });
}

export async function signOut(): Promise<void> {
  const account = getAccount();
  await client().logoutRedirect({ account: account ?? undefined, postLogoutRedirectUri: window.location.origin });
}

/** Zugangsschlüssel für Microsoft Graph; meldet bei Bedarf neu an. */
export async function getToken(): Promise<string> {
  const c = client();
  const account = getAccount();
  if (!account) {
    await signIn();
    throw new Error("Bitte anmelden.");
  }
  try {
    const r = await c.acquireTokenSilent({ scopes: SCOPES, account });
    return r.accessToken;
  } catch (e) {
    if (e instanceof InteractionRequiredAuthError) {
      await c.acquireTokenRedirect({ scopes: SCOPES, account });
      throw new Error("Bitte neu anmelden.");
    }
    throw e;
  }
}
