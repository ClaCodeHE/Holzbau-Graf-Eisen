import { useState } from "react";
import { ChevronRight, HardHat } from "lucide-react";
import { team, teamConfigured, useTeamMe } from "../data/team";
import { useAsync } from "../lib/useAsync";
import { useApp } from "../lib/appContext";
import { navigate } from "../lib/router";

/** Im Auftrag (nur Chef): Baustelle für Mitarbeiter sichtbar schalten. */
export function JobShareCard({ customer, job }: { customer: string; job: string }) {
  const me = useTeamMe();
  if (!teamConfigured) return null;
  if (me?.role !== "chef")
    return (
      <button onClick={() => navigate({ name: "team" })} className="press mt-6 flex w-full items-center gap-3 rounded-2xl bg-white/60 p-4 text-left ring-1 ring-wood-200">
        <HardHat className="size-6 shrink-0 text-stone-400" />
        <span className="flex-1 text-stone-600">Für Mitarbeiter freigeben: erst im Team-Bereich anmelden</span>
        <ChevronRight className="size-5 text-stone-300" />
      </button>
    );
  return <Toggle customer={customer} job={job} />;
}

function Toggle({ customer, job }: { customer: string; job: string }) {
  const { toast } = useApp();
  const [version, setVersion] = useState(0);
  const { data, error } = useAsync(() => team.jobs(), [version]);
  const [busy, setBusy] = useState(false);
  const row = data?.find((j) => j.customer === customer && j.job === job);
  const on = !!row?.visible && !row.done;

  return (
    <div className="mt-6 rounded-2xl bg-white p-4 shadow-sm">
      <label className="flex cursor-pointer items-center gap-3">
        <HardHat className="size-6 shrink-0 text-brand-600" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Für Mitarbeiter sichtbar</span>
          <span className="block text-sm text-stone-500">
            {error ? error : !data ? "Lädt …" : on ? "Mitarbeiter können diese Baustelle auswählen." : "Mitarbeiter sehen diese Baustelle nicht."}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className="peer sr-only"
          checked={on}
          disabled={!data || busy}
          onChange={async (e) => {
            const v = e.target.checked;
            setBusy(true);
            try {
              await team.setJobVisible(customer, job, v);
              toast(v ? "Für Mitarbeiter freigegeben" : "Für Mitarbeiter ausgeblendet");
              setVersion((x) => x + 1);
            } catch (err) {
              toast(err instanceof Error ? err.message : String(err));
            } finally {
              setBusy(false);
            }
          }}
        />
        <span
          aria-hidden
          className="relative h-8 w-14 shrink-0 rounded-full bg-stone-300 transition peer-checked:bg-brand-500 peer-disabled:opacity-50 after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-6"
        />
      </label>
    </div>
  );
}
