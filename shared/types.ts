/** Grandes classes d'actifs affichées dans la répartition. L'ordre est celui des couleurs. */
export const ASSET_CLASSES = [
  "cash",
  "stocks",
  "life_insurance",
  "metals",
  "real_estate",
  "valuables",
  "crypto",
  "other",
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  cash: "Liquidités",
  stocks: "Bourse",
  life_insurance: "Assurance-vie",
  crypto: "Crypto",
  real_estate: "Immobilier",
  valuables: "Biens de valeur",
  metals: "Or & métaux",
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
  | "watch"
  | "jewelry"
  | "art"
  | "wine"
  | "vehicle"
  | "collectible"
  | "precious_metal"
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
  watch: "Montre",
  jewelry: "Bijou",
  art: "Œuvre d'art",
  wine: "Vin & spiritueux",
  vehicle: "Véhicule",
  collectible: "Objet de collection",
  precious_metal: "Or & métaux précieux",
  loan: "Crédit",
  other: "Autre",
};

/** Une ligne d'un compte d'investissement (action, ETF, fonds, crypto…). */
export interface Position {
  /** Ticker Yahoo Finance pour les titres cotés (ex. CW8.PA), symbole crypto sinon. */
  symbol: string;
  isin?: string;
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
  /** Espèces d'un compte titres saisi à la main (le solde = espèces + lignes). */
  cash?: number;
  /** Bien de valeur : prix et date d'achat, pour afficher la plus-value. */
  purchasePrice?: number;
  purchaseDate?: string;
  /** Marque, modèle, référence (montre, véhicule, œuvre…). */
  details?: AssetDetails;
  /** Or et métaux : valorisés automatiquement au cours du jour. */
  metal?: MetalHolding;
  /** Bien immobilier : adresse, surface et estimation à partir des ventes publiques (DVF). */
  property?: PropertyInfo;
  estimate?: PropertyEstimate;
  /** Note libre (pense-bête : bail, garantie, conseiller…), gardée à part et ajoutée à l'affichage. */
  note?: string;
  updatedAt: string;
}

/** Longueur maximale d'une note sur un compte ou un bien. */
export const NOTE_MAX = 1000;

export type PropertyType = "apartment" | "house";
export const PROPERTY_TYPES: Record<PropertyType, string> = { apartment: "Appartement", house: "Maison" };

export interface PropertyInfo {
  /** Adresse saisie, puis adresse normalisée et commune trouvées par le géocodage. */
  address: string;
  label?: string;
  citycode?: string;
  lat?: number;
  lon?: number;
  surface: number;
  type: PropertyType;
  /** La valeur suit l'estimation (sinon, la valeur saisie à la main est gardée). */
  autoValue: boolean;
}

export interface PropertyEstimate {
  pricePerSqm: number;
  value: number;
  /** Nombre de ventes comparables retenues. */
  sales: number;
  /** « nearby » : ventes à moins d'un kilomètre ; « commune » : toute la commune. */
  scope: "nearby" | "commune";
  from: string;
  to: string;
  updatedAt: string;
}

export interface PropertyInput {
  address: string;
  surface: number;
  type: PropertyType;
  autoValue: boolean;
}

export interface AssetDetails {
  brand?: string;
  model?: string;
  reference?: string;
  year?: string;
}

export const METALS = { gold: "Or", silver: "Argent" } as const;
export type Metal = keyof typeof METALS;

export interface MetalHolding {
  metal: Metal;
  /** Poids total en grammes. */
  grams: number;
  /** Titre (pureté) : 0,999 pour un lingot, 0,900 pour un Napoléon… */
  purity: number;
}

/** Biens physiques dont on suit la valeur estimée et le prix d'achat. */
export const VALUABLE_KINDS: AccountKind[] = ["watch", "jewelry", "art", "wine", "vehicle", "collectible"];

/** Types de comptes saisis à la main qui peuvent contenir des lignes cotées. */
export const SECURITIES_KINDS: AccountKind[] = ["pea", "cto", "per", "life_insurance"];

export interface SecurityHit {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export interface PositionInput {
  symbol: string;
  name: string;
  isin?: string;
  quantity: number;
  unitCost?: number;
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
  /** Objectif de patrimoine net fixé par l'utilisateur, s'il y en a un. */
  goal?: number;
}

export interface ManualAssetInput {
  name: string;
  institution?: string;
  kind: AccountKind;
  /** Valeur, espèces (compte titres) ou capital restant dû (crédit). Ignoré pour l'or. */
  balance: number;
  purchasePrice?: number;
  purchaseDate?: string;
  details?: AssetDetails;
  metal?: MetalHolding;
  property?: PropertyInput;
}
