import {
  ACCOUNT_KIND_LABELS,
  ASSET_CLASSES,
  VALUABLE_KINDS,
  type Account,
  type AccountKind,
  type AssetClass,
  type Position,
  type Snapshot,
} from "./types.ts";

const KIND_TO_CLASS: Record<AccountKind, AssetClass> = {
  checking: "cash",
  savings: "cash",
  pea: "stocks",
  cto: "stocks",
  per: "stocks",
  life_insurance: "life_insurance",
  crypto_exchange: "crypto",
  crypto_wallet: "crypto",
  real_estate: "real_estate",
  watch: "valuables",
  jewelry: "valuables",
  art: "valuables",
  wine: "valuables",
  vehicle: "valuables",
  collectible: "valuables",
  precious_metal: "metals",
  loan: "other",
  other: "other",
};

export function assetClassOf(kind: AccountKind): AssetClass {
  return KIND_TO_CLASS[kind];
}

export function emptyByClass(): Record<AssetClass, number> {
  return Object.fromEntries(ASSET_CLASSES.map((c) => [c, 0])) as Record<AssetClass, number>;
}

/**
 * Répartit les actifs par classe. Un compte qui détaille ses lignes est ventilé
 * ligne par ligne (un PEA peut contenir des liquidités) ; sinon tout le solde
 * va à la classe du type de compte. Les crédits sont exclus (ce sont des passifs).
 */
export function allocationByClass(accounts: Account[]): Record<AssetClass, number> {
  const out = emptyByClass();
  for (const a of accounts) {
    if (a.kind === "loan") continue;
    const positions = a.positions ?? [];
    const invested = positions.reduce((s, p) => s + p.value, 0);
    for (const p of positions) out[p.assetClass] += p.value;
    const rest = a.balance - invested;
    if (rest !== 0) out[positions.length ? "cash" : assetClassOf(a.kind)] += rest;
  }
  return out;
}

export interface Totals {
  assets: number;
  liabilities: number;
  net: number;
}

export function totals(accounts: Account[]): Totals {
  let assets = 0;
  let liabilities = 0;
  for (const a of accounts) {
    if (a.kind === "loan") liabilities += Math.abs(a.balance);
    else assets += a.balance;
  }
  return { assets, liabilities, net: assets - liabilities };
}

export function snapshotOf(accounts: Account[], date: string): Snapshot {
  return { date, byClass: allocationByClass(accounts), liabilities: totals(accounts).liabilities };
}

export function netOf(s: Snapshot): number {
  return ASSET_CLASSES.reduce((sum, c) => sum + (s.byClass[c] ?? 0), 0) - s.liabilities;
}

/**
 * Plus-value latente : lignes dont le prix de revient est connu, et biens
 * (montres, or, immobilier…) dont le prix d'achat est renseigné.
 */
export function unrealizedGain(accounts: Account[]): { gain: number; cost: number } {
  let gain = 0;
  let cost = 0;
  for (const a of accounts) {
    if (a.purchasePrice !== undefined && !a.positions?.length && a.kind !== "loan") {
      cost += a.purchasePrice;
      gain += a.balance - a.purchasePrice;
    }
    for (const p of a.positions ?? []) {
      if (p.unitCost === undefined) continue;
      const c = p.unitCost * p.quantity;
      cost += c;
      gain += p.value - c;
    }
  }
  return { gain, cost };
}

/** Périodes de la courbe. « AN » = depuis le 1er janvier de l'année en cours. */
export type Range = "1M" | "6M" | "AN" | "1A" | "TOUT";

export function filterHistory(history: Snapshot[], range: Range, today = new Date()): Snapshot[] {
  if (range === "TOUT") return history;
  if (range === "AN") return yearToDate(history, today);
  const months = range === "1M" ? 1 : range === "6M" ? 6 : 12;
  const from = new Date(today);
  from.setMonth(from.getMonth() - months);
  const iso = from.toISOString().slice(0, 10);
  return history.filter((s) => s.date >= iso);
}

/**
 * Série depuis le 1er janvier : les points de l'année en cours, précédés du dernier point
 * de l'année précédente (le patrimoine au 31 décembre) quand il existe, pour que la
 * variation parte bien du début de l'année.
 */
export function yearToDate(history: Snapshot[], today = new Date()): Snapshot[] {
  const start = `${today.getFullYear()}-01-01`;
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const thisYear = sorted.filter((s) => s.date >= start);
  const before = sorted.filter((s) => s.date < start).at(-1);
  return before ? [before, ...thisYear] : thisYear;
}

/** Variation absolue et relative du patrimoine net entre le début et la fin d'une série. */
export function change(history: Snapshot[]): { abs: number; pct: number } {
  if (history.length < 2) return { abs: 0, pct: 0 };
  const first = netOf(history[0]);
  const last = netOf(history[history.length - 1]);
  return { abs: last - first, pct: first === 0 ? 0 : (last - first) / Math.abs(first) };
}

