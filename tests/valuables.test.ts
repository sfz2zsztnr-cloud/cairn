import { describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { createConfig } from "../server/config.ts";
import { MemoryStore } from "../server/services/store.ts";
import { allocationByClass, unrealizedGain } from "../shared/portfolio.ts";
import type { Account, PortfolioResponse } from "../shared/types.ts";

function setup(quote: (s: string) => Promise<number>) {
  const { app } = createApp(createConfig({}), new MemoryStore(), { quote });
  return (path: string, method = "GET", json?: unknown) =>
    app.request(path, { method, headers: { "Content-Type": "application/json" }, body: json ? JSON.stringify(json) : undefined });
}

describe("biens de valeur", () => {
  it("enregistre une montre avec ses détails et calcule la plus-value", async () => {
    const call = setup(async () => { throw new Error("pas de cours"); });
    const res = await call("/api/manual-assets", "POST", {
      name: "Speedmaster", kind: "watch", balance: 7200, purchasePrice: 6000, purchaseDate: "2022-03-01",
      details: { brand: "Omega", model: "Speedmaster Professional", reference: "310.30.42.50.01.001" },
    });
    expect(res.status).toBe(201);
    const p = (await (await call("/api/portfolio")).json()) as PortfolioResponse;
    const w = p.accounts.find((a) => a.kind === "watch")!;
    expect(w.details?.brand).toBe("Omega");
    expect(allocationByClass(p.accounts).valuables).toBe(7200);
    expect(unrealizedGain(p.accounts)).toEqual({ gain: 1200, cost: 6000 });
  });

  it("valorise l'or au cours du jour (once en USD convertie en EUR par gramme pur)", async () => {
    const call = setup(async (s) => (s === "GC=F" ? 3110.34768 : Promise.reject(new Error("?"))));
    const a = (await (await call("/api/manual-assets", "POST", {
      name: "Lingotin", kind: "precious_metal", balance: 0, purchasePrice: 5000,
      metal: { metal: "gold", grams: 50, purity: 0.999 },
    })).json()) as Account;
    expect(a.balance).toBeCloseTo(50 * 0.999 * 100, 2);
    const p = (await (await call("/api/sync", "POST")).json()) as PortfolioResponse;
    expect(allocationByClass(p.accounts).metals).toBeCloseTo(4995, 2);
  });

  it("refuse un titre de métal impossible", async () => {
    const call = setup(async () => 1);
    const res = await call("/api/manual-assets", "POST", {
      name: "x", kind: "precious_metal", metal: { metal: "gold", grams: 10, purity: 1.5 },
    });
    expect(res.status).toBe(400);
  });
});
