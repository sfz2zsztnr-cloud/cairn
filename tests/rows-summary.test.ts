import { describe, expect, it } from "vitest";
import { positionRows, summarizeRows } from "../shared/portfolio.ts";
import type { Account, Position } from "../shared/types.ts";

const position = (p: Partial<Position>): Position => ({
  symbol: "X", name: "X", quantity: 1, unitPrice: 0, value: 0, assetClass: "stocks", ...p,
});
const account = (a: Partial<Account>): Account => ({
  id: "a", source: "manual", institution: "Test", name: "Compte", kind: "pea", balance: 0, currency: "EUR", updatedAt: "2026-12-23", ...a,
});

const rows = positionRows([
  account({
    id: "pea",
    positions: [
      position({ symbol: "ETF", quantity: 10, unitCost: 50, value: 600 }),
      position({ symbol: "ACT", quantity: 1, unitCost: 100, value: 50 }),
    ],
  }),
  account({ id: "crypto", kind: "crypto_exchange", positions: [position({ symbol: "BTC", value: 350, assetClass: "crypto" })] }),
  account({ id: "montre", kind: "watch", balance: 9000, purchasePrice: 5000 }),
]);

describe("summarizeRows", () => {
  it("additionne les lignes, sans les biens de valeur, et signale les PRU manquants", () => {
    const s = summarizeRows(rows);
    expect(s).toMatchObject({ value: 1000, cost: 600, gain: 50, withoutCost: 1 });
    expect(s.gainPct).toBeCloseTo(50 / 600);
    expect(s.weight).toBeCloseTo(1);
  });

  it("donne la part d'une classe dans l'ensemble des placements", () => {
    const s = summarizeRows(rows.filter((r) => r.assetClass === "stocks"));
    expect(s.value).toBe(650);
    expect(s.weight).toBeCloseTo(0.65);
    expect(s.withoutCost).toBe(0);
  });

  it("n'invente pas de rendement sans PRU ni sans ligne", () => {
    expect(summarizeRows(rows.filter((r) => r.assetClass === "crypto")).gainPct).toBeUndefined();
    expect(summarizeRows([])).toEqual({ value: 0, cost: 0, gain: 0, gainPct: undefined, weight: 0, withoutCost: 0 });
  });
});
