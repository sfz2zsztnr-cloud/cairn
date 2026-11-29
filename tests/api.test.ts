import { describe, expect, it } from "vitest";
import type { PortfolioResponse } from "../shared/types.ts";
import { testApp } from "./helpers.ts";

const { call } = testApp();

describe("API", () => {
  it("sert les données de démo sans connecteur", async () => {
    const p = (await (await call("/api/portfolio")).json()) as PortfolioResponse;
    expect(p.demo).toBe(true);
    expect(p.accounts.length).toBeGreaterThan(5);
    expect(p.history.length).toBeGreaterThan(100);
    expect(p.connections.every((c) => c.readOnly)).toBe(true);
  });

  it("ajoute puis supprime un bien manuel", async () => {
    const res = await call("/api/manual-assets", {
      method: "POST",
      json: { name: "Maison", kind: "real_estate", balance: 300000 },
    });
    expect(res.status).toBe(201);
    const a = (await res.json()) as { id: string };
    let p = (await (await call("/api/portfolio")).json()) as PortfolioResponse;
    expect(p.accounts.some((x) => x.id === a.id)).toBe(true);
    expect(p.demo).toBe(false); // un bien saisi suffit à quitter la démo
    expect(p.accounts.every((x) => x.source === "manual")).toBe(true);
    await call(`/api/manual-assets/${a.id.replace("manual:", "")}`, { method: "DELETE" });
    p = (await (await call("/api/portfolio")).json()) as PortfolioResponse;
    expect(p.accounts.some((x) => x.id === a.id)).toBe(false);
  });

  it("refuse une saisie invalide", async () => {
    const res = await call("/api/manual-assets", { method: "POST", json: { name: "x", kind: "nope", balance: 1 } });
    expect(res.status).toBe(400);
  });

  it("refuse la connexion bancaire si l'agrégateur n'est pas configuré", async () => {
    const res = await call("/api/banks/connect", { method: "POST", json: { bank: "X" } });
    expect(res.status).toBe(400);
  });

  it("rejette un callback bancaire sans state valide", async () => {
    const res = await call("/api/banks/callback?code=abc&state=forged");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("erreur=");
  });

  it("ajoute les en-têtes de sécurité", async () => {
    const res = await call("/api/auth/status");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
  });
});
