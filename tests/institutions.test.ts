import { describe, expect, it } from "vitest";
import { allocationByInstitution } from "../shared/portfolio.ts";
import type { Account, AccountKind } from "../shared/types.ts";

let n = 0;
const acc = (institution: string, kind: AccountKind, balance: number): Account => ({
  id: `t:${n++}`, source: "manual", institution, name: kind, kind, balance, currency: "EUR", updatedAt: "2026-12-25",
});

describe("répartition par établissement", () => {
  it("regroupe les comptes d'un même établissement, du plus gros au plus petit", () => {
    const r = allocationByInstitution([acc("Banque A", "checking", 100), acc("Courtier B", "pea", 600), acc("Banque A", "savings", 300)]);
    expect(r).toEqual([
      { name: "Courtier B", value: 600, accounts: 1, share: 0.6 },
      { name: "Banque A", value: 400, accounts: 2, share: 0.4 },
    ]);
  });

  it("réunit les noms qui ne diffèrent que par la casse, les accents ou les espaces", () => {
    const r = allocationByInstitution([acc("Société Générale", "checking", 10), acc(" societe  generale ", "savings", 20)]);
    expect(r).toEqual([{ name: "Société Générale", value: 30, accounts: 2, share: 1 }]);
  });

  it("ignore les biens détenus en direct et les dettes", () => {
    const kinds: AccountKind[] = ["real_estate", "watch", "vehicle", "precious_metal", "loan"];
    expect(allocationByInstitution(kinds.map((k) => acc("Banque A", k, 1000)))).toEqual([]);
  });

  it("place les comptes sans établissement en dernier", () => {
    const r = allocationByInstitution([acc("Saisie manuelle", "pea", 900), acc("", "savings", 50), acc("Banque A", "checking", 50)]);
    expect(r.map((g) => [g.name, g.value])).toEqual([["Banque A", 50], [undefined, 950]]);
  });

  it("un découvert ne fausse pas les parts", () => {
    const r = allocationByInstitution([acc("Banque A", "checking", -50), acc("Courtier B", "pea", 200)]);
    expect(r.map((g) => g.share)).toEqual([1, 0]);
  });
});