/** Remplace ou ajoute le point du jour dans l'historique (un point par jour). */
export function upsertSnapshot(history: Snapshot[], snap: Snapshot): Snapshot[] {
  const rest = history.filter((s) => s.date !== snap.date);
  return [...rest, snap].sort((a, b) => a.date.localeCompare(b.date));
}

export interface ClassChange {
  /** Classe d'actifs, ou « liabilities » pour les dettes. */
  key: AssetClass | "liabilities";
  /** Effet sur le patrimoine net : une dette qui baisse compte en positif. */
  abs: number;
}

/**
 * Décompose la variation du patrimoine net sur une série par classe d'actifs
 * (et dettes). La somme des effets égale `change(history).abs`. Les classes sans
 * variation sont omises ; le reste est trié du plus fort au plus faible effet.
 */
export function changeByClass(history: Snapshot[]): ClassChange[] {
  if (history.length < 2) return [];
  const first = history[0];
  const last = history[history.length - 1];
  const out: ClassChange[] = ASSET_CLASSES.map((c) => ({ key: c, abs: (last.byClass[c] ?? 0) - (first.byClass[c] ?? 0) }));
  out.push({ key: "liabilities", abs: first.liabilities - last.liabilities });
  return out.filter((c) => Math.abs(c.abs) >= 0.5).sort((a, b) => Math.abs(b.abs) - Math.abs(a.abs));
}

export interface PositionRow extends Position {
  /** Identifiant stable : compte + symbole. */
  key: string;
  account: string;
  institution: string;
  /** Prix de revient total, si le PRU est connu. */
  cost?: number;
  gain?: number;
  gainPct?: number;
  /** Poids de la ligne dans l'ensemble des lignes investies (hors liquidités), entre 0 et 1. */
  weight: number;
}

/**
 * Aplatit les lignes de tous les comptes (hors liquidités) avec leur prix de
 * revient, leur plus-value et leur poids dans le total investi.
 */
export function positionRows(accounts: Account[]): PositionRow[] {
  const rows = accounts.flatMap((a) =>
    (a.positions ?? [])
      .filter((p) => p.assetClass !== "cash")
      .map((p) => {
        const cost = p.unitCost !== undefined ? p.unitCost * p.quantity : undefined;
        const gain = cost !== undefined ? p.value - cost : undefined;
        return {
          ...p,
          key: `${a.id}:${p.symbol}`,
          account: a.name,
          institution: a.institution,
          cost,
          gain,
          gainPct: cost ? gain! / cost : undefined,
          weight: 0,
        };
      }),
  );
  const total = rows.reduce((s, r) => s + r.value, 0);
  for (const r of rows) r.weight = total > 0 ? r.value / total : 0;
  return rows;
}

export interface RowsSummary {
  value: number;
  /** Prix de revient et plus-value des seules lignes dont le PRU est connu. */
  cost: number;
  gain: number;
  /** Plus-value relative au prix de revient, si au moins un PRU est connu. */
  gainPct?: number;
  /** Part de ces lignes dans l'ensemble des placements, entre 0 et 1. */
  weight: number;
  /** Nombre de lignes sans PRU, donc absentes du prix de revient et de la plus-value. */
  withoutCost: number;
}

/** Totaux d'un ensemble de lignes (toutes, ou celles d'une classe d'actifs). */
export function summarizeRows(rows: PositionRow[]): RowsSummary {
  const sum = (pick: (r: PositionRow) => number | undefined) => rows.reduce((s, r) => s + (pick(r) ?? 0), 0);
  const cost = sum((r) => r.cost);
  const gain = sum((r) => r.gain);
  return {
    value: sum((r) => r.value),
    cost,
    gain,
    gainPct: cost > 0 ? gain / cost : undefined,
    weight: sum((r) => r.weight),
    withoutCost: rows.filter((r) => r.cost === undefined).length,
  };
}

/**
 * Plus-value latente des lignes d'un compte (PEA, compte-titres, crypto…), hors liquidités.
 * Absente si aucune ligne n'a de PRU : il n'y a alors rien à comparer.
 */
export function accountLinesGain(account: Account): (RowsSummary & { gainPct: number }) | undefined {
  const sum = summarizeRows(positionRows([account]));
  return sum.gainPct === undefined ? undefined : { ...sum, gainPct: sum.gainPct };
}

export interface MonthChange {
  /** Mois au format AAAA-MM. */
  month: string;
  /** Variation du patrimoine net sur le mois (dernier point du mois − dernier point avant le mois). */
  abs: number;
  /** Variation relative par rapport au patrimoine net de fin du mois précédent. */
  pct: number;
  /** Vrai pour le mois en cours (pas encore terminé). */
  current: boolean;
}

