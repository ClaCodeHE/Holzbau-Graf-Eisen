import { useState } from "react";
import { Camera, Clock, HardHat, LogOut, RefreshCw, Share, SquarePlus } from "lucide-react";
import { team, teamSignOut, type Me } from "../data/team";
import { useAsync } from "../lib/useAsync";
import { BUILD_TIME } from "../config";
import { Empty, ErrorBox, Header, Loading, SecondaryButton, Sheet } from "../components/ui";

function initials(name: string) {
  const w = name.split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Läuft die App als Symbol vom Home-Bildschirm (dann bleibt die Anmeldung sicher erhalten)? */
function isStandalone() {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
}

/** Startseite für Mitarbeiter: eigene Baustellen, später Fotos senden und Stunden. */
export function EmployeeApp({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const [version, setVersion] = useState(0);
  const [account, setAccount] = useState(false);
  const [hideTip, setHideTip] = useState(() => isStandalone() || localStorage.getItem("bga.hideHomeTip") === "1");
  const { data: jobs, error, loading } = useAsync(() => team.jobs(), [version]);
  const first = me.name.split(/\s+/)[0] || me.name;

  return (
    <div className="mx-auto min-h-dvh max-w-2xl">
      <Header
        title={`Hallo ${first}`}
        subtitle="Holzbau Graf-Eisen"
        logo
        right={
          <button
            onClick={() => setAccount(true)}
            aria-label="Konto"
            className="press grid size-12 place-items-center rounded-full bg-brand-500 text-base font-extrabold text-white ring-2 ring-white/20"
          >
            {initials(me.name)}
          </button>
        }
      />

      <div className="px-4 pb-16">
        {!hideTip && (
          <div className="mt-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-brand-200">
            <div className="flex items-center gap-2 font-extrabold">
              <SquarePlus className="size-5 text-brand-600" /> Tipp: App auf den Home-Bildschirm
            </div>
            <p className="mt-1 text-stone-600">
              Dann öffnest du sie wie eine normale App und bleibst angemeldet. In Safari unten auf <Share className="inline size-4 -translate-y-0.5" /> <b>Teilen</b>{" "}
              tippen, dann <b>„Zum Home-Bildschirm“</b>.
            </p>
            <button
              onClick={() => {
                localStorage.setItem("bga.hideHomeTip", "1");
                setHideTip(true);
              }}
              className="press mt-2 min-h-11 rounded-xl px-1 font-bold text-brand-700"
            >
              Erledigt, ausblenden
            </button>
          </div>
        )}

        {/* Kommt in den nächsten Schritten */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            { icon: Camera, label: "Fotos senden" },
            { icon: Clock, label: "Stunden eintragen" },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex aspect-[5/4] flex-col justify-between rounded-3xl bg-white/60 p-4 ring-1 ring-wood-200">
              <span className="grid size-14 place-items-center rounded-2xl bg-wood-100">
                <Icon className="size-8 text-stone-400" />
              </span>
              <span>
                <span className="block text-lg leading-tight font-extrabold text-stone-500">{label}</span>
                <span className="text-sm font-medium text-stone-400">kommt bald</span>
              </span>
            </div>
          ))}
        </div>

        <section className="mt-6">
          <div className="mb-2 flex items-center gap-2 px-1">
            <h2 className="flex flex-1 items-center gap-2 text-sm font-bold tracking-wide text-stone-500 uppercase">
              <HardHat className="size-4" /> Deine Baustellen
            </h2>
            <button onClick={() => setVersion((v) => v + 1)} aria-label="Neu laden" className="press grid size-11 place-items-center rounded-full text-stone-500">
              <RefreshCw className={`size-5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
          {loading && !jobs && <Loading text="Baustellen werden geladen …" />}
          {error && <ErrorBox message={error} />}
          {jobs && jobs.length === 0 && (
            <Empty icon={<HardHat className="size-9" />} title="Noch keine Baustellen" text="Sobald der Chef Baustellen freigibt, erscheinen sie hier." />
          )}
          {jobs && jobs.length > 0 && (
            <ul className="flex flex-col gap-2">
              {jobs.map((j) => (
                <li key={`${j.customer}/${j.job}`} className="flex min-h-16 items-center gap-3 rounded-2xl border-l-4 border-brand-500 bg-white p-3 shadow-sm">
                  <HardHat className="size-6 shrink-0 text-brand-600" />
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{j.job}</span>
                    <span className="block truncate text-sm text-stone-500">{j.customer}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {account && (
        <Sheet title="Konto" onClose={() => setAccount(false)}>
          <div className="flex flex-col gap-3 pb-2">
            <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-500 font-extrabold text-white">{initials(me.name)}</span>
              <span className="min-w-0">
                <span className="block truncate font-bold">{me.name}</span>
                <span className="block truncate text-sm text-stone-500">{me.email}</span>
              </span>
            </div>
            <p className="px-1 text-center text-xs text-stone-400">
              {team.mock ? "Testdaten · " : ""}App-Version vom {BUILD_TIME}
            </p>
            <SecondaryButton
              onClick={async () => {
                await teamSignOut();
                onSignOut();
              }}
            >
              <LogOut className="size-5" /> Abmelden
            </SecondaryButton>
          </div>
        </Sheet>
      )}
    </div>
  );
}
