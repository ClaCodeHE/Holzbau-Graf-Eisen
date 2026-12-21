import { useState } from "react";
import { ChevronLeft, HardHat, LogIn, TriangleAlert } from "lucide-react";
import { authConfigured, signIn } from "../lib/auth";
import { BASE_FOLDER } from "../data/graphSource";
import { teamConfigured, type Me } from "../data/team";
import { TeamLogin } from "../components/TeamLogin";

/**
 * Startbildschirm, solange niemand angemeldet ist.
 * Chef: Microsoft (OneDrive). Mitarbeiter: E-Mail + Passwort (beim ersten Mal mit Code).
 */
export function LoginScreen({ error, teamError, onTeam }: { error?: string | null; teamError?: string | null; onTeam: (me: Me) => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(error ?? null);
  const [employee, setEmployee] = useState(false);
  const [chefNote, setChefNote] = useState(false);
  const configured = authConfigured();

  const logo = <img src="logo-512.png" alt="Holzbau Graf-Eisen" className={`${employee ? "size-20" : "size-32"} rounded-3xl shadow-2xl shadow-black/50`} />;

  if (employee)
    return (
      <div className="pt-safe pb-safe flex min-h-dvh flex-col items-center bg-wood-950 px-6 pt-6 text-white">
        <div className="w-full max-w-sm">
          <button onClick={() => setEmployee(false)} className="press -ml-2 flex min-h-12 items-center gap-1 rounded-2xl pr-3 font-bold text-brand-400">
            <ChevronLeft className="size-7" /> Zurück
          </button>
          <div className="mt-2 flex items-center gap-4">
            {logo}
            <div>
              <div className="text-xs font-semibold tracking-wide text-brand-400 uppercase">Holzbau Graf-Eisen</div>
              <h1 className="text-2xl font-extrabold">Mitarbeiter</h1>
            </div>
          </div>
          {chefNote ? (
            <div className="mt-8 rounded-2xl bg-white/10 p-4 text-wood-100">
              <p className="font-bold text-white">Dein Chef-Zugang ist eingerichtet.</p>
              <p className="mt-1">Als Chef meldest du dich mit Microsoft an. Tippe auf „Zurück“ und dann auf „Chef: Mit Microsoft anmelden“.</p>
            </div>
          ) : (
            <div className="mt-8 pb-8">
              <TeamLogin dark onDone={(me) => (me.role === "chef" ? setChefNote(true) : onTeam(me))} />
            </div>
          )}
        </div>
      </div>
    );

  return (
    <div className="pt-safe flex min-h-dvh flex-col items-center justify-center bg-wood-950 px-6 py-8 text-white">
      {logo}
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
            <LogIn className="size-6" /> {busy ? "Wird geöffnet …" : teamConfigured ? "Chef: Mit Microsoft anmelden" : "Mit Microsoft anmelden"}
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
        <p className="mt-3 text-center text-sm text-wood-300">
          Mit dem Microsoft-Konto (privat oder Firma). Die App arbeitet nur im Ordner „{BASE_FOLDER || "?"}".
        </p>

        {teamConfigured && (
          <>
            <div className="my-8 flex items-center gap-3 text-sm font-bold text-wood-400">
              <span className="h-px flex-1 bg-white/15" /> oder <span className="h-px flex-1 bg-white/15" />
            </div>
            <button
              onClick={() => setEmployee(true)}
              className="press flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-white/10 text-lg font-extrabold ring-1 ring-white/20"
            >
              <HardHat className="size-6 text-brand-400" /> Ich bin Mitarbeiter
            </button>
            {teamError && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl bg-red-500/15 p-3 text-sm text-red-100">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                <span>{teamError}</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
