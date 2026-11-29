import { randomUUID } from "node:crypto";
import { ACCOUNT_KIND_LABELS, type Account, type AccountKind, type ManualAssetInput } from "../../shared/types.ts";
import type { JsonStore } from "../services/store.ts";
import type { AccountProvider } from "./AccountProvider.ts";

/** Biens saisis à la main : immobilier, PEA d'un courtier non couvert, prêt, etc. */
export class ManualProvider implements AccountProvider {
  readonly source = "manual";
  readonly label = "Saisie manuelle";
  constructor(private readonly store: JsonStore) {}

  isConfigured() {
    return true;
  }
  describe() {
    return "Biens et comptes que vous saisissez vous-même (immobilier, crédit, courtier non couvert).";
  }
  async fetchAccounts(): Promise<Account[]> {
    return [...this.store.read().manualAssets];
  }

  add(input: ManualAssetInput): Account {
    const account = toAccount(randomUUID(), input);
    this.store.update((d) => d.manualAssets.push(account));
    return account;
  }

  update(id: string, input: ManualAssetInput): Account | undefined {
    const account = toAccount(id, input);
    let found = false;
    this.store.update((d) => {
      d.manualAssets = d.manualAssets.map((a) => (a.id === `manual:${id}` ? ((found = true), account) : a));
    });
    return found ? account : undefined;
  }

  remove(id: string) {
    this.store.update((d) => {
      d.manualAssets = d.manualAssets.filter((a) => a.id !== `manual:${id}`);
    });
  }
}

export function validateManualInput(body: unknown): ManualAssetInput {
  const b = body as Partial<ManualAssetInput>;
  if (!b || typeof b.name !== "string" || !b.name.trim()) throw new Error("Nom requis");
  if (typeof b.balance !== "number" || !Number.isFinite(b.balance)) throw new Error("Montant invalide");
  if (typeof b.kind !== "string" || !(b.kind in ACCOUNT_KIND_LABELS)) throw new Error("Type invalide");
  return { name: b.name.trim().slice(0, 80), institution: b.institution?.slice(0, 80), kind: b.kind as AccountKind, balance: b.balance };
}

function toAccount(id: string, i: ManualAssetInput): Account {
  return {
    id: `manual:${id}`,
    source: "manual",
    institution: i.institution?.trim() || "Saisie manuelle",
    name: i.name,
    kind: i.kind,
    balance: i.kind === "loan" ? -Math.abs(i.balance) : i.balance,
    currency: "EUR",
    updatedAt: new Date().toISOString(),
  };
}
