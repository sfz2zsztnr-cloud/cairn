import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { needsReload } from "../shared/freshness.ts";
import type { PortfolioResponse } from "../shared/types.ts";
import { api } from "./api.ts";

interface State {
  data?: PortfolioResponse;
  error?: string;
  loading: boolean;
  syncing: boolean;
  refresh: (force?: boolean) => Promise<void>;
}

const Ctx = createContext<State>({ loading: true, syncing: false, refresh: async () => {} });

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PortfolioResponse>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async (force = false) => {
    setSyncing(force);
    try {
      setData(force ? await api.sync() : await api.portfolio());
      setError(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Sur iPhone, l'app ajoutée à l'écran d'accueil reste ouverte en arrière-plan avec d'anciens
  // chiffres : au retour, on les recharge s'ils ont plus d'une heure. En cas d'échec (pas de
  // réseau), on garde l'affichage tel quel, son âge restant visible sous le titre.
  const syncedAt = data?.syncedAt;
  useEffect(() => {
    if (!syncedAt) return;
    let busy = false;
    const onReturn = () => {
      if (document.visibilityState !== "visible" || busy || !needsReload(syncedAt)) return;
      busy = true;
      setSyncing(true);
      api.portfolio()
        .then((fresh) => { setData(fresh); setError(undefined); })
        .catch(() => undefined)
        .finally(() => { busy = false; setSyncing(false); });
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [syncedAt]);

  return <Ctx.Provider value={{ data, error, loading, syncing, refresh }}>{children}</Ctx.Provider>;
}

export const usePortfolio = () => useContext(Ctx);
