import { useEffect, useState } from "react";
import { relativeAge } from "../../shared/freshness.ts";

/** « Mis à jour il y a 12 min » sous le titre, sur téléphone ; le texte avance tout seul. */
export function Freshness({ syncedAt, syncing }: { syncedAt: string; syncing: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const redraw = () => tick((n) => n + 1);
    const timer = setInterval(redraw, 60_000);
    document.addEventListener("visibilitychange", redraw);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", redraw);
    };
  }, []);
  return <span className="freshness muted">{syncing ? "Mise à jour…" : `Mis à jour ${relativeAge(syncedAt)}`}</span>;
}
