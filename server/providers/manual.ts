import {
  ACCOUNT_KIND_LABELS,
  METALS,
  SECURITIES_KINDS,
  type AssetDetails,
  type MetalHolding,
  type Account,
  type AccountKind,
  type ManualAssetInput,
  type Position,
  type PositionInput,
  type PropertyInput,
} from "../../shared/types.ts";
import { eurQuote } from "../services/quotes.ts";
import { estimateProperty, type EstimateProperty } from "../services/realEstate.ts";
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
  constructor(
    private readonly store: Store,
    private readonly quote: Quote = eurQuote,
    private readonly estimate: EstimateProperty = estimateProperty,
  ) {}

  isConfigured() {
    return true;
  }
  describe() {
    return "Biens et comptes que vous saisissez vous-même ; cours des lignes mis à jour automatiquement.";
  }

  async fetchAccounts(): Promise<Account[]> {
    const accounts = (await this.store.read()).manualAssets;
    const refreshed = await Promise.all(accounts.map((a) => this.revalue(a)));
    // Un seul bien immobilier ré-estimé par synchro (une fois par mois) : le calcul reste léger.
    const stale = refreshed.findIndex((a) => a.property?.autoValue && isStale(a.estimate?.updatedAt));
    if (stale !== -1) refreshed[stale] = await this.valueProperty(refreshed[stale]).catch(() => refreshed[stale]);
    // Mémorise les derniers cours obtenus : ils servent de secours si la source est indisponible.
    if (refreshed.some((a, i) => a.balance !== accounts[i].balance || a.estimate !== accounts[i].estimate)) {
      await this.store.update((d) => {
        d.manualAssets = d.manualAssets.map((a) => refreshed.find((r) => r.id === a.id) ?? a);
      });
    }
    return refreshed;
  }

  private async revalue(a: Account): Promise<Account> {
    if (a.metal) {
      const perGram = await this.metalPricePerGram(a.metal.metal).catch(() => undefined);
      if (perGram === undefined) return a; // garde la dernière valeur connue
      return { ...a, balance: round2(a.metal.grams * a.metal.purity * perGram), updatedAt: new Date().toISOString() };
    }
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

  /** Cours au comptant en EUR par gramme de métal pur (contrats à terme COMEX, en USD l'once). */
  private async metalPricePerGram(metal: MetalHolding["metal"]): Promise<number> {
    const perOunce = await this.quote(metal === "gold" ? "GC=F" : "SI=F");
    return perOunce / 31.1034768;
  }

  /**
   * Estime un bien à partir des ventes DVF autour de son adresse. L'estimation est réutilisée
   * pendant un mois si l'adresse et le type n'ont pas changé (seule la surface est recalculée).
   */
  private async valueProperty(a: Account, previous?: Account): Promise<Account> {
    const p = a.property;
    if (!p) return a;
    const prev = previous?.property;
    const same = prev && prev.address === p.address && prev.type === p.type && previous?.estimate;
    let next: Account;
    if (same && previous?.estimate && !isStale(previous.estimate.updatedAt)) {
      const e = previous.estimate;
      next = {
        ...a,
        property: { ...p, label: prev.label, citycode: prev.citycode, lat: prev.lat, lon: prev.lon },
        estimate: { ...e, value: roundValue(e.pricePerSqm * p.surface) },
      };
    } else {
      const { place, estimate } = await this.estimate({ address: p.address, surface: p.surface, type: p.type });
      next = { ...a, property: { ...p, ...place }, estimate, updatedAt: new Date().toISOString() };
    }
    return p.autoValue && next.estimate ? { ...next, balance: next.estimate.value } : next;
  }

  /** Estimation d'un bien avant de l'enregistrer (aperçu dans le formulaire). */
  previewProperty(input: PropertyInput) {
    return this.estimate(input);
  }

  async add(input: ManualAssetInput): Promise<Account> {
    const account = await this.withPropertyEstimate(await this.revalue(toAccount(crypto.randomUUID(), input)));
    await this.store.update((d) => {
      d.manualAssets.push(account);
    });
    return account;
  }

  /** En valeur automatique, une estimation impossible bloque l'enregistrement (pas de valeur à 0 €). */
  private async withPropertyEstimate(a: Account, previous?: Account): Promise<Account> {
    if (!a.property) return a;
    try {
      return await this.valueProperty(a, previous);
    } catch (e) {
      if (!a.property.autoValue) return a;
      const msg = e instanceof Error ? e.message : String(e);
      throw new Error(`Estimation impossible : ${msg} Vous pouvez décocher « Valeur estimée automatiquement » et saisir la valeur.`);
    }
  }

  async update(id: string, input: ManualAssetInput): Promise<Account | undefined> {
    const previous = (await this.store.read()).manualAssets.find((a) => a.id === `manual:${id}`);
    if (!previous) return undefined;
    const draft = await this.withPropertyEstimate(toAccount(id, input), previous);
    const updated = await this.mutate(id, (a) =>
      holdsSecurities(draft.kind) ? recompute({ ...draft, positions: a.positions }) : draft,
    );
    if (!updated?.metal) return updated;
    const valued = await this.revalue(updated);
    return this.mutate(id, () => valued);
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

const round2 = (n: number) => Math.round(n * 100) / 100;
const roundValue = (n: number) => Math.round(n / 100) * 100;
const MONTH = 30 * 24 * 3600_000;
const isStale = (iso?: string) => !iso || Date.now() - Date.parse(iso) > MONTH;
const text = (v: unknown, max = 80) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const positive = (v: unknown, label: string) => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error(`${label} invalide`);
  return v;
};

export function validateManualInput(body: unknown): ManualAssetInput {
  const b = body as Partial<ManualAssetInput>;
  if (!b || typeof b.name !== "string" || !b.name.trim()) throw new Error("Nom requis");
  if (typeof b.kind !== "string" || !(b.kind in ACCOUNT_KIND_LABELS)) throw new Error("Type invalide");
  const kind = b.kind as AccountKind;

  let metal: MetalHolding | undefined;
  if (kind === "precious_metal") {
    const m = b.metal as Partial<MetalHolding> | undefined;
    if (!m || !(String(m.metal) in METALS)) throw new Error("Métal invalide");
    if (typeof m.grams !== "number" || !(m.grams > 0)) throw new Error("Poids invalide");
    if (typeof m.purity !== "number" || !(m.purity > 0 && m.purity <= 1)) throw new Error("Titre invalide");
    metal = { metal: m.metal as MetalHolding["metal"], grams: m.grams, purity: m.purity };
  } else if (typeof b.balance !== "number" || !Number.isFinite(b.balance)) {
    throw new Error("Montant invalide");
  }

  const d = (b.details ?? {}) as AssetDetails;
  const details: AssetDetails = {
    brand: text(d.brand, 40), model: text(d.model, 60), reference: text(d.reference, 40), year: text(d.year, 4),
  };
  const property =
    kind === "real_estate" && text((b.property as Partial<PropertyInput> | undefined)?.address)
      ? validatePropertyInput(b.property)
      : undefined;

  const purchaseDate = text(b.purchaseDate, 10);
  if (purchaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate)) throw new Error("Date d'achat invalide");

  return {
    name: b.name.trim().slice(0, 80),
    institution: text(b.institution),
    kind,
    balance: typeof b.balance === "number" && Number.isFinite(b.balance) ? b.balance : 0,
    purchasePrice: positive(b.purchasePrice, "Prix d'achat"),
    purchaseDate,
    details: Object.values(details).some(Boolean) ? details : undefined,
    metal,
    property,
  };
}

