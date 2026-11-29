import { ASSET_CLASSES, type Account, type Position, type Snapshot } from "../../shared/types.ts";
import { snapshotOf } from "../../shared/portfolio.ts";
import type { AccountProvider } from "./AccountProvider.ts";

const now = () => new Date().toISOString();

function pos(
  symbol: string,
  name: string,
  quantity: number,
  unitCost: number,
  unitPrice: number,
  assetClass: Position["assetClass"],
): Position {
  return { symbol, name, quantity, unitCost, unitPrice, value: quantity * unitPrice, assetClass };
}

function withPositions(a: Omit<Account, "balance" | "currency" | "updatedAt">, cash = 0): Account {
  const invested = (a.positions ?? []).reduce((s, p) => s + p.value, 0);
  return { ...a, balance: invested + cash, currency: "EUR", updatedAt: now() };
}

function plain(a: Omit<Account, "currency" | "updatedAt">): Account {
  return { ...a, currency: "EUR", updatedAt: now() };
}

/** Patrimoine fictif mais réaliste, utilisé quand aucun connecteur n'est configuré. */
export function demoAccounts(): Account[] {
  return [
    plain({ id: "demo:cc", source: "demo", institution: "Banque Démo", name: "Compte courant", kind: "checking", balance: 3_412.58 }),
    plain({ id: "demo:livret-a", source: "demo", institution: "Banque Démo", name: "Livret A", kind: "savings", balance: 22_950 }),
    plain({ id: "demo:ldds", source: "demo", institution: "Banque Démo", name: "LDDS", kind: "savings", balance: 12_000 }),
    withPositions(
      {
        id: "demo:pea", source: "demo", institution: "Courtier Démo", name: "PEA", kind: "pea",
        positions: [
          pos("CW8", "Amundi MSCI World", 62, 412.3, 568.4, "stocks"),
          pos("PAEEM", "Amundi PEA Émergents", 410, 21.8, 24.95, "stocks"),
          pos("MC", "LVMH", 8, 702, 618.2, "stocks"),
          pos("AI", "Air Liquide", 25, 148.5, 176.3, "stocks"),
          pos("TTE", "TotalEnergies", 40, 58.1, 55.84, "stocks"),
        ],
      },
      1_204.12,
    ),
    withPositions({
      id: "demo:cto", source: "demo", institution: "Courtier Démo", name: "Compte-titres", kind: "cto",
      positions: [
        pos("VOO", "Vanguard S&P 500", 14, 395, 512.6, "stocks"),
        pos("AAPL", "Apple", 20, 151.2, 214.8, "stocks"),
        pos("MSFT", "Microsoft", 10, 298, 431.5, "stocks"),
      ],
    }),
    withPositions({
      id: "demo:av", source: "demo", institution: "Assureur Démo", name: "Assurance-vie", kind: "life_insurance",
      positions: [
        pos("FE", "Fonds euros", 1, 30_000, 31_870, "life_insurance"),
        pos("SCPI", "SCPI Immo Rendement", 60, 200, 186.5, "real_estate"),
        pos("UC-WLD", "UC Actions Monde", 140, 98, 121.4, "stocks"),
      ],
    }),
    withPositions({
      id: "demo:crypto", source: "demo", institution: "Plateforme Démo", name: "Crypto", kind: "crypto_exchange",
      positions: [
        pos("BTC", "Bitcoin", 0.142, 31_500, 82_400, "crypto"),
        pos("ETH", "Ethereum", 2.1, 1_850, 2_930, "crypto"),
        pos("SOL", "Solana", 18, 64, 148.2, "crypto"),
      ],
    }),
    plain({
      id: "demo:montre", source: "demo", institution: "Collection", name: "Rolex Submariner Date", kind: "watch",
      balance: 13_900, purchasePrice: 10_250, purchaseDate: "2021-06-12",
      details: { brand: "Rolex", model: "Submariner Date", reference: "126610LN" },
    }),
    plain({
      id: "demo:or", source: "demo", institution: "Coffre", name: "10 Napoléons 20 F", kind: "precious_metal",
      balance: 5_420, purchasePrice: 3_900, metal: { metal: "gold", grams: 64.5, purity: 0.9 },
    }),
    plain({ id: "demo:appart", source: "demo", institution: "Bien immobilier", name: "Appartement Lyon 3e", kind: "real_estate", balance: 248_000 }),
    plain({ id: "demo:pret", source: "demo", institution: "Banque Démo", name: "Prêt immobilier", kind: "loan", balance: -161_430 }),
  ];
}

/** Générateur pseudo-aléatoire déterministe pour un historique stable entre deux rechargements. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const VOLATILITY: Record<(typeof ASSET_CLASSES)[number], number> = {
  cash: 0.01, stocks: 0.025, life_insurance: 0.003, crypto: 0.08, real_estate: 0.004, other: 0.01,
  metals: 0.02, valuables: 0.01,
};
const WEEKLY_DRIFT: Record<(typeof ASSET_CLASSES)[number], number> = {
  cash: 0.003, stocks: 0.0025, life_insurance: 0.0006, crypto: 0.006, real_estate: 0.0006, other: 0,
  metals: 0.002, valuables: 0.001,
};

/** Historique hebdomadaire sur 3 ans, qui aboutit exactement aux soldes actuels. */
export function demoHistory(accounts: Account[], today = new Date()): Snapshot[] {
  const rand = rng(42);
  const weeks = 156;
  const end = snapshotOf(accounts, today.toISOString().slice(0, 10));
  const out: Snapshot[] = [end];
  let cur = structuredClone(end);
  for (let w = 1; w <= weeks; w++) {
    const d = new Date(today);
    d.setDate(d.getDate() - 7 * w);
    const prev = structuredClone(cur);
    prev.date = d.toISOString().slice(0, 10);
    for (const c of ASSET_CLASSES) {
      const shock = (rand() - 0.5) * 2 * VOLATILITY[c];
      prev.byClass[c] = Math.max(0, cur.byClass[c] / (1 + WEEKLY_DRIFT[c] + shock));
    }
    // Le capital restant dû diminue avec le temps : il était plus élevé dans le passé.
    prev.liabilities = cur.liabilities + 620;
    out.push(prev);
    cur = prev;
  }
  return out.reverse();
}

export class DemoProvider implements AccountProvider {
  readonly source = "demo";
  readonly label = "Données de démonstration";
  isConfigured() {
    return true;
  }
  describe() {
    return "Comptes fictifs affichés tant qu'aucune connexion réelle n'est configurée.";
  }
  async fetchAccounts() {
    return demoAccounts();
  }
}
