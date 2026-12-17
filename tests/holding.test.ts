import { describe, expect, it } from "vitest";
import { holdingReturn } from "../shared/portfolio.ts";
import { holdingDuration } from "../src/format.ts";

const today = new Date("2026-12-17T12:00:00Z");

describe("rendement depuis l'achat", () => {
  it("calcule la durée et le taux annuel composé après plus d'un an", () => {
    const r = holdingReturn(10000, 12100, "2024-12-17", today)!;
    expect(r.months).toBe(24);
    expect(r.annualRate).toBeCloseTo(0.1, 2);
  });

  it("donne un taux négatif quand le bien a perdu de la valeur", () => {
    const r = holdingReturn(20000, 15000, "2023-06-01", today)!;
    expect(r.months).toBe(42);
    expect(r.annualRate!).toBeLessThan(0);
  });

  it("ne donne pas de taux annuel sous un an", () => {
    const r = holdingReturn(5000, 6000, "2026-05-20", today)!;
    expect(r.months).toBe(6);
    expect(r.annualRate).toBeUndefined();
  });

  it("ignore les données absentes ou incohérentes", () => {
    expect(holdingReturn(undefined, 100, "2020-01-01", today)).toBeUndefined();
    expect(holdingReturn(0, 100, "2020-01-01", today)).toBeUndefined();
    expect(holdingReturn(100, 100, undefined, today)).toBeUndefined();
    expect(holdingReturn(100, 100, "pas une date", today)).toBeUndefined();
    expect(holdingReturn(100, 100, "2027-03-01", today)).toBeUndefined();
  });

  it("écrit la durée en français", () => {
    expect(holdingDuration(0)).toBe("moins d'un mois");
    expect(holdingDuration(7)).toBe("7 mois");
    expect(holdingDuration(12)).toBe("1 an");
    expect(holdingDuration(38)).toBe("3 ans et 2 mois");
  });
});
