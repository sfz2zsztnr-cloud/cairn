import { ACCOUNT_KIND_LABELS, type AccountKind } from "../shared/types.ts";

/** Présentation des types d'actifs : pictogramme, regroupement dans le sélecteur « + ». */
export const KIND_EMOJI: Record<AccountKind, string> = {
  checking: "💳",
  savings: "🐷",
  pea: "📈",
  cto: "📊",
  per: "🏖️",
  life_insurance: "🛡️",
  crypto_exchange: "🪙",
  crypto_wallet: "🔐",
  real_estate: "🏠",
  watch: "⌚",
  jewelry: "💍",
  art: "🖼️",
  wine: "🍷",
  vehicle: "🚗",
  collectible: "🏺",
  precious_metal: "🥇",
  loan: "🏦",
  other: "📦",
};

export const PICKER_GROUPS: { title: string; kinds: AccountKind[] }[] = [
  { title: "Biens de valeur", kinds: ["watch", "jewelry", "precious_metal", "art", "wine", "vehicle", "collectible"] },
  { title: "Placements", kinds: ["pea", "cto", "life_insurance", "per", "savings", "crypto_wallet"] },
  { title: "Immobilier et dettes", kinds: ["real_estate", "loan", "other"] },
];

export const kindLabel = (k: AccountKind) => ACCOUNT_KIND_LABELS[k];

/** Placeholder du nom selon le type, pour guider la saisie. */
export const NAME_HINT: Partial<Record<AccountKind, string>> = {
  watch: "Rolex Submariner",
  jewelry: "Bague solitaire",
  art: "Lithographie Miró",
  wine: "Cave : 24 bouteilles",
  vehicle: "Porsche 911 (992)",
  collectible: "Collection de cartes",
  precious_metal: "10 Napoléons 20 F",
  pea: "PEA",
  cto: "Compte-titres",
  life_insurance: "Assurance-vie",
  per: "PER",
  savings: "Livret A",
  real_estate: "Appartement Lyon 3e",
  loan: "Prêt immobilier",
  crypto_wallet: "Ledger",
};

/** Titres courants des pièces et lingots. */
export const PURITY_PRESETS = [
  { label: "Lingot / lingotin (999,9 ‰)", value: 0.9999 },
  { label: "Napoléon, Union latine (900 ‰)", value: 0.9 },
  { label: "Krugerrand, Souverain (916,7 ‰)", value: 0.9167 },
  { label: "Bijou or 18 carats (750 ‰)", value: 0.75 },
  { label: "Argent pur (999 ‰)", value: 0.999 },
];
