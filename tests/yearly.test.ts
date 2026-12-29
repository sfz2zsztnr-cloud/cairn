import { describe, expect, it } from "vitest";
import { emptyByClass, yearlyChanges } from "../shared/portfolio.ts";
import type { Snapshot } from "../shared/types.ts";

const snap = (date: string, cash: number, liabilities = 0): Snapshot => ({ date, byClass: { ...emptyByClass(), cash }, liabilities });
const today = new Date("2027-01-10T12:00:00Z");

describe("variation année par année", () => {
  it("part du dernier point de l'année précédente, de la plus récente à la plus ancienne", () => {
    const h = [snap("2025-12-31", 100), snap("2026-06-30", 80), snap("2026-12-31", 150), snap("2027-01-09", 135)];
    const y = yearlyChanges(h, today);
    expect(y.map((x) => x.year)).toEqual(["2027", "2026"]);
    expect(y[0]).toMatchObject({ abs: -15, current: true });
    expect(y[0].pct).toBeCloseTo(-0.1);
    expect(y[1]).toEqual({ year: "2026", abs: 50, pct: 0.5, current: false });
  });

  it("part du premier point pour la première année suivie, et le signale", () => {
    const h = [snap("2027-01-09", 130), snap("2026-11-29", 1000, 900), snap("2026-12-31", 1000, 880)];
    expect(yearlyChanges(h, today)).toEqual([
      { year: "2027", abs: 10, pct: 10 / 120, current: true },
      { year: "2026", abs: 20, pct: 0.2, current: false, since: "2026-11-29" },
    ]);
  });

  it("saute une année au point unique sans base et gère un historique vide", () => {
    expect(yearlyChanges([], today)).toEqual([]);
    expect(yearlyChanges([snap("2026-12-31", 5)], today)).toEqual([]);
  });
});
