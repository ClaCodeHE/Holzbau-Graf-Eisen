import { useMemo, useState } from "react";
import { Camera, ChevronRight, Clock, HardHat, NotebookPen, SearchX, UserPlus, Users, UsersRound } from "lucide-react";
import { teamConfigured, useTeamMe } from "../data/team";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { navigate } from "../lib/router";
import { getRecentJobs } from "../lib/recent";
import { DATA_SOURCE, RECENT_JOBS_SHOWN } from "../config";
import { NameDialog } from "../components/NameDialog";
import { FilePick } from "../components/FilePick";
import { AccountButton } from "../components/AccountButton";
import { Empty, ErrorBox, Header, Loading, PrimaryButton, SearchField, TestBadge, matchesSearch } from "../components/ui";

// Holztöne für die Kunden-Kürzel
const AVATAR_COLORS = [
  "bg-wood-100 text-wood-700",
  "bg-wood-200 text-wood-800",
  "bg-brand-100 text-brand-800",
  "bg-wood-300 text-wood-900",
  "bg-wood-800 text-wood-100",
  "bg-brand-200 text-wood-900",
];

/** Dezente Jahresringe wie im Logo (Deko für die Notiz-Kachel). */
function Grain() {
  return (
    <svg viewBox="0 0 200 100" className="pointer-events-none absolute inset-y-0 right-0 h-full w-2/3 text-brand-500/25" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M40 110C60 60 50 20 90 -5" />
      <path d="M70 110c15-40 20-60 45-80s25-30 30-40" />
      <path d="M150 60c-10-25 5-45 25-40s20 35-5 45-20 0-20-5" />
      <path d="M160 58c-4-12 4-24 15-21s9 20-3 23" />
      <path d="M110 110c10-30 30-40 50-35s35 25 45 20" />
    </svg>
  );
}

