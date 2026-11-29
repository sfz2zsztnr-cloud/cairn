import { ACCOUNT_KIND_LABELS, type Account, type AccountKind, type ManualAssetInput } from "../../shared/types.ts";
import type { Store } from "../services/store.ts";
import type { AccountProvider } from "./AccountProvider.ts";

/** Biens saisis à la main : immobilier, PEA d'un courtier non couvert, prêt, etc. */
export class ManualProvider implements AccountProvider {
  readonly source = "manual";
  readonly label = "Saisie manuelle";
  constructor(private readonly store: Store) {}

  isConfigured() {
    return true;
  }
  describe() {
    return "Biens et comptes que vous saisissez vous-même (immobilier, crédit, courtier non couvert).";
  }
  async fetchAccounts(): Promise<Account[]> {
    return [...(await this.store.read()).manualAssets];
  }

  async add(input: ManualAssetInput): Promise<Account> {
    const account = toAccount(crypto.randomUUID(), input);
    await this.store.update((d) => {
      d.manualAssets.push(account);
    });
    return account;
  }

  async update(id: string, input: ManualAssetInput): Promise<Account | undefined> {
    const account = toAccount(id, input);
    let found = false;
    await this.store.update((d) => {
      d.manualAssets = d.manualAssets.map((a) => (a.id === `manual:${id}` ? ((found = true), account) : a));
    });
    return found ? account : undefined;
  }

  async remove(id: string) {
    await this.store.update((d) => {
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
