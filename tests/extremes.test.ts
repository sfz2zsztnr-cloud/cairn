import { describe, expect, it } from "vitest";
import { emptyByClass, rangeExtremes } from "../shared/portfolio.ts";
import type { Snapshot } from "../shared/types.ts";

const snap = (date: string, cash: number, liabilities = 0): Snapshot => ({ date, byClass: { ...emptyByClass(), cash }, liabilities });

describe("plus haut et plus bas de la période", () => {
  it("trouve le plus haut, le plus bas et l'écart du dernier point au plus haut", () => {
    const r = rangeExtremes([snap("2026-01-01", 100), snap("2026-02-01", 150), snap("2026-03-01", 80), snap("2026-04-01", 120)])!;
    expect(r.high).toEqual({ date: "2026-02-01", value: 150 });
    expect(r.low).toEqual({ date: "2026-03-01", value: 80 });
    expect(r.fromHigh).toBeCloseTo(-0.2);
    expect(r.fromLow).toBeCloseTo(0.5);
    expect(r.atHigh).toBe(false);
  });

  it("signale un record quand le dernier point est le plus haut, et compte les dettes", () => {
    const r = rangeExtremes([snap("2026-01-01", 1000, 600), snap("2026-02-01", 1000, 500), snap("2026-03-01", 1000, 400)])!;
    expect(r.high).toEqual({ date: "2026-03-01", value: 600 });
    expect(r.low.value).toBe(400);
    expect(r.atHigh).toBe(true);
    expect(r.fromHigh).toBe(0);
  });

  it("garde la date la plus récente en cas d'égalité et refuse une série trop courte", () => {
    expect(rangeExtremes([])).toBeNull();
    expect(rangeExtremes([snap("2026-01-01", 5)])).toBeNull();
    const r = rangeExtremes([snap("2026-01-01", 5), snap("2026-02-01", 5)])!;
    expect(r.high.date).toBe("2026-02-01");
    expect(r.atHigh).toBe(true);
  });
});
