import { describe, expect, it } from "vitest";
import { accountsCsv, csvFileName, positionsCsv, toCsv } from "../shared/csv.ts";
import type { Account } from "../shared/types.ts";

const base = { source: "manual", institution: "Saisie manuelle", currency: "EUR" as const, updatedAt: "2026-12-01T06:00:00.000Z" };
const accounts: Account[] = [
  { ...base, id: "a", name: "Rolex « Sub »; acier", kind: "watch", balance: 12000.5, purchasePrice: 9000 },
  { ...base, id: "b", name: "Prêt immo", kind: "loan", balance: 150000 },
  {
    ...base, id: "c", name: "PEA", kind: "pea", balance: 5000,
    positions: [
      { symbol: "CW8", isin: "LU1681043599", name: "Amundi MSCI World", quantity: 2, unitCost: 400, unitPrice: 500, value: 1000, assetClass: "stocks" },
      { symbol: "EUR", name: "Espèces", quantity: 4000, unitPrice: 1, value: 4000, assetClass: "cash" },
    ],
  },
];

describe("export CSV", () => {
  it("échappe les cellules et utilise la virgule décimale", () => {
    expect(toCsv(["a", "b"], [['x"y', 1.5], ["p;q", undefined]])).toBe('﻿a;b\r\n"x""y";1,5\r\n"p;q";\r\n');
  });

  it("exporte les comptes, dettes en négatif", () => {
    const lines = accountsCsv(accounts).replace("﻿", "").trim().split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('Biens de valeur;Montre;"Rolex « Sub »; acier";Saisie manuelle;12000,5;9000;3000,5;2026-12-01');
    expect(lines[2]).toBe("Dettes;Crédit;Prêt immo;Saisie manuelle;-150000;;;2026-12-01");
  });

  it("exporte les lignes détenues sans les espèces", () => {
    const lines = positionsCsv(accounts).trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe("Amundi MSCI World;CW8;LU1681043599;PEA;Bourse;2;400;500;1000;200");
  });

  it("nomme le fichier avec la date", () => {
    expect(csvFileName("comptes", new Date("2026-12-01T10:00:00Z"))).toBe("cairn-comptes-2026-12-01.csv");
  });
});
