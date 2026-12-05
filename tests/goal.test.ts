import { describe, expect, it } from "vitest";
import { goalProgress, parseGoalInput } from "../shared/goal.ts";
import { emptyByClass } from "../shared/portfolio.ts";
import type { Snapshot } from "../shared/types.ts";

const snap = (date: string, cash: number): Snapshot => ({ date, byClass: { ...emptyByClass(), cash }, liabilities: 0 });
const today = new Date("2026-12-05T12:00:00Z");

describe("objectif de patrimoine", () => {
  it("calcule la part atteinte et le reste à gagner", () => {
    const g = goalProgress(75_000, 100_000, [], today);
    expect(g.ratio).toBe(0.75);
    expect(g.remaining).toBe(25_000);
    expect(g.reached).toBe(false);
    expect(g.eta).toBeUndefined();
  });

  it("projette une date au rythme des 12 derniers mois", () => {
    // +12 000 € en un an, soit environ 1 000 €/mois ; il reste 6 000 € → environ 6 mois.
    const g = goalProgress(94_000, 100_000, [snap("2025-12-05", 82_000), snap("2026-06-05", 88_000)], today);
    expect(g.monthlyPace).toBeCloseTo(1_000, -1);
    expect(g.eta!.slice(0, 7)).toBe("2027-06");
  });

  it("ignore l'historique de plus d'un an et les séries trop courtes", () => {
    expect(goalProgress(50, 100, [snap("2026-11-20", 40)], today).monthlyPace).toBeUndefined();
    const g = goalProgress(60, 100, [snap("2020-01-01", 0), snap("2026-11-01", 50)], today);
    expect(g.monthlyPace).toBeUndefined();
  });

  it("ne projette rien si le patrimoine baisse, et plafonne à 100 %", () => {
    expect(goalProgress(90, 100, [snap("2026-01-01", 95)], today).eta).toBeUndefined();
    const done = goalProgress(120, 100, [snap("2026-01-01", 95)], today);
    expect(done).toMatchObject({ ratio: 1, remaining: 0, reached: true });
    expect(done.eta).toBeUndefined();
  });

  it("lit les montants saisis au clavier", () => {
    expect(parseGoalInput("250 000")).toBe(250_000);
    expect(parseGoalInput("250 000 €")).toBe(250_000);
    expect(parseGoalInput("1,5 M")).toBe(1_500_000);
    expect(parseGoalInput("300k")).toBe(300_000);
    expect(parseGoalInput("")).toBeUndefined();
    expect(parseGoalInput("abc")).toBeUndefined();
    expect(parseGoalInput("0")).toBeUndefined();
  });
});
