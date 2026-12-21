import { useEffect, useState } from "react";

/** Ist die App auf dem Handy gespeichert (startet ohne Internet)? null = wird geprüft / nicht möglich. */
export function useOfflineReady(): boolean | null {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!("serviceWorker" in navigator) || !("caches" in window)) return alive && setReady(false);
      const reg = await navigator.serviceWorker.getRegistration();
      const names = (await caches.keys()).filter((n) => n.startsWith("bga-app-"));
      if (alive) setReady(!!reg?.active && names.length > 0);
    })().catch(() => alive && setReady(false));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}
