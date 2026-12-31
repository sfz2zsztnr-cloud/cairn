const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Au-delà, les données affichées sont rechargées quand on revient dans l'app. */
export const RELOAD_AFTER_MS = 60 * MINUTE;

/** Âge des données ; 0 si la date est illisible ou dans le futur (horloges décalées). */
function age(syncedAt: string, now: number): number {
  return Math.max(0, now - Date.parse(syncedAt)) || 0;
}

/** Vrai si les données ont plus d'une heure : il faut les recharger au retour dans l'app. */
export function needsReload(syncedAt: string, now = Date.now()): boolean {
  return age(syncedAt, now) >= RELOAD_AFTER_MS;
}

/** « à l'instant », « il y a 12 min », « il y a 3 h », « il y a 2 jours ». */
export function relativeAge(syncedAt: string, now = Date.now()): string {
  const ms = age(syncedAt, now);
  const minutes = Math.floor(ms / MINUTE);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (ms < DAY) return `il y a ${Math.floor(minutes / 60)} h`;
  const days = Math.floor(ms / DAY);
  return `il y a ${days} jour${days > 1 ? "s" : ""}`;
}
