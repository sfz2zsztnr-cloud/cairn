import { describe, expect, it } from "vitest";
import type { Account } from "../shared/types.ts";
import { sortAccounts } from "../shared/portfolio.ts";

const acc = (name: string, balance: number, kind: Account["kind"] = "other"): Account =>
  ({ id: name, source: "manual", institution: "Saisie manuelle", name, kind, balance, currency: "EUR", updatedAt: "" }) as Account;

const accounts = [acc("Livret A", 12000), acc("épargne enfant", 800), acc("PEA", 45000), acc("Crédit immo", -90000, "loan"), acc("Compte 10", 5), acc("Compte 2", 5)];
const names = (s: Parameters<typeof sortAccounts>[1]) => sortAccounts(accounts, s).map((a) => a.name);

describe("tri des comptes", () => {
  it("garde l'ordre d'origine par défaut, sans modifier la liste", () => {
    expect(names("default")).toEqual(accounts.map((a) => a.name));
    sortAccounts(accounts, "amount");
    expect(accounts[0].name).toBe("Livret A");
  });

  it("trie par montant décroissant, dettes en valeur absolue", () => {
    expect(names("amount").slice(0, 4)).toEqual(["Crédit immo", "PEA", "Livret A", "épargne enfant"]);
  });

  it("trie par nom sans tenir compte des accents ni des majuscules, nombres dans l'ordre naturel", () => {
    expect(names("name")).toEqual(["Compte 2", "Compte 10", "Crédit immo", "épargne enfant", "Livret A", "PEA"]);
  });
});
