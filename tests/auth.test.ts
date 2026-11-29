import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { config } from "../server/config.ts";

let base = "";
let close = () => {};

beforeAll(async () => {
  const app = createApp({
    ...config,
    dataDir: mkdtempSync(join(tmpdir(), "cairn-auth-")),
    accessCode: "424242",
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

const login = (code: string) =>
  fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });

describe("code d'accès", () => {
  it("bloque les données sans session", async () => {
    expect((await fetch(`${base}/api/portfolio`)).status).toBe(401);
    expect(await (await fetch(`${base}/api/auth/status`)).json()).toEqual({ required: true, authenticated: false });
  });

  it("ouvre une session avec le bon code", async () => {
    const res = await login("424242");
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    const token = cookie.split(";")[0];
    expect((await fetch(`${base}/api/portfolio`, { headers: { cookie: token } })).status).toBe(200);
    await fetch(`${base}/api/auth/logout`, { method: "POST", headers: { cookie: token } });
    expect((await fetch(`${base}/api/portfolio`, { headers: { cookie: token } })).status).toBe(401);
  });

  it("verrouille après 5 codes faux", async () => {
    for (let i = 0; i < 5; i++) expect((await login("000000")).status).toBe(401);
    expect((await login("424242")).status).toBe(429);
  });
});
