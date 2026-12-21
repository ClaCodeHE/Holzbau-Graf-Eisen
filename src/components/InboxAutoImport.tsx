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
        ({ done, failed }) => {
          if (!alive) return;
          if (done) {
            toast(`${plural(done, "Datei", "Dateien")} von Mitarbeitern einsortiert`);
            refresh();
          } else if (failed) toast(`${plural(failed, "Datei", "Dateien")} aus dem Briefkasten ${failed === 1 ? "konnte" : "konnten"} nicht einsortiert werden – siehe Team`);
        },
        () => {
          /* z. B. kein Netz: beim nächsten Öffnen wieder */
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
