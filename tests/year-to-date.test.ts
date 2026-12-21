import { describe, expect, it } from "vitest";
import { change, emptyByClass, filterHistory, yearToDate } from "../shared/portfolio.ts";
import type { Snapshot } from "../shared/types.ts";

const snap = (date: string, cash: number, liabilities = 0): Snapshot => ({ date, byClass: { ...emptyByClass(), cash }, liabilities });
const today = new Date("2026-12-21T12:00:00Z");

describe("période depuis le 1er janvier", () => {
  it("part du dernier point de l'année précédente, puis garde les points de l'année", () => {
    const h = [snap("2025-11-30", 80), snap("2025-12-31", 100), snap("2026-01-15", 105), snap("2026-12-20", 120)];
    const s = filterHistory(h, "AN", today);
    expect(s.map((x) => x.date)).toEqual(["2025-12-31", "2026-01-15", "2026-12-20"]);
    expect(change(s)).toEqual({ abs: 20, pct: 0.2 });
  });

  it("sans point avant janvier, commence au premier point de l'année", () => {
    const h = [snap("2026-03-01", 50, 10), snap("2026-06-01", 70, 10)];
    expect(yearToDate(h, today).map((x) => x.date)).toEqual(["2026-03-01", "2026-06-01"]);
    expect(change(yearToDate(h, today)).abs).toBe(20);
  });

  it("trie l'historique et gère un historique vide", () => {
    expect(yearToDate([], today)).toEqual([]);
    const h = [snap("2026-02-01", 2), snap("2025-12-30", 1)];
    expect(yearToDate(h, today).map((x) => x.date)).toEqual(["2025-12-30", "2026-02-01"]);
  });
});
