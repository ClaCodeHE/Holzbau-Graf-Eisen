import { useEffect, useState } from "react";
import { CloudOff, Loader2, Trash2 } from "lucide-react";
import { useTeamMe } from "../data/team";
import { useApp } from "../lib/appContext";
import { outboxRemove, useOutbox, type OutItem } from "../lib/outbox";
import { flushOutbox } from "../lib/outboxSend";
import { fmtDay } from "../lib/time";

function describe(it: OutItem): string {
  if (it.kind === "file") return `${it.fileName} → ${it.job}`;
  const e = it.entry;
  if (e.kind !== "arbeit") return `${e.kind === "urlaub" ? "Urlaub" : "Krank"} · ${fmtDay(e.workDate)}`;
  return `Stunden ${fmtDay(e.workDate)} · ${e.start}–${e.end}`;
}

/**
 * Zeigt, was ohne Internet gespeichert wurde, und sendet es automatisch nach:
 * beim Öffnen der App, wenn wieder Internet da ist, und jede Minute.
 */
export function OutboxBar() {
  const me = useTeamMe();
  const items = useOutbox(me?.email);
  const { refresh, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  async function flush(manual = false) {
    if (busy) return;
    setBusy(true);
    try {
      const sent = await flushOutbox();
      if (sent > 0) {
        toast(sent === 1 ? "1 gespeicherter Eintrag gesendet" : `${sent} gespeicherte Einträge gesendet`);
        refresh();
      } else if (manual && !navigator.onLine) toast("Immer noch kein Internet");
    } finally {
      setBusy(false);
    }
  }

  const count = items.length;
  useEffect(() => {
    if (!count) return;
    void flush();
    const onVis = () => document.visibilityState === "visible" && void flush();
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVis);
    const t = setInterval(() => navigator.onLine && void flush(), 60_000);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, me?.email]);

  if (!count) return null;
  return (
    <div className="mt-4 rounded-3xl bg-brand-100 p-4 ring-1 ring-brand-300" role="status">
      <div className="flex items-center gap-3">
        <CloudOff className="size-7 shrink-0 text-brand-700" />
        <div className="min-w-0 flex-1">
          <div className="font-extrabold text-brand-900">{count === 1 ? "1 Eintrag wartet auf Internet" : `${count} Einträge warten auf Internet`}</div>
          <div className="text-sm text-brand-800">Sicher auf dem Handy gespeichert. Wird automatisch gesendet.</div>
        </div>
        <button
          onClick={() => flush(true)}
          disabled={busy}
          className="press flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-white px-3 font-bold text-brand-700 shadow-sm"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : null} Senden
        </button>
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {items.map((it) => (
          <li key={it.id} className="rounded-xl bg-white/70 px-3 py-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-semibold">{describe(it)}</span>
              {it.error && (
                <button aria-label="Entfernen" onClick={() => setConfirm(it.id)} className="press grid size-9 place-items-center rounded-lg text-red-700">
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
            {it.error && <div className="mt-0.5 font-medium text-red-700">Nicht gesendet: {it.error}</div>}
            {confirm === it.id && (
              <div className="mt-2 flex items-center gap-2">
                <span className="flex-1 font-bold text-red-900">Wirklich entfernen? Er wird dann nicht gesendet.</span>
                <button onClick={() => setConfirm(null)} className="press min-h-10 rounded-lg px-2 font-bold text-stone-600">
                  Nein
                </button>
                <button
                  onClick={() => {
                    setConfirm(null);
                    void outboxRemove(it.id);
                  }}
                  className="press min-h-10 rounded-lg bg-red-600 px-3 font-bold text-white"
                >
                  Entfernen
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
