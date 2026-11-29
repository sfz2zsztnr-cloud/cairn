/** Grandes classes d'actifs affichées dans la répartition. L'ordre est celui des couleurs. */
export const ASSET_CLASSES = [
  "cash",
  "stocks",
  "life_insurance",
  "crypto",
  "real_estate",
  "other",
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  cash: "Liquidités",
  stocks: "Bourse",
  life_insurance: "Assurance-vie",
  crypto: "Crypto",
  real_estate: "Immobilier",
  other: "Autres",
};

export type AccountKind =
  | "checking"
  | "savings"
  | "pea"
  | "cto"
  | "per"
  | "life_insurance"
  | "crypto_exchange"
  | "crypto_wallet"
  | "real_estate"
  | "loan"
  | "other";

export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  checking: "Compte courant",
  savings: "Épargne",
  pea: "PEA",
  cto: "Compte-titres",
  per: "PER",
  life_insurance: "Assurance-vie",
  crypto_exchange: "Plateforme crypto",
  crypto_wallet: "Portefeuille crypto",
  real_estate: "Bien immobilier",
  loan: "Crédit",
  other: "Autre",
};

/** Une ligne d'un compte d'investissement (action, ETF, fonds, crypto…). */
export interface Position {
  symbol: string;
  name: string;
  quantity: number;
  /** Prix de revient unitaire, si connu. */
  unitCost?: number;
  unitPrice: number;
  /** Valeur en EUR. */
  value: number;
  assetClass: AssetClass;
}

export interface Account {
  id: string;
  /** Source qui fournit ce compte : demo, enablebanking, kraken, binance, manual. */
  source: string;
  institution: string;
  name: string;
  kind: AccountKind;
  /** Solde en EUR. Négatif pour un crédit. */
  balance: number;
  currency: "EUR";
  positions?: Position[];
  updatedAt: string;
}

export interface Snapshot {
  /** Date au format AAAA-MM-JJ. */
  date: string;
  byClass: Record<AssetClass, number>;
  liabilities: number;
}

export interface ConnectionStatus {
  source: string;
  label: string;
  configured: boolean;
  readOnly: true;
  detail: string;
  lastError?: string;
}

export interface PortfolioResponse {
  demo: boolean;
  accounts: Account[];
  history: Snapshot[];
  connections: ConnectionStatus[];
  syncedAt: string;
}

export interface ManualAssetInput {
  name: string;
  institution?: string;
  kind: AccountKind;
  balance: number;
}