/**
 * « Mois par mois » : variation du patrimoine net pour chacun des `count`
 * derniers mois civils, du plus récent au plus ancien. Un mois n'apparaît que
 * s'il a un point dans le mois et un point avant lui (sinon pas de base).
 */
export function monthlyChanges(history: Snapshot[], count = 6, today = new Date()): MonthChange[] {
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const thisMonth = today.toISOString().slice(0, 7);
  const out: MonthChange[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    const month = d.toISOString().slice(0, 7);
    const inMonth = sorted.filter((s) => s.date.slice(0, 7) === month);
    const before = sorted.filter((s) => s.date.slice(0, 7) < month);
    if (!inMonth.length || !before.length) continue;
    const start = netOf(before[before.length - 1]);
    const end = netOf(inMonth[inMonth.length - 1]);
    out.push({ month, abs: end - start, pct: start === 0 ? 0 : (end - start) / Math.abs(start), current: month === thisMonth });
  }
  return out;
}

export interface YearChange {
  /** Année au format AAAA. */
  year: string;
  /** Variation du patrimoine net sur l'année (dernier point de l'année − point de départ). */
  abs: number;
  /** Variation relative par rapport au patrimoine net de départ. */
  pct: number;
  /** Vrai pour l'année en cours (pas encore terminée). */
  current: boolean;
  /** Date du premier point suivi, quand rien n'existe avant cette année-là : l'année est incomplète. */
  since?: string;
}

/**
 * « Année par année » : variation du patrimoine net de chaque année civile, de la plus
 * récente à la plus ancienne. Le départ est le dernier point avant le 1er janvier ; pour la
 * première année suivie, c'est son premier point (et `since` le signale).
 */
export function yearlyChanges(history: Snapshot[], today = new Date()): YearChange[] {
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const thisYear = today.toISOString().slice(0, 4);
  const years = [...new Set(sorted.map((s) => s.date.slice(0, 4)))].reverse();
  const out: YearChange[] = [];
  for (const year of years) {
    const inYear = sorted.filter((s) => s.date.slice(0, 4) === year);
    const before = sorted.filter((s) => s.date.slice(0, 4) < year).at(-1);
    if (!before && inYear.length < 2) continue;
    const start = netOf(before ?? inYear[0]);
    const end = netOf(inYear[inYear.length - 1]);
    out.push({
      year,
      abs: end - start,
      pct: start === 0 ? 0 : (end - start) / Math.abs(start),
      current: year === thisYear,
      ...(before ? {} : { since: inYear[0].date }),
    });
  }
  return out;
}

/** Ajoute à chaque compte sa note éventuelle (les notes sont stockées à part des comptes synchronisés). */
export function withNotes(accounts: Account[], notes: Record<string, string> | undefined): Account[] {
  if (!notes) return accounts;
  return accounts.map((a) => (notes[a.id] ? { ...a, note: notes[a.id] } : a));
}

