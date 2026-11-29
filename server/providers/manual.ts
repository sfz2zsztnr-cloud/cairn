import {
  ACCOUNT_KIND_LABELS,
  SECURITIES_KINDS,
  type Account,
  type AccountKind,
  type ManualAssetInput,
  type Position,
  type PositionInput,
} from "../../shared/types.ts";
import { eurQuote } from "../services/quotes.ts";
import type { Store } from "../services/store.ts";
import type { AccountProvider } from "./AccountProvider.ts";

type Quote = (symbol: string) => Promise<number>;

/**
 * Biens saisis à la main : immobilier, crédit, et comptes titres d'un courtier sans
 * connexion possible (PEA Bourse Direct…). Pour ces derniers, on saisit les lignes une
 * fois ; les cours sont mis à jour automatiquement à chaque synchronisation.
 */
export class ManualProvider implements AccountProvider {
  readonly source = "manual";
  readonly label = "Saisie manuelle";
  constructor(private readonly store: Store, private readonly quote: Quote = eurQuote) {}

  isConfigured() {
    return true;
  }
  describe() {
    return "Biens et comptes que vous saisissez vous-même ; cours des lignes mis à jour automatiquement.";
  }

  async fetchAccounts(): Promise<Account[]> {
    const accounts = (await this.store.read()).manualAssets;
    const refreshed = await Promise.all(accounts.map((a) => this.revalue(a)));
    // Mémorise les derniers cours obtenus : ils servent de secours si la source est indisponible.
    if (refreshed.some((a, i) => a.balance !== accounts[i].balance)) {
      await this.store.update((d) => {
        d.manualAssets = d.manualAssets.map((a) => refreshed.find((r) => r.id === a.id) ?? a);
      });
    }
    return refreshed;
  }

  private async revalue(a: Account): Promise<Account> {
    if (!a.positions?.length) return a;
    const positions: Position[] = await Promise.all(
      a.positions.map(async (p) => {
        const unitPrice = await this.quote(p.symbol).catch(() => p.unitPrice);
        return { ...p, unitPrice, value: unitPrice * p.quantity };
      }),
    );
    const invested = positions.reduce((s, p) => s + p.value, 0);
    return { ...a, positions, balance: (a.cash ?? 0) + invested, updatedAt: new Date().toISOString() };
  }

  async add(input: ManualAssetInput): Promise<Account> {
    const account = toAccount(crypto.randomUUID(), input);
    await this.store.update((d) => {
      d.manualAssets.push(account);
    });
    return account;
  }

  async update(id: string, input: ManualAssetInput): Promise<Account | undefined> {
    return this.mutate(id, (a) => {
      const next = toAccount(id, input);
      return holdsSecurities(next.kind) ? recompute({ ...next, positions: a.positions }) : next;
    });
  }

  async remove(id: string) {
    await this.store.update((d) => {
      d.manualAssets = d.manualAssets.filter((a) => a.id !== `manual:${id}`);
    });
  }

  /** Ajoute une ligne, ou remplace celle qui a le même symbole. */
  async upsertPosition(id: string, input: PositionInput): Promise<Account | undefined> {
    const unitPrice = await this.quote(input.symbol).catch(() => {
      throw new Error(`Aucun cours trouvé pour ${input.symbol}. Vérifiez le titre choisi.`);
    });
    return this.mutate(id, (a) => {
      if (!holdsSecurities(a.kind)) throw new Error("Ce type de compte ne contient pas de lignes.");
      const position: Position = {
        symbol: input.symbol,
        isin: input.isin,
        name: input.name,
        quantity: input.quantity,
        unitCost: input.unitCost,
        unitPrice,
        value: unitPrice * input.quantity,
        assetClass: a.kind === "life_insurance" ? "life_insurance" : "stocks",
      };
      const positions = [...(a.positions ?? []).filter((p) => p.symbol !== input.symbol), position];
      // Compte créé avant le suivi par lignes : son montant global est remplacé par le détail.
      return recompute({ ...a, cash: a.cash ?? 0, positions });
    });
  }

  async removePosition(id: string, symbol: string) {
    return this.mutate(id, (a) => recompute({ ...a, positions: (a.positions ?? []).filter((p) => p.symbol !== symbol) }));
  }

  private async mutate(id: string, fn: (a: Account) => Account): Promise<Account | undefined> {
    let result: Account | undefined;
    await this.store.update((d) => {
      d.manualAssets = d.manualAssets.map((a) => (a.id === `manual:${id}` ? (result = fn(a)) : a));
    });
    return result;
  }
}

const holdsSecurities = (k: AccountKind) => SECURITIES_KINDS.includes(k);

function recompute(a: Account): Account {
  const invested = (a.positions ?? []).reduce((s, p) => s + p.value, 0);
  return { ...a, balance: (a.cash ?? 0) + invested, updatedAt: new Date().toISOString() };
}

export function validateManualInput(body: unknown): ManualAssetInput {
  const b = body as Partial<ManualAssetInput>;
  if (!b || typeof b.name !== "string" || !b.name.trim()) throw new Error("Nom requis");
  if (typeof b.balance !== "number" || !Number.isFinite(b.balance)) throw new Error("Montant invalide");
  if (typeof b.kind !== "string" || !(b.kind in ACCOUNT_KIND_LABELS)) throw new Error("Type invalide");
  return { name: b.name.trim().slice(0, 80), institution: b.institution?.slice(0, 80), kind: b.kind as AccountKind, balance: b.balance };
}

export function validatePositionInput(body: unknown): PositionInput {
  const b = body as Partial<PositionInput>;
  if (!b || typeof b.symbol !== "string" || !/^[\w.\-^=]{1,20}$/.test(b.symbol)) throw new Error("Titre invalide");
  if (typeof b.quantity !== "number" || !(b.quantity > 0)) throw new Error("Quantité invalide");
  if (b.unitCost !== undefined && (typeof b.unitCost !== "number" || b.unitCost < 0)) throw new Error("PRU invalide");
  return {
    symbol: b.symbol,
    name: (typeof b.name === "string" && b.name.trim() ? b.name : b.symbol).slice(0, 80),
    isin: typeof b.isin === "string" ? b.isin.slice(0, 12) : undefined,
    quantity: b.quantity,
    unitCost: b.unitCost,
  };
}

function toAccount(id: string, i: ManualAssetInput): Account {
  const securities = holdsSecurities(i.kind);
  return {
    id: `manual:${id}`,
    source: "manual",
    institution: i.institution?.trim() || "Saisie manuelle",
    name: i.name,
    kind: i.kind,
    balance: i.kind === "loan" ? -Math.abs(i.balance) : i.balance,
    ...(securities ? { cash: i.balance, positions: [] } : {}),
    currency: "EUR",
    updatedAt: new Date().toISOString(),
  };
}
