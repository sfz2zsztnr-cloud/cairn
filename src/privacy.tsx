import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { MASK } from "./format.ts";

const Ctx = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => {} });

const KEY = "cairn.hideAmounts";

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(KEY, hidden ? "1" : "0");
    } catch {
      /* stockage indisponible : on garde le choix en mémoire */
    }
  }, [hidden]);
  return <Ctx.Provider value={{ hidden, toggle: () => setHidden((h) => !h) }}>{children}</Ctx.Provider>;
}

export const usePrivacy = () => useContext(Ctx);

/** Affiche un montant formaté, ou un masque en mode discret. */
export function Amount({ value, format }: { value: number; format: (n: number) => string }) {
  const { hidden } = usePrivacy();
  return <span className="num">{hidden ? MASK : format(value)}</span>;
}
