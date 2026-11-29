import { describe, expect, it } from "vitest";
import { testApp } from "./helpers.ts";

const CODE = "correct-horse-battery";

describe("code d'accès", () => {
  it("bloque les données sans session", async () => {
    const { call } = testApp({ ACCESS_CODE: CODE });
    expect((await call("/api/portfolio")).status).toBe(401);
    expect(await (await call("/api/auth/status")).json()).toEqual({ required: true, authenticated: false });
  });

  it("ouvre puis ferme une session avec le bon code", async () => {
    const { call } = testApp({ ACCESS_CODE: CODE, PUBLIC_DEPLOY: "true" });
    const res = await call("/api/auth/login", { method: "POST", json: { code: CODE } });
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Secure/);
    const token = cookie.split(";")[0];
    expect((await call("/api/portfolio", { headers: { cookie: token } })).status).toBe(200);
    await call("/api/auth/logout", { method: "POST", headers: { cookie: token } });
    expect((await call("/api/portfolio", { headers: { cookie: token } })).status).toBe(401);
  });

  it("verrouille tout le monde après 10 codes faux, sans couper les sessions ouvertes", async () => {
    const { call } = testApp({ ACCESS_CODE: CODE });
    const ok = await call("/api/auth/login", { method: "POST", json: { code: CODE } });
    const token = ok.headers.get("set-cookie")!.split(";")[0];
    for (let i = 0; i < 10; i++) {
      expect((await call("/api/auth/login", { method: "POST", json: { code: "faux" } })).status).toBe(401);
    }
    expect((await call("/api/auth/login", { method: "POST", json: { code: CODE } })).status).toBe(429);
    expect((await call("/api/portfolio", { headers: { cookie: token } })).status).toBe(200);
  });
});
