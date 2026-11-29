import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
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

  return <Ctx.Provider value={{ data, error, loading, syncing, refresh }}>{children}</Ctx.Provider>;
}

export const usePortfolio = () => useContext(Ctx);
