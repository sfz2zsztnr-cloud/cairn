import { describe, expect, it } from "vitest";
import type { Account, PortfolioResponse } from "../shared/types.ts";
import { cleanNote, withNotes } from "../shared/portfolio.ts";
import { testApp } from "./helpers.ts";

const portfolio = async (call: ReturnType<typeof testApp>["call"]) =>
  (await (await call("/api/portfolio")).json()) as PortfolioResponse;

describe("notes sur un compte", () => {
  it("nettoie le texte saisi", () => {
    expect(cleanNote("  Bail jusqu'en 2027\r\n\r\n\r\nGarantie  ", 1000)).toBe("Bail jusqu'en 2027\n\nGarantie");
    expect(cleanNote(42, 1000)).toBe("");
    expect(cleanNote("abcdef", 3)).toBe("abc");
  });

  it("ajoute la note aux comptes concernés seulement", () => {
    const a = { id: "x" } as Account;
    const b = { id: "y" } as Account;
    const out = withNotes([a, b], { x: "Hello" });
    expect(out[0].note).toBe("Hello");
    expect(out[1].note).toBeUndefined();
    expect(withNotes([a], undefined)).toEqual([a]);
  });

  it("enregistre, affiche puis efface une note, et la supprime avec le bien", async () => {
    const { call } = testApp();
    const created = (await (await call("/api/manual-assets", {
      method: "POST", json: { name: "Montre", kind: "watch", balance: 5000 },
    })).json()) as Account;

    let res = await call("/api/notes", { method: "PUT", json: { accountId: created.id, note: " Garantie jusqu'en 2028 " } });
    expect(res.status).toBe(200);
    expect((await portfolio(call)).accounts.find((x) => x.id === created.id)?.note).toBe("Garantie jusqu'en 2028");

    res = await call("/api/notes", { method: "PUT", json: { accountId: created.id, note: "" } });
    expect(res.status).toBe(200);
    expect((await portfolio(call)).accounts.find((x) => x.id === created.id)?.note).toBeUndefined();

    await call("/api/notes", { method: "PUT", json: { accountId: created.id, note: "À revendre" } });
    await call(`/api/manual-assets/${created.id.replace("manual:", "")}`, { method: "DELETE" });
    const again = (await (await call("/api/manual-assets", {
      method: "POST", json: { name: "Autre", kind: "art", balance: 100 },
    })).json()) as Account;
    expect((await portfolio(call)).accounts.find((x) => x.id === again.id)?.note).toBeUndefined();
  });

  it("refuse un compte inconnu ou une note trop longue", async () => {
    const { call } = testApp();
    expect((await call("/api/notes", { method: "PUT", json: { accountId: "nope", note: "x" } })).status).toBe(404);
    const id = (await portfolio(call)).accounts[0].id;
    expect((await call("/api/notes", { method: "PUT", json: { accountId: id, note: "x".repeat(1001) } })).status).toBe(400);
  });

  it("exige une session quand un code d'accès est défini", async () => {
    const { call } = testApp({ ACCESS_CODE: "un-code-assez-long-123" });
    expect((await call("/api/notes", { method: "PUT", json: { accountId: "a", note: "x" } })).status).toBe(401);
  });
});
