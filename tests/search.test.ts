import { describe, expect, it } from "vitest";
import type { Account } from "../shared/types.ts";
import { normalizeSearch, searchAccounts } from "../shared/portfolio.ts";

const acc = (id: string, extra: Partial<Account>): Account =>
  ({ id, source: "manual", institution: "Saisie manuelle", name: id, kind: "other", balance: 0, currency: "EUR", updatedAt: "", ...extra }) as Account;

const accounts: Account[] = [
  acc("Livret A", { kind: "savings", institution: "Société Générale" }),
  acc("PEA", { kind: "pea", institution: "Bourse Direct", positions: [
    { symbol: "CW8.PA", isin: "LU1681043599", name: "Amundi MSCI World", quantity: 1, unitPrice: 500, value: 500 },
  ] }),
  acc("Montre", { kind: "watch", details: { brand: "Seiko", model: "Prospex" }, note: "Garantie jusqu'en 2028" }),
  acc("Appartement Lyon", { kind: "real_estate" }),
];
const names = (q: string) => searchAccounts(accounts, q).map((a) => a.id);

describe("recherche dans les comptes", () => {
  it("ignore accents, majuscules et espaces", () => {
    expect(normalizeSearch("  Société   GÉNÉRALE ")).toBe("societe generale");
    expect(names("societe")).toEqual(["Livret A"]);
  });

  it("rend tout quand la recherche est vide", () => {
    expect(names("   ")).toHaveLength(4);
  });

  it("cherche dans le type, la marque, la note et les lignes", () => {
    expect(names("montre")).toEqual(["Montre"]);
    expect(names("seiko")).toEqual(["Montre"]);
    expect(names("garantie")).toEqual(["Montre"]);
    expect(names("msci")).toEqual(["PEA"]);
    expect(names("LU1681043599")).toEqual(["PEA"]);
    expect(names("immobilier")).toEqual(["Appartement Lyon"]);
  });

  it("exige tous les mots", () => {
    expect(names("bourse world")).toEqual(["PEA"]);
    expect(names("bourse seiko")).toEqual([]);
  });
});