function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "?";
}
function colorFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Home() {
  const { version, refresh, toast, newNote, openUpload } = useApp();
  const teamMe = useTeamMe();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const { data: customers, error, loading } = useAsync(() => dataSource.listCustomers(), [version]);

  const sorted = useMemo(
    () => [...(customers ?? [])].sort((a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" })),
    [customers],
  );
  const filtered = sorted.filter((c) => matchesSearch(c.name, query));
  const recent = useMemo(() => {
    const names = new Set(sorted.map((c) => c.name));
    return getRecentJobs()
      .filter((r) => names.has(r.customer))
      .slice(0, RECENT_JOBS_SHOWN);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, version]);

  return (
    <div>
      <Header
        title="Kunden"
        subtitle="Holzbau Graf-Eisen"
        logo
        right={
          <div className="flex items-center gap-2">
            {DATA_SOURCE === "onedrive" ? <AccountButton /> : <TestBadge />}
            <button
              onClick={() => setCreating(true)}
              aria-label="Neuer Kunde"
              title="Neuer Kunde"
              className="press grid size-12 place-items-center rounded-2xl bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/15"
            >
              <UserPlus className="size-6" />
            </button>
          </div>
        }
      />
      <div className="px-4 pb-36">
        <div className="mt-4 mb-3 flex items-center gap-3">
        {/* Schnelle Notiz: erst schreiben, Kunde und Auftrag erst beim Speichern wählen */}
        <button
          onClick={() => newNote(null)}
          className="press relative flex min-h-20 min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-3xl bg-wood-900 p-3 pr-4 text-left text-white shadow-lg shadow-wood-900/25"
        >
          <Grain />
          <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-500 shadow-md shadow-black/30">
            <NotebookPen className="size-8" />
          </span>
          <span className="relative min-w-0 flex-1 text-lg leading-tight font-extrabold whitespace-nowrap">Notiz erstellen</span>
        </button>
        {/* Schnell-Foto: Kamera sofort, Kunde und Auftrag danach wählen */}
        <FilePick
          accept="image/*"
          capture="environment"
          label="Foto aufnehmen"
          onFiles={(files) => openUpload({ files })}
          className="press grid size-20 shrink-0 place-items-center rounded-full bg-brand-500 text-white shadow-lg shadow-brand-600/30 ring-4 ring-white"
        >
          <span className="flex flex-col items-center leading-none">
            <Camera className="size-8" />
            <span className="mt-1 text-xs font-bold">Foto</span>
          </span>
        </FilePick>
        </div>
        {teamConfigured &&
          (teamMe?.role === "chef" ? (
            <div className="mb-3 grid grid-cols-2 gap-3">
              <button
                onClick={() => navigate({ name: "team" })}
                className="press flex min-h-16 items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm ring-1 ring-wood-200"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-wood-100">
                  <UsersRound className="size-6 text-brand-600" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">Team</span>
                  <span className="block truncate text-sm text-stone-500">Briefkasten</span>
                </span>
              </button>
              <button
                onClick={() => navigate({ name: "stunden" })}
                className="press flex min-h-16 items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm ring-1 ring-wood-200"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-wood-100">
                  <Clock className="size-6 text-brand-600" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">Stunden</span>
                  <span className="block truncate text-sm text-stone-500">Kalender</span>
                </span>
              </button>
            </div>
          ) : (
            <button
              onClick={() => navigate({ name: "team" })}
              className="press mb-3 flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm ring-1 ring-wood-200"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-wood-100">
                <UsersRound className="size-6 text-brand-600" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">Team</span>
                <span className="block text-sm font-semibold text-brand-700">Bitte anmelden – sonst kommen Dateien der Mitarbeiter nicht an</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-stone-300" />
            </button>
          ))}
        <div className="sticky top-[calc(4.125rem+env(safe-area-inset-top))] z-10 -mx-4 bg-brand-50/90 px-4 pt-1 pb-3 backdrop-blur">
          <SearchField value={query} onChange={setQuery} placeholder="Kunde suchen …" />
        </div>

        {!query && recent.length > 0 && (
          <section className="mb-6">
            <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">
              <Clock className="size-4" /> Zuletzt benutzt
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {recent.map((r) => (
                <button
                  key={`${r.customer}/${r.job}`}
                  onClick={() => navigate({ name: "job", customer: r.customer, job: r.job })}
                  className="press flex min-h-24 flex-col items-start justify-between rounded-3xl border-l-4 border-brand-500 bg-white p-4 text-left shadow-sm"
                >
                  <HardHat className="size-6 text-brand-600" />
                  <span className="w-full">
                    <span className="block truncate font-bold">{r.job}</span>
                    <span className="block truncate text-sm text-stone-500">{r.customer}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {loading && !customers && <Loading text="Kunden werden geladen …" />}
        {error && <ErrorBox message={error} />}

        {customers && (
          <section>
            <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">
              <Users className="size-4" /> {query ? `${filtered.length} Treffer` : `Alle Kunden (${sorted.length})`}
            </h2>
            {sorted.length === 0 && !query ? (
              <Empty icon={<Users className="size-9" />} title="Noch keine Kunden" text="Lege den ersten Kunden an. Die App erstellt dafür einen Ordner in OneDrive.">
                <PrimaryButton onClick={() => setCreating(true)}>
                  <UserPlus className="size-6" /> Neuer Kunde
                </PrimaryButton>
              </Empty>
            ) : filtered.length === 0 ? (
              <Empty icon={<SearchX className="size-9" />} title="Kein Kunde gefunden" text={`Für „${query}" gibt es keinen Kunden.`} />
            ) : (
              <ul className="flex flex-col gap-2">
                {filtered.map((c) => (
                  <li key={c.name}>
                    <button
                      onClick={() => navigate({ name: "customer", customer: c.name })}
                      className="press flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm"
                    >
                      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl text-lg font-extrabold ${colorFor(c.name)}`}>
                        {initials(c.name)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-lg font-semibold">{c.name}</span>
                      <ChevronRight className="size-6 shrink-0 text-stone-300" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {creating && (
        <NameDialog
          title="Neuer Kunde"
          label="Name des Kunden"
          placeholder="z. B. Familie Mustermann"
          hint="Legt einen neuen Kundenordner an."
          existing={sorted.map((c) => c.name)}
          confirmText="Kunde anlegen"
          onClose={() => setCreating(false)}
          onSubmit={async (name) => {
            await dataSource.createCustomer(name);
            setCreating(false);
            refresh();
            toast(`Kunde „${name}" angelegt`);
            navigate({ name: "customer", customer: name });
          }}
        />
      )}
    </div>
  );
}
