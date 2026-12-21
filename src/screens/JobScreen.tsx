import { useEffect } from "react";
import { Inbox } from "lucide-react";
import { dataSource } from "../data/source";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { navigate } from "../lib/router";
import { touchRecentJob } from "../lib/recent";
import { plural } from "../lib/format";
import { CATEGORIES, UNCATEGORIZED_ID, UNCATEGORIZED_LABEL } from "../config";
import { ErrorBox, Header, Loading } from "../components/ui";
import { JobShareCard } from "../components/JobShareCard";

export function JobScreen({ customer, job }: { customer: string; job: string }) {
  const { version } = useApp();
  const { data, error, loading } = useAsync(() => dataSource.getJob(customer, job), [customer, job, version]);

  useEffect(() => {
    if (data) touchRecentJob({ customer, job });
  }, [data, customer, job]);

  const looseCount = data ? data.looseFiles.length + data.customerLooseFiles.length : 0;

  return (
    <div>
      <Header
        title={job}
        subtitle={
          <button onClick={() => navigate({ name: "customer", customer, showList: true })} className="max-w-full truncate uppercase hover:underline">
            {customer} · alle Aufträge
          </button>
        }
        onBack={() => navigate({ name: "home" })}
      />
      <div className="px-4 pb-36">
        {loading && !data && <Loading />}
        {error && <ErrorBox message={error} />}
        {data && (
          <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const count = data.counts[c.id] ?? 0;
              return (
                <button
                  key={c.id}
                  onClick={() => navigate({ name: "category", customer, job, category: c.id })}
                  className={`press relative flex aspect-[5/4] flex-col justify-between rounded-3xl p-4 text-left ${c.tile}`}
                >
                  <span className="grid size-14 place-items-center rounded-2xl bg-wood-100">
                    <Icon className={`size-8 ${c.iconColor}`} strokeWidth={2.2} />
                  </span>
                  <span>
                    <span className="block text-lg leading-tight font-extrabold">{c.label}</span>
                    <span className="text-sm font-medium text-stone-600">{plural(count, "Datei", "Dateien")}</span>
                  </span>
                </button>
              );
            })}
            <button
              onClick={() => navigate({ name: "category", customer, job, category: UNCATEGORIZED_ID })}
              className="press relative col-span-2 flex items-center gap-4 rounded-3xl border-2 border-dashed border-stone-300 p-4 text-left sm:col-span-3"
            >
              <span className="grid size-14 place-items-center rounded-2xl bg-white">
                <Inbox className="size-8 text-stone-500" />
              </span>
              <span>
                <span className="block text-lg font-extrabold">{UNCATEGORIZED_LABEL}</span>
                <span className="text-sm font-medium text-stone-600">{plural(looseCount, "ältere Datei", "ältere Dateien")}, nicht einsortiert</span>
              </span>
            </button>
          </div>
        )}
        {data && <JobShareCard customer={customer} job={job} />}
      </div>
    </div>
  );
}
