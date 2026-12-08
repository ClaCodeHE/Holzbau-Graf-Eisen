import { useEffect, useState } from "react";
import { ChevronRight, FolderPlus, HardHat, Inbox } from "lucide-react";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { navigate } from "../lib/router";
import { formatDate } from "../lib/format";
import { UNCATEGORIZED_LABEL } from "../config";
import { NameDialog } from "../components/NameDialog";
import { FileBrowser } from "../components/FileViews";
import { Empty, ErrorBox, Header, Loading, PrimaryButton, SecondaryButton } from "../components/ui";
import { openFile } from "./openFile";

export function CustomerScreen({ customer, showList }: { customer: string; showList?: boolean }) {
  const { version, refresh, toast } = useApp();
  const [creating, setCreating] = useState(false);
  const { data, error, loading } = useAsync(() => dataSource.getCustomer(customer), [customer, version]);

  // Nur ein Auftrag? Dann direkt hineinspringen.
  const onlyJob = !showList && data?.jobs.length === 1 ? data.jobs[0].name : null;
  useEffect(() => {
    if (onlyJob) navigate({ name: "job", customer, job: onlyJob }, true);
  }, [onlyJob, customer]);

  const jobs = [...(data?.jobs ?? [])].sort((a, b) => b.modified.localeCompare(a.modified));

  return (
    <div>
      <Header title={customer} subtitle="Kunde" onBack={() => navigate({ name: "home" })} />
      <div className="px-4 pb-32">
        {loading && !data && <Loading />}
        {error && <ErrorBox message={error} />}

        {data && !onlyJob && (
          <>
            {jobs.length > 0 ? (
              <section className="mb-8">
                <div className="mb-2 flex items-center justify-between px-1">
                  <h2 className="text-sm font-bold tracking-wide text-stone-500 uppercase">Aufträge ({jobs.length})</h2>
                  <button onClick={() => setCreating(true)} className="press flex items-center gap-1.5 rounded-full px-3 py-2 font-bold text-brand-700 hover:bg-brand-100">
                    <FolderPlus className="size-5" /> Neuer Auftrag
                  </button>
                </div>
                <ul className="flex flex-col gap-3">
                  {jobs.map((j) => (
                    <li key={j.name}>
                      <button
                        onClick={() => navigate({ name: "job", customer, job: j.name })}
                        className="press flex min-h-20 w-full items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-sm"
                      >
                        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-700">
                          <HardHat className="size-7" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-lg font-bold">{j.name}</span>
                          <span className="text-sm text-stone-500">Zuletzt geändert {formatDate(j.modified)}</span>
                        </span>
                        <ChevronRight className="size-6 shrink-0 text-stone-300" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <div className="mb-8 rounded-3xl bg-white p-5 shadow-sm">
                <div className="flex items-start gap-4">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700">
                    <HardHat className="size-7" />
                  </span>
                  <div>
                    <div className="text-lg font-bold">Noch kein Auftrag</div>
                    <p className="text-stone-500">Lege einen Auftrag an (z. B. die Baustellenadresse). Die App erstellt dann die Ordner für Bilder, Rechnungen usw.</p>
                  </div>
                </div>
                <PrimaryButton className="mt-4 w-full" onClick={() => setCreating(true)}>
                  <FolderPlus className="size-6" /> Ersten Auftrag anlegen
                </PrimaryButton>
              </div>
            )}

            <section>
              <h2 className="mb-1 px-1 text-sm font-bold tracking-wide text-stone-500 uppercase">
                {UNCATEGORIZED_LABEL} ({data.looseFiles.length})
              </h2>
              <p className="mb-3 px-1 text-sm text-stone-500">Dateien, die direkt im Kundenordner liegen. Sie bleiben dort.</p>
              {data.looseFiles.length > 0 ? (
                <FileBrowser files={data.looseFiles} onOpenOther={(f) => openFile(f, toast)} />
              ) : (
                <Empty icon={<Inbox className="size-9" />} title="Keine Dateien" />
              )}
            </section>

            {jobs.length > 0 && (
              <SecondaryButton className="mt-8 w-full" onClick={() => setCreating(true)}>
                <FolderPlus className="size-5" /> Neuer Auftrag
              </SecondaryButton>
            )}
          </>
        )}
      </div>

      {creating && (
        <NameDialog
          title="Neuer Auftrag"
          label="Name des Auftrags"
          placeholder="z. B. Musterstraße 5"
          hint="Am besten die Baustellenadresse. Die Kategorie-Ordner werden automatisch angelegt."
          existing={data?.jobs.map((j) => j.name) ?? []}
          confirmText="Auftrag anlegen"
          onClose={() => setCreating(false)}
          onSubmit={async (name) => {
            await dataSource.createJob(customer, name);
            setCreating(false);
            refresh();
            toast(`Auftrag „${name}" angelegt`);
            navigate({ name: "job", customer, job: name });
          }}
        />
      )}
    </div>
  );
}
