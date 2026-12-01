import { ACCOUNT_KIND_LABELS, ASSET_CLASS_LABELS, type Account } from "./types.ts";
import { assetClassOf } from "./portfolio.ts";

/**
 * Export CSV pensé pour Excel et Numbers en français : séparateur « ; »,
 * virgule décimale, BOM UTF-8 (accents corrects) et fins de ligne CRLF.
 */
type Cell = string | number | undefined;

function cell(v: Cell): string {
  if (v === undefined || (typeof v === "number" && !Number.isFinite(v))) return "";
  const s = typeof v === "number" ? String(Math.round(v * 100) / 100).replace(".", ",") : v;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

const day = (iso: string) => iso.slice(0, 10);

/** Une ligne par compte ou bien ; les dettes sont en négatif pour que la somme donne le patrimoine net. */
export function accountsCsv(accounts: Account[]): string {
  const rows = accounts.map((a) => {
    const isLoan = a.kind === "loan";
    const value = isLoan ? -Math.abs(a.balance) : a.balance;
    const cost = !isLoan && !a.positions?.length ? a.purchasePrice : undefined;
    return [
      isLoan ? "Dettes" : ASSET_CLASS_LABELS[assetClassOf(a.kind)],
      ACCOUNT_KIND_LABELS[a.kind],
      a.name,
      a.institution,
      value,
      cost,
      cost !== undefined ? value - cost : undefined,
      day(a.updatedAt),
    ];
  });
  return toCsv(["Catégorie", "Type", "Nom", "Établissement", "Valeur (€)", "Prix d'achat (€)", "Plus-value (€)", "Mis à jour"], rows);
}

/** Une ligne par titre ou crypto détenu (hors liquidités). */
export function positionsCsv(accounts: Account[]): string {
  const rows = accounts.flatMap((a) =>
    (a.positions ?? [])
      .filter((p) => p.assetClass !== "cash")
      .map((p) => {
        const cost = p.unitCost !== undefined ? p.unitCost * p.quantity : undefined;
        return [
          p.name,
          p.symbol,
          p.isin,
          a.name,
          ASSET_CLASS_LABELS[p.assetClass],
          p.quantity,
          p.unitCost,
          p.unitPrice,
          p.value,
          cost !== undefined ? p.value - cost : undefined,
        ];
      }),
  );
  return toCsv(["Actif", "Symbole", "ISIN", "Compte", "Classe", "Quantité", "PRU (€)", "Cours (€)", "Valeur (€)", "Plus-value (€)"], rows);
}

/** « cairn-comptes-2026-12-01.csv » */
export function csvFileName(kind: "comptes" | "lignes", today = new Date()): string {
  return `cairn-${kind}-${today.toISOString().slice(0, 10)}.csv`;
}
