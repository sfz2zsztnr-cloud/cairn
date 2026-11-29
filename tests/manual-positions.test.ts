import { describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { createConfig } from "../server/config.ts";
import { MemoryStore } from "../server/services/store.ts";
import type { Account, PortfolioResponse } from "../shared/types.ts";

describe("PEA saisi à la main", () => {
  it("valorise les lignes au cours du jour et garde le dernier cours si la source tombe", async () => {
    let price = 500;
    let down = false;
    const quote = async (s: string) => {
      if (down) throw new Error("indisponible");
      if (s !== "CW8.PA") throw new Error("inconnu");
      return price;
    };
    const { app } = createApp(createConfig({}), new MemoryStore(), { quote });
    const call = (path: string, method = "GET", json?: unknown) =>
      app.request(path, { method, headers: { "Content-Type": "application/json" }, body: json ? JSON.stringify(json) : undefined });

    const pea = (await (await call("/api/manual-assets", "POST", { name: "PEA", institution: "Bourse Direct", kind: "pea", balance: 100 })).json()) as Account;
    const id = pea.id.replace("manual:", "");

    expect((await call(`/api/manual-assets/${id}/positions`, "PUT", { symbol: "XXX", quantity: 1 })).status).toBe(400);
    const r = await call(`/api/manual-assets/${id}/positions`, "PUT", { symbol: "CW8.PA", name: "MSCI World", quantity: 10, unitCost: 400 });
    expect(((await r.json()) as Account).balance).toBe(5100);

    price = 550;
    let p = (await (await call("/api/sync", "POST")).json()) as PortfolioResponse;
    let a = p.accounts.find((x) => x.id === pea.id)!;
    expect(a.balance).toBe(5600);
    expect(a.positions![0].unitPrice).toBe(550);
    expect(p.demo).toBe(false);

    down = true;
    p = (await (await call("/api/sync", "POST")).json()) as PortfolioResponse;
    a = p.accounts.find((x) => x.id === pea.id)!;
    expect(a.balance).toBe(5600);

    // Modifier le compte ne fait pas perdre les lignes.
    await call(`/api/manual-assets/${id}`, "PUT", { name: "PEA BD", kind: "pea", balance: 200 });
    down = false;
    p = (await (await call("/api/sync", "POST")).json()) as PortfolioResponse;
    a = p.accounts.find((x) => x.id === pea.id)!;
    expect(a.positions).toHaveLength(1);
    expect(a.balance).toBe(5700);

    await call(`/api/manual-assets/${id}/positions/CW8.PA`, "DELETE");
    p = (await (await call("/api/sync", "POST")).json()) as PortfolioResponse;
    expect(p.accounts.find((x) => x.id === pea.id)!.balance).toBe(200);
  });
});
