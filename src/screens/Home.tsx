import { useMemo, useState } from "react";
import { ChevronRight, Clock, HardHat, NotebookPen, SearchX, UserPlus, Users } from "lucide-react";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { navigate } from "../lib/router";
import { getRecentJobs } from "../lib/recent";
import { RECENT_JOBS_SHOWN } from "../config";
import { NameDialog } from "../components/NameDialog";
import { Empty, ErrorBox, Header, Loading, SearchField, TestBadge, matchesSearch } from "../components/ui";

const AVATAR_COLORS = ["bg-sky-200 text-sky-800", "bg-emerald-200 text-emerald-800", "bg-amber-200 text-amber-800", "bg-rose-200 text-rose-800", "bg-violet-200 text-violet-800", "bg-teal-200 text-teal-800"];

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
  const { version, refresh, toast, newNote } = useApp();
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
        right={
          <div className="flex items-center gap-2">
            <TestBadge />
            <button
              onClick={() => setCreating(true)}
              aria-label="Neuer Kunde"
              title="Neuer Kunde"
              className="press grid size-12 place-items-center rounded-2xl bg-white text-brand-700 shadow-sm"
            >
              <UserPlus className="size-6" />
            </button>
          </div>
        }
      />
      <div className="px-4 pb-36">
        {/* Schnelle Notiz: erst schreiben, Kunde und Auftrag erst beim Speichern wählen */}
        <button
          onClick={() => newNote(null)}
          className="press mb-3 flex min-h-20 w-full items-center gap-4 rounded-3xl bg-gradient-to-br from-lime-400 to-emerald-500 p-4 text-left text-white shadow-lg shadow-emerald-600/25"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/25">
            <NotebookPen className="size-8" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xl font-extrabold">Schnelle Notiz</span>
            <span className="block text-sm text-white/90">Sofort schreiben, Auftrag erst beim Speichern wählen</span>
          </span>
          <ChevronRight className="size-6 shrink-0 opacity-80" />
        </button>
        <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 -mx-4 bg-brand-50/90 px-4 pt-1 pb-3 backdrop-blur">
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
                  className="press flex min-h-24 flex-col items-start justify-between rounded-3xl bg-brand-600 p-4 text-left text-white shadow-lg shadow-brand-600/20"
                >
                  <HardHat className="size-6 opacity-80" />
                  <span className="w-full">
                    <span className="block truncate font-bold">{r.job}</span>
                    <span className="block truncate text-sm text-white/75">{r.customer}</span>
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
            {filtered.length === 0 ? (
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
