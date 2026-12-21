import { useEffect } from "react";
import { useTeamMe } from "../data/team";
import { useApp } from "../lib/appContext";
import { importInbox } from "../lib/inboxImport";
import { plural } from "../lib/format";

/**
 * Chef-App: beim Öffnen (und wenn die App wieder in den Vordergrund kommt)
 * automatisch alles aus dem Briefkasten in OneDrive einsortieren.
 */
export function InboxAutoImport() {
  const me = useTeamMe();
  const { toast, refresh } = useApp();
  const chef = me?.role === "chef";

  useEffect(() => {
    if (!chef) return;
    let alive = true;
    const go = () => {
      if (document.visibilityState !== "visible") return;
      importInbox().then(
        ({ done, failed, lastError }) => {
          if (!alive) return;
          if (done) {
            toast(`${plural(done, "Datei", "Dateien")} von Mitarbeitern einsortiert`);
            refresh();
          } else if (failed) toast(`Briefkasten: ${plural(failed, "Datei", "Dateien")} nicht einsortiert – ${lastError}`);
        },
        (e: unknown) => {
          // Kein Netz: still, beim nächsten Öffnen wieder. Andere Fehler anzeigen.
          const m = e instanceof Error ? e.message : String(e);
          if (alive && !/Verbindung/.test(m)) toast(`Briefkasten: ${m}`);
        },
      );
    };
    go();
    document.addEventListener("visibilitychange", go);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", go);
    };
  }, [chef, toast, refresh]);

  return null;
}
