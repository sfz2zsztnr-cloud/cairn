import { describe, expect, it } from "vitest";
import type { Account } from "../shared/types.ts";
import { allocationByClass, change, changeByClass, filterHistory, netOf, positionRows, snapshotOf, totals, unrealizedGain, upsertSnapshot } from "../shared/portfolio.ts";
import { demoAccounts, demoHistory } from "../server/providers/demo.ts";

const acc = (p: Partial<Account>): Account => ({
  id: "x", source: "t", institution: "B", name: "n", kind: "checking", balance: 0, currency: "EUR", updatedAt: "", ...p,
});

describe("portfolio", () => {
  it("sépare actifs et dettes", () => {
    const t = totals([acc({ balance: 1000 }), acc({ kind: "loan", balance: -400 })]);
    expect(t).toEqual({ assets: 1000, liabilities: 400, net: 600 });
  });

  it("ventile un PEA par ligne et met le reste en liquidités", () => {
    const pea = acc({
      kind: "pea", balance: 1100,
      positions: [{ symbol: "CW8", name: "W", quantity: 2, unitPrice: 500, value: 1000, assetClass: "stocks" }],
    });
    const a = allocationByClass([pea, acc({ kind: "real_estate", balance: 200_000 }), acc({ kind: "loan", balance: -5 })]);
    expect(a.stocks).toBe(1000);
    expect(a.cash).toBe(100);
    expect(a.real_estate).toBe(200_000);
    expect(a.other).toBe(0);
  });

  it("calcule la plus-value latente sur les lignes au PRU connu", () => {
    const g = unrealizedGain([acc({ positions: [
      { symbol: "A", name: "A", quantity: 10, unitCost: 10, unitPrice: 12, value: 120, assetClass: "stocks" },
      { symbol: "B", name: "B", quantity: 1, unitPrice: 50, value: 50, assetClass: "stocks" },
    ] })]);
    expect(g).toEqual({ gain: 20, cost: 100 });
  });

  it("un seul point par jour dans l'historique", () => {
    const s1 = snapshotOf([acc({ balance: 1 })], "2026-01-02");
    const s2 = snapshotOf([acc({ balance: 5 })], "2026-01-02");
    const s0 = snapshotOf([acc({ balance: 3 })], "2026-01-01");
    const h = upsertSnapshot(upsertSnapshot([s1], s0), s2);
    expect(h.map((s) => [s.date, netOf(s)])).toEqual([["2026-01-01", 3], ["2026-01-02", 5]]);
  });

  it("filtre par période et calcule la variation", () => {
    const today = new Date("2026-11-29");
    const h = demoHistory(demoAccounts(), today);
    const y = filterHistory(h, "1A", today);
    expect(y.length).toBeGreaterThan(50);
    expect(y.length).toBeLessThan(h.length);
    expect(change([snapshotOf([acc({ balance: 100 })], "a"), snapshotOf([acc({ balance: 150 })], "b")]))
      .toEqual({ abs: 50, pct: 0.5 });
  });

  it("l'historique de démo aboutit au patrimoine actuel", () => {
    const accounts = demoAccounts();
    const h = demoHistory(accounts);
    expect(netOf(h[h.length - 1])).toBeCloseTo(totals(accounts).net, 6);
    expect(h[0].liabilities).toBeGreaterThan(h[h.length - 1].liabilities);
  });
});

describe("changeByClass", () => {
  const snap = (date: string, byClass: Partial<Record<string, number>>, liabilities = 0) =>
    ({ date, byClass: { ...Object.fromEntries(["cash", "stocks", "life_insurance", "metals", "real_estate", "valuables", "crypto", "other"].map((c) => [c, 0])), ...byClass }, liabilities }) as never;

  it("décompose la variation par classe, dettes comprises, et retombe sur le total", () => {
    const h = [snap("2026-01-01", { cash: 1000, stocks: 5000, crypto: 800 }, 10_000), snap("2026-06-01", { cash: 1200, stocks: 4500, crypto: 800 }, 9_000)];
    const r = changeByClass(h);
    expect(r).toEqual([
      { key: "liabilities", abs: 1000 },
      { key: "stocks", abs: -500 },
      { key: "cash", abs: 200 },
    ]);
    expect(r.reduce((s, c) => s + c.abs, 0)).toBeCloseTo(change(h).abs);
  });

  it("renvoie une liste vide sans au moins deux points", () => {
    expect(changeByClass([])).toEqual([]);
    expect(changeByClass([snap("2026-01-01", { cash: 1 })])).toEqual([]);
  });

  it("reste cohérent avec la démo", () => {
    const h = demoHistory(demoAccounts());
    expect(changeByClass(h).reduce((s, c) => s + c.abs, 0)).toBeCloseTo(change(h).abs, 0);
  });
});

describe("positionRows", () => {
  it("calcule prix de revient, plus-value et poids, hors liquidités", () => {
    const rows = positionRows([
      acc({ id: "pea", name: "PEA", institution: "Bourse Direct", kind: "pea", balance: 1000, positions: [
        { symbol: "CW8", name: "World", quantity: 2, unitCost: 250, unitPrice: 300, value: 600, assetClass: "stocks" },
        { symbol: "EUR", name: "Espèces", quantity: 100, unitPrice: 1, value: 100, assetClass: "cash" },
      ] }),
      acc({ id: "k", name: "Kraken", kind: "crypto_exchange", balance: 200, positions: [
        { symbol: "BTC", name: "Bitcoin", quantity: 0.01, unitPrice: 20000, value: 200, assetClass: "crypto" },
      ] }),
    ]);
    expect(rows.map((r) => r.key)).toEqual(["pea:CW8", "k:BTC"]);
    const [cw8, btc] = rows;
    expect(cw8).toMatchObject({ cost: 500, gain: 100, gainPct: 0.2, weight: 0.75, account: "PEA", institution: "Bourse Direct" });
    expect(btc.cost).toBeUndefined();
    expect(btc.gain).toBeUndefined();
    expect(btc.weight).toBe(0.25);
  });

  it("renvoie une liste vide sans aucune ligne", () => {
    expect(positionRows([acc({ balance: 500 })])).toEqual([]);
  });
});
