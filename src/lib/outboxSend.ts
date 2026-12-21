/** Verbindet den Ausgang (Offline-Warteschlange) mit der Datenbank. */
import { getTeamMe, isOfflineError, team, type TimeInput } from "../data/team";
import { outboxAdd, outboxFlush, type OutItem } from "./outbox";

async function sendItem(it: OutItem) {
  if (it.kind === "file")
    await team.send({ id: it.id, customer: it.customer, job: it.job, categoryId: it.categoryId, file: it.blob, fileName: it.fileName, onProgress: () => {} });
  else await team.addTime(it.entry);
}

/** Alles Wartende senden (wenn Internet da ist). Gibt die Zahl der gesendeten Einträge zurück. */
export function flushOutbox(): Promise<number> {
  const me = getTeamMe();
  if (!me) return Promise.resolve(0);
  return outboxFlush(me.email, sendItem, isOfflineError);
}

/**
 * Stunden speichern: sofort senden, ohne Internet in den Ausgang.
 * Gibt true zurück, wenn der Eintrag erst später gesendet wird.
 */
export async function saveTimeOrQueue(entry: TimeInput): Promise<boolean> {
  try {
    await team.addTime(entry);
    return false;
  } catch (e) {
    if (!isOfflineError(e)) throw e;
    await outboxAdd({ id: entry.id, kind: "time", owner: getTeamMe()?.email ?? "?", createdAt: new Date().toISOString(), entry });
    return true;
  }
}
