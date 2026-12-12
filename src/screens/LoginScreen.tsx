import { useState } from "react";
import { LogIn, TriangleAlert } from "lucide-react";
import { authConfigured, signIn } from "../lib/auth";
import { BASE_FOLDER } from "../data/graphSource";

/** Startbildschirm, solange niemand mit Microsoft angemeldet ist. */
export function LoginScreen({ error }: { error?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(error ?? null);
  const configured = authConfigured();

  return (
    <div className="pt-safe flex min-h-dvh flex-col items-center justify-center bg-wood-950 px-6 text-white">
      <img src="logo-512.png" alt="Holzbau Graf-Eisen" className="size-32 rounded-3xl shadow-2xl shadow-black/50" />
      <h1 className="mt-6 text-3xl font-extrabold">Baustellen-App</h1>
      <p className="mt-2 text-center text-wood-200">Fotos und Dateien direkt in den richtigen OneDrive-Ordner.</p>

      <div className="mt-10 w-full max-w-sm">
        {configured ? (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setFailed(null);
              try {
                await signIn();
              } catch (e) {
                setFailed(e instanceof Error ? e.message : String(e));
                setBusy(false);
              }
            }}
            className="press flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-brand-500 text-lg font-extrabold shadow-lg shadow-brand-700/40 disabled:opacity-60"
          >
            <LogIn className="size-6" /> {busy ? "Wird geöffnet …" : "Mit Microsoft anmelden"}
          </button>
        ) : (
          <div className="rounded-2xl bg-white/10 p-4 text-center text-wood-100">Die Anmeldung ist noch nicht eingerichtet (Anwendungs-ID fehlt).</div>
        )}
        {failed && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-red-500/15 p-3 text-sm text-red-100">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>Anmeldung fehlgeschlagen: {failed}</span>
          </div>
        )}
        <p className="mt-6 text-center text-sm text-wood-300">
          Mit deinem Microsoft-Konto anmelden (privat oder Firma). Die App arbeitet nur im Ordner „{BASE_FOLDER || "?"}".
        </p>
      </div>
    </div>
  );
}
