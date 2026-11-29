import { createContext, useContext, useState, type ReactNode } from "react";
import type { AccountKind } from "../shared/types.ts";

/** Panneaux globaux : ajout d'un actif et fiche d'un compte, ouvrables depuis n'importe quelle page. */
interface Ui {
  addOpen: boolean;
  addKind?: AccountKind;
  accountId?: string;
  openAdd: (kind?: AccountKind) => void;
  openAccount: (id: string) => void;
  close: () => void;
}

const Ctx = createContext<Ui>({ addOpen: false, openAdd: () => {}, openAccount: () => {}, close: () => {} });

export function UiProvider({ children }: { children: ReactNode }) {
  const [addOpen, setAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<AccountKind>();
  const [accountId, setAccountId] = useState<string>();
  return (
    <Ctx.Provider
      value={{
        addOpen,
        addKind,
        accountId,
        openAdd: (kind) => { setAccountId(undefined); setAddKind(kind); setAddOpen(true); },
        openAccount: (id) => { setAddOpen(false); setAccountId(id); },
        close: () => { setAddOpen(false); setAccountId(undefined); setAddKind(undefined); },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useUi = () => useContext(Ctx);
