import { useState } from "react";
import { Check, ChevronDown, Clock, FolderPlus, HardHat, Loader2, UserPlus } from "lucide-react";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { getRecentJobs } from "../lib/recent";
import type { JobRef } from "../lib/types";
import { NameDialog } from "./NameDialog";
import { ErrorBox, Loading, SearchField, Sheet, matchesSearch } from "./ui";

/** Auswahl eines Auftrags. Kann auch neue Kunden und Aufträge anlegen. */
export function JobPicker({
  current,
  onPick,
  onClose,
  title = "Auftrag wählen",
  initialCustomer,
}: {
  current: JobRef | null;
  onPick: (r: JobRef) => void;
  onClose: () => void;
  title?: string;
  /** Kunde, dessen Aufträge gleich aufgeklappt sind. */
  initialCustomer?: string;
}) {
  const { version, refresh, toast } = useApp();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(initialCustomer ? null : (current?.customer ?? null));
  const [dialog, setDialog] = useState<{ kind: "customer" } | { kind: "job"; customer: string; existing: string[] } | null>(null);
  const { data: customers, error, loading } = useAsync(() => dataSource.listCustomers(), [version]);

  const sorted = [...(customers ?? [])].sort((a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" }));
  const names = new Set(sorted.map((c) => c.name));
  const recent = getRecentJobs()
    .filter((r) => names.has(r.customer) && (matchesSearch(r.customer, query) || matchesSearch(r.job, query)))
    .slice(0, 4);
  const filtered = sorted.filter((c) => matchesSearch(c.name, query));
  const isCurrent = (r: JobRef) => current?.customer === r.customer && current?.job === r.job;

  return (
    <Sheet title={title} onClose={onClose} full>
      <div className="sticky top-0 z-10 -mx-5 bg-brand-50 px-5 pb-3">
        <SearchField value={query} onChange={setQuery} placeholder="Kunde oder Auftrag suchen …" />
      </div>

      {initialCustomer && !query && (
        <section className="mb-5">
          <h3 className="mb-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">Aufträge von {initialCustomer}</h3>
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <CustomerJobs
              customer={initialCustomer}
              isCurrent={isCurrent}
              onPick={onPick}
              onNewJob={(existing) => setDialog({ kind: "job", customer: initialCustomer, existing })}
            />
          </div>
        </section>
      )}

      {recent.length > 0 && !(initialCustomer && !query) && (
        <section className="mb-5">
          <h3 className="mb-2 flex items-center gap-2 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">
            <Clock className="size-4" /> Zuletzt benutzt
          </h3>
          <ul className="flex flex-col gap-2">
            {recent.map((r) => (
              <li key={`${r.customer}/${r.job}`}>
                <JobRow job={r.job} customer={r.customer} selected={isCurrent(r)} onClick={() => onPick(r)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mb-2 flex items-center justify-between px-1">
        <h3 className="text-sm font-bold tracking-wide text-stone-500 uppercase">{dataSource.writeOnly ? "Freigegebene Baustellen" : "Alle Kunden"}</h3>
        {!dataSource.writeOnly && <button onClick={() => setDialog({ kind: "customer" })} className="press flex items-center gap-1.5 rounded-full px-3 py-2 font-bold text-brand-700 hover:bg-brand-100">
          <UserPlus className="size-5" /> Neuer Kunde
        </button>}
      </div>
      {loading && !customers && <Loading />}
      {error && <ErrorBox message={error} />}
      {dataSource.writeOnly && customers?.length === 0 && (
        <p className="px-1 text-stone-500">Noch keine Baustelle freigegeben. Bitte beim Chef melden.</p>
      )}
      <ul className="flex flex-col gap-2">
        {filtered.map((c) => (
          <li key={c.name} className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <button onClick={() => setOpen(open === c.name ? null : c.name)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left">
              <span className="min-w-0 flex-1 truncate text-lg font-semibold">{c.name}</span>
              <ChevronDown className={`size-5 shrink-0 text-stone-400 transition-transform ${open === c.name ? "rotate-180" : ""}`} />
            </button>
            {open === c.name && (
              <CustomerJobs
                customer={c.name}
                isCurrent={isCurrent}
                onPick={onPick}
                onNewJob={(existing) => setDialog({ kind: "job", customer: c.name, existing })}
              />
            )}
          </li>
        ))}
      </ul>

      {dialog?.kind === "customer" && (
        <NameDialog
          title="Neuer Kunde"
          label="Name des Kunden"
          placeholder="z. B. Familie Mustermann"
          existing={sorted.map((c) => c.name)}
          confirmText="Weiter"
          hint="Danach fragt die App nach dem ersten Auftrag."
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await dataSource.createCustomer(name);
            refresh();
            setOpen(name);
            setDialog({ kind: "job", customer: name, existing: [] });
          }}
        />
      )}
      {dialog?.kind === "job" && (
        <NameDialog
          title="Neuer Auftrag"
          label={`Auftrag für ${dialog.customer}`}
          placeholder="z. B. Musterstraße 5"
          hint="Am besten die Baustellenadresse. Die Kategorie-Ordner werden automatisch angelegt."
          existing={dialog.existing}
          confirmText="Auftrag anlegen"
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await dataSource.createJob(dialog.customer, name);
            refresh();
            toast(`Auftrag „${name}" angelegt`);
            setDialog(null);
            onPick({ customer: dialog.customer, job: name });
          }}
        />
      )}
    </Sheet>
  );
}

function CustomerJobs({
  customer,
  isCurrent,
  onPick,
  onNewJob,
}: {
  customer: string;
  isCurrent: (r: JobRef) => boolean;
  onPick: (r: JobRef) => void;
  onNewJob: (existing: string[]) => void;
}) {
  const { version } = useApp();
  const { data, error } = useAsync(() => dataSource.getCustomer(customer), [customer, version]);
  if (error) return <ErrorBox message={error} />;
  if (!data)
    return (
      <div className="flex justify-center pb-4">
        <Loader2 className="size-5 animate-spin text-stone-400" />
      </div>
    );
  return (
    <div className="flex flex-col gap-2 border-t border-stone-100 bg-stone-50 p-2">
      {data.jobs.length === 0 && !dataSource.writeOnly && <p className="px-2 pt-1 text-sm text-stone-500">Dieser Kunde hat noch keinen Auftrag. Lege zuerst einen an.</p>}
      {data.jobs.map((j) => (
        <JobRow key={j.name} job={j.name} selected={isCurrent({ customer, job: j.name })} onClick={() => onPick({ customer, job: j.name })} />
      ))}
      {!dataSource.writeOnly && <button
        onClick={() => onNewJob(data.jobs.map((j) => j.name))}
        className="press flex min-h-14 items-center gap-3 rounded-xl border-2 border-dashed border-brand-200 px-3 font-bold text-brand-700"
      >
        <FolderPlus className="size-6" /> Neuer Auftrag
      </button>}
    </div>
  );
}

function JobRow({ job, customer, selected, onClick }: { job: string; customer?: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`press flex min-h-14 w-full items-center gap-3 rounded-xl p-2 text-left ${selected ? "bg-brand-100 ring-2 ring-brand-500" : "bg-white shadow-sm"}`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-700">
        <HardHat className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{job}</span>
        {customer && <span className="block truncate text-sm text-stone-500">{customer}</span>}
      </span>
      {selected && <Check className="size-6 shrink-0 text-brand-700" />}
    </button>
  );
}