export function validatePropertyInput(body: unknown): PropertyInput {
  const p = (body ?? {}) as Partial<PropertyInput>;
  const address = text(p.address, 160);
  if (!address || address.length < 5) throw new Error("Adresse requise");
  if (typeof p.surface !== "number" || !(p.surface >= 9 && p.surface <= 2000)) throw new Error("Surface invalide (en m²)");
  if (p.type !== "apartment" && p.type !== "house") throw new Error("Type de bien invalide");
  return { address, surface: p.surface, type: p.type, autoValue: p.autoValue !== false };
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
    // L'or est valorisé au cours ; en attendant le premier cours, on part du prix d'achat.
    balance: i.kind === "loan" ? -Math.abs(i.balance) : i.metal ? (i.purchasePrice ?? 0) : i.balance,
    ...(securities ? { cash: i.balance, positions: [] } : {}),
    ...(i.purchasePrice !== undefined ? { purchasePrice: i.purchasePrice } : {}),
    ...(i.purchaseDate ? { purchaseDate: i.purchaseDate } : {}),
    ...(i.details ? { details: i.details } : {}),
    ...(i.metal ? { metal: i.metal } : {}),
    ...(i.property ? { property: { ...i.property } } : {}),
    currency: "EUR",
    updatedAt: new Date().toISOString(),
  };
}