/** Nettoie une note saisie : espaces superflus retirés, longueur bornée ; vide = suppression. */
export function cleanNote(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

/** Texte normalisé pour la recherche : minuscules, sans accents ni espaces superflus. */
export function normalizeSearch(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Vrai si le texte contient tous les mots cherchés (toujours vrai pour une recherche vide). */
function matchesSearch(parts: (string | undefined)[], query: string): boolean {
  const haystack = normalizeSearch(parts.filter(Boolean).join(" "));
  return normalizeSearch(query).split(" ").every((w) => haystack.includes(w));
}

/** Filtre les lignes de placement par nom, ticker, ISIN, compte ou établissement. */
export function searchRows(rows: PositionRow[], query: string): PositionRow[] {
  return rows.filter((r) => matchesSearch([r.name, r.symbol, r.isin, r.account, r.institution], query));
}

/**
 * Filtre les comptes dont le nom, l'établissement, le type, la marque/le modèle, la note
 * ou une ligne (nom, ticker, ISIN) contiennent tous les mots cherchés, sans tenir compte des accents.
 */
export function searchAccounts(accounts: Account[], query: string): Account[] {
  return accounts.filter((a) =>
    matchesSearch(
      [
        a.name,
        a.institution,
        ACCOUNT_KIND_LABELS[a.kind],
        a.details?.brand,
        a.details?.model,
        a.details?.reference,
        a.note,
        ...(a.positions ?? []).flatMap((p) => [p.name, p.symbol, p.isin]),
      ],
      query,
    ),
  );
}

/** Ordre d'affichage des comptes : celui d'origine, du plus gros montant au plus petit, ou alphabétique. */
export type AccountSort = "default" | "amount" | "name";
export const ACCOUNT_SORTS: AccountSort[] = ["default", "amount", "name"];

/** Trie sans modifier la liste reçue. Les dettes passent par leur valeur absolue (la plus lourde d'abord). */
export function sortAccounts(accounts: Account[], sort: AccountSort): Account[] {
  const list = [...accounts];
  if (sort === "amount") list.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  else if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base", numeric: true }));
  return list;
}

/** Durée de détention et rendement annualisé d'un bien acheté. */
export interface HoldingReturn {
  /** Durée depuis l'achat, en mois entiers. */
  months: number;
  /** Rendement annuel moyen (taux composé), seulement après au moins un an de détention. */
  annualRate?: number;
}

/**
 * « Détenu depuis 3 ans et 2 mois, soit +4,2 %/an » : calculé à partir du prix
 * et de la date d'achat. Sous un an, pas de taux annuel (il serait trompeur).
 */
export function holdingReturn(
  purchasePrice: number | undefined,
  value: number,
  purchaseDate: string | undefined,
  today = new Date(),
): HoldingReturn | undefined {
  if (!purchaseDate || !purchasePrice || purchasePrice <= 0 || value < 0) return undefined;
  const start = new Date(purchaseDate);
  if (Number.isNaN(start.getTime()) || start > today) return undefined;
  let months = (today.getFullYear() - start.getFullYear()) * 12 + today.getMonth() - start.getMonth();
  if (today.getDate() < start.getDate()) months -= 1;
  months = Math.max(0, months);
  const days = (today.getTime() - start.getTime()) / 86_400_000;
  if (days < 365) return { months };
  return { months, annualRate: Math.pow(value / purchasePrice, 365.25 / days) - 1 };
}

export interface RangeExtremes {
  high: { date: string; value: number };
  low: { date: string; value: number };
  /** Écart du dernier point au plus haut (≤ 0), en part du plus haut. */
  fromHigh: number;
  /** Écart du dernier point au plus bas (≥ 0), en part du plus bas. */
  fromLow: number;
  /** Vrai si le dernier point est le plus haut de la série. */
  atHigh: boolean;
}

/**
 * Plus haut et plus bas du patrimoine net sur une série, et l'écart du
 * dernier point au plus haut. En cas d'égalité, la date la plus récente.
 */
export function rangeExtremes(history: Snapshot[]): RangeExtremes | null {
  if (history.length < 2) return null;
  let high = { date: history[0].date, value: netOf(history[0]) };
  let low = { ...high };
  for (const s of history.slice(1)) {
    const v = netOf(s);
    if (v >= high.value) high = { date: s.date, value: v };
    if (v <= low.value) low = { date: s.date, value: v };
  }
  const last = netOf(history[history.length - 1]);
  const fromHigh = high.value > 0 ? Math.min(0, (last - high.value) / high.value) : 0;
  const fromLow = low.value > 0 ? Math.max(0, (last - low.value) / low.value) : 0;
  return { high, low, fromHigh, fromLow, atHigh: last >= high.value };
}

export interface InstitutionShare {
  /** Nom affiché ; absent si l'établissement n'est pas renseigné. */
  name?: string;
  value: number;
  /** Nombre de comptes regroupés. */
  accounts: number;
  /** Part de l'ensemble des établissements au solde positif, entre 0 et 1. */
  share: number;
}

/** Établissement attribué par le serveur aux comptes saisis à la main sans précision. */
const UNNAMED_INSTITUTION = "Saisie manuelle";
/** Biens détenus en direct (ni banque ni courtier) et dettes : hors répartition par établissement. */
const NOT_HELD_AT_INSTITUTION: AccountKind[] = [...VALUABLE_KINDS, "precious_metal", "real_estate", "loan"];

/**
 * Regroupe les comptes par banque, courtier, assureur ou plateforme, du plus gros
 * montant au plus petit. Les noms qui ne diffèrent que par les accents, les
 * majuscules ou les espaces sont réunis ; les comptes sans établissement viennent en dernier.
 */
export function allocationByInstitution(accounts: Account[]): InstitutionShare[] {
  const groups = new Map<string, InstitutionShare>();
  for (const a of accounts) {
    if (NOT_HELD_AT_INSTITUTION.includes(a.kind)) continue;
    const label = a.institution.trim();
    const name = label && label !== UNNAMED_INSTITUTION ? label : undefined;
    const key = name ? normalizeSearch(name) : "";
    const group = groups.get(key) ?? { name, value: 0, accounts: 0, share: 0 };
    group.value += a.balance;
    group.accounts += 1;
    groups.set(key, group);
  }
  const out = [...groups.values()];
  const total = out.reduce((s, g) => s + Math.max(0, g.value), 0);
  for (const g of out) g.share = total > 0 ? Math.max(0, g.value) / total : 0;
  return out.sort((a, b) => Number(!a.name) - Number(!b.name) || b.value - a.value);
}
