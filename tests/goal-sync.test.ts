import { describe, expect, it } from "vitest";
import type { PortfolioResponse } from "../shared/types.ts";
import { GOAL_MAX, parseGoalInput } from "../shared/goal.ts";
import { testApp } from "./helpers.ts";

const portfolio = async (call: ReturnType<typeof testApp>["call"]) =>
  (await (await call("/api/portfolio")).json()) as PortfolioResponse;

describe("objectif gardé en ligne", () => {
  it("enregistre, renvoie puis supprime l'objectif", async () => {
    const { call } = testApp();
    expect((await portfolio(call)).goal).toBeUndefined();

    let res = await call("/api/goal", { method: "PUT", json: { goal: 250000.4 } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ goal: 250000 });
    expect((await portfolio(call)).goal).toBe(250000);

    res = await call("/api/goal", { method: "PUT", json: { goal: null } });
    expect(res.status).toBe(200);
    expect((await portfolio(call)).goal).toBeUndefined();
  });

  it("refuse un objectif invalide sans toucher à l'existant", async () => {
    const { call } = testApp();
    await call("/api/goal", { method: "PUT", json: { goal: 100000 } });
    for (const goal of [-5, 0, "abc", GOAL_MAX * 2, {}]) {
      expect((await call("/api/goal", { method: "PUT", json: { goal } })).status).toBe(400);
    }
    expect((await call("/api/goal", { method: "PUT", json: {} })).status).toBe(400);
    expect((await portfolio(call)).goal).toBe(100000);
  });

  it("refuse un montant saisi absurde", () => {
    expect(parseGoalInput("2000000M")).toBeUndefined();
    expect(parseGoalInput("1,5 M")).toBe(1_500_000);
  });

  it("exige une session quand un code d'accès est défini", async () => {
    const { call } = testApp({ ACCESS_CODE: "un-code-assez-long-123" });
    expect((await call("/api/goal", { method: "PUT", json: { goal: 1000 } })).status).toBe(401);
  });
});
