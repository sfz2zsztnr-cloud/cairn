import { describe, expect, it } from "vitest";
import { emptyByClass, monthlyChanges } from "../shared/portfolio.ts";
import type { Snapshot } from "../shared/types.ts";

const snap = (date: string, cash: number, liabilities = 0): Snapshot => ({ date, byClass: { ...emptyByClass(), cash }, liabilities });
const today = new Date("2026-12-07T12:00:00Z");

describe("variation mois par mois", () => {
  it("compare la fin de chaque mois à la fin du mois précédent, du plus récent au plus ancien", () => {
    const h = [snap("2026-09-30", 100), snap("2026-10-15", 105), snap("2026-10-31", 110), snap("2026-11-30", 99), snap("2026-12-06", 120)];
    const m = monthlyChanges(h, 6, today);
    expect(m.map((x) => x.month)).toEqual(["2026-12", "2026-11", "2026-10"]);
    expect(m[0]).toMatchObject({ abs: 21, current: true });
    expect(m[1]).toMatchObject({ abs: -11, current: false });
    expect(m[1].pct).toBeCloseTo(-0.1);
    expect(m[2].abs).toBe(10);
  });

  it("tient compte des dettes et saute les mois sans point", () => {
    const h = [snap("2026-08-31", 1000, 500), snap("2026-10-31", 1000, 400)];
    const m = monthlyChanges(h, 6, today);
    expect(m).toEqual([{ month: "2026-10", abs: 100, pct: 0.2, current: false }]);
  });

  it("limite au nombre de mois demandé et gère un historique vide", () => {
    expect(monthlyChanges([], 6, today)).toEqual([]);
    const h = [snap("2026-01-31", 1), snap("2026-11-30", 2), snap("2026-12-01", 3)];
    expect(monthlyChanges(h, 1, today).map((x) => x.month)).toEqual(["2026-12"]);
  });
});
