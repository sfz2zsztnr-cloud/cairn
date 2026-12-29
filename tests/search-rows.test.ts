import { describe, expect, it } from "vitest";
import { positionRows, searchRows, summarizeRows } from "../shared/portfolio.ts";
import type { Account, Position } from "../shared/types.ts";

const position = (p: Partial<Position>): Position => ({
  symbol: "X", name: "X", quantity: 1, unitPrice: 0, value: 0, assetClass: "stocks", ...p,
});
const account = (a: Partial<Account>): Account => ({
  id: "a", source: "manual", institution: "Test", name: "Compte", kind: "pea", balance: 0, currency: "EUR", updatedAt: "2026-12-27", ...a,
});

const world = { symbol: "CW8.PA", isin: "LU1681043599", name: "Amundi MSCI World" };
const rows = positionRows([
  account({ id: "pea", name: "PEA", institution: "Bourse Direct", positions: [
    position({ ...world, unitCost: 400, value: 500 }),
    position({ symbol: "OR.PA", name: "L'Oréal", value: 200 }),
  ] }),
  account({ id: "cto", name: "Compte-titres", institution: "Société Générale", positions: [position({ ...world, unitCost: 100, value: 150 })] }),
  account({ id: "kraken", name: "Kraken", institution: "Kraken", positions: [position({ symbol: "BTC", name: "Bitcoin", value: 150, assetClass: "crypto" })] }),
]);
const keys = (q: string) => searchRows(rows, q).map((r) => r.key);

describe("recherche dans les placements", () => {
  it("rend toutes les lignes quand la recherche est vide", () => {
    expect(keys("  ")).toHaveLength(4);
  });

  it("cherche dans le nom, le ticker, l'ISIN, le compte et l'établissement, sans accents", () => {
    expect(keys("oreal")).toEqual(["pea:OR.PA"]);
    expect(keys("btc")).toEqual(["kraken:BTC"]);
    expect(keys("lu1681043599")).toEqual(["pea:CW8.PA", "cto:CW8.PA"]);
    expect(keys("societe generale")).toEqual(["cto:CW8.PA"]);
  });

  it("exige tous les mots", () => {
    expect(keys("world bourse")).toEqual(["pea:CW8.PA"]);
    expect(keys("world kraken")).toEqual([]);
  });

  it("permet de totaliser un même titre détenu sur plusieurs comptes", () => {
    const s = summarizeRows(searchRows(rows, "msci world"));
    expect(s).toMatchObject({ value: 650, cost: 500, gain: 150 });
    expect(s.weight).toBeCloseTo(0.65);
  });
});
