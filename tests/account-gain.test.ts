import { describe, expect, it } from "vitest";
import { accountLinesGain } from "../shared/portfolio.ts";
import type { Account, Position } from "../shared/types.ts";

const line = (symbol: string, value: number, unitCost?: number, assetClass: Position["assetClass"] = "stocks"): Position =>
  ({ symbol, name: symbol, quantity: 10, unitPrice: value / 10, value, unitCost, assetClass });
const pea = (positions?: Position[]): Account => ({
  id: "manual:pea", source: "manual", institution: "Courtier", name: "PEA", kind: "pea",
  balance: 5000, currency: "EUR", positions, updatedAt: "2027-01-01T00:00:00Z",
});

describe("plus-value d'un compte", () => {
  it("additionne les lignes et rapporte au prix de revient", () => {
    const g = accountLinesGain(pea([line("A", 1500, 100), line("B", 900, 100)]))!;
    expect(g.gain).toBe(400);
    expect(g.gainPct).toBeCloseTo(0.2);
    expect(g.withoutCost).toBe(0);
  });

  it("garde les moins-values négatives", () => {
    expect(accountLinesGain(pea([line("A", 800, 100)]))!.gainPct).toBeCloseTo(-0.2);
  });

  it("signale les lignes sans PRU sans les compter, et ignore les liquidités", () => {
    const g = accountLinesGain(pea([line("A", 1100, 100), line("B", 9000), line("EUR", 300, undefined, "cash")]))!;
    expect(g.gain).toBe(100);
    expect(g.gainPct).toBeCloseTo(0.1);
    expect(g.withoutCost).toBe(1);
  });

  it("n'affiche rien sans ligne ou sans aucun PRU", () => {
    expect(accountLinesGain(pea())).toBeUndefined();
    expect(accountLinesGain(pea([line("A", 1000)]))).toBeUndefined();
  });
});
