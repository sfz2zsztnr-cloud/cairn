import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { config } from "../server/config.ts";
import type { PortfolioResponse } from "../shared/types.ts";

let base = "";
let close = () => {};

beforeAll(async () => {
  const app = createApp({
    ...config,
    dataDir: mkdtempSync(join(tmpdir(), "cairn-")),
    demoMode: false,
    enableBanking: { ...config.enableBanking, appId: undefined },
    kraken: {},
    binance: {},
  });
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
afterAll(() => close());

describe("API", () => {
  it("sert les données de démo sans connecteur", async () => {
    const p = (await (await fetch(`${base}/api/portfolio`)).json()) as PortfolioResponse;
    expect(p.demo).toBe(true);
    expect(p.accounts.length).toBeGreaterThan(5);
    expect(p.history.length).toBeGreaterThan(100);
    expect(p.connections.every((c) => c.readOnly)).toBe(true);
  });

  it("ajoute puis supprime un bien manuel", async () => {
    const res = await fetch(`${base}/api/manual-assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Maison", kind: "real_estate", balance: 300000 }),
    });
    expect(res.status).toBe(201);
    const a = await res.json();
    let p = (await (await fetch(`${base}/api/portfolio`)).json()) as PortfolioResponse;
    expect(p.accounts.some((x) => x.id === a.id)).toBe(true);
    await fetch(`${base}/api/manual-assets/${a.id.replace("manual:", "")}`, { method: "DELETE" });
    p = (await (await fetch(`${base}/api/portfolio`)).json()) as PortfolioResponse;
    expect(p.accounts.some((x) => x.id === a.id)).toBe(false);
  });

  it("refuse la connexion bancaire si l'agrégateur n'est pas configuré", async () => {
    const res = await fetch(`${base}/api/banks/connect`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bank: "X" }),
    });
    expect(res.status).toBe(400);
  });

  it("rejette un callback bancaire sans state valide", async () => {
    const res = await fetch(`${base}/api/banks/callback?code=abc&state=forged`, { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("erreur=");
  });
});
