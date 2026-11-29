import { describe, expect, it } from "vitest";
import { krakenSignature, normalizeKrakenAsset } from "../server/providers/kraken.ts";
import { pickBalance } from "../server/providers/enableBanking.ts";
import { validateManualInput } from "../server/providers/manual.ts";

describe("Kraken", () => {
  it("signe comme l'exemple de la documentation officielle", async () => {
    const sig = await krakenSignature(
      "/0/private/AddOrder",
      "1616492376594",
      "nonce=1616492376594&ordertype=limit&pair=XBTUSD&price=37500&type=buy&volume=1.25",
      "kQH5HW/8p1uGOVjbgWA7FunAmGO8lsSUXNsu3eow76sz84Q18fWxnyRzBHCd3pd5nE9qa99HAZtuZuj6F1huXg==",
    );
    expect(sig).toBe("4/dpxb3iT4tp/ZCVEwSnEsLxx0bqyhLpdfOpc6fn7OR8+UClSV5n9E6aSS8MPtnRfp32bAb0nmbRn6H8ndwLUQ==");
  });

  it("normalise les codes d'actifs", () => {
    expect(["XXBT", "ZEUR", "XETH", "ETH2.S", "DOT.S", "SOL", "XXDG", "USDC"].map(normalizeKrakenAsset))
      .toEqual(["BTC", "EUR", "ETH", "ETH", "DOT", "SOL", "DOGE", "USDC"]);
  });
});

describe("Enable Banking", () => {
  it("préfère le solde comptable de clôture", () => {
    const b = pickBalance([
      { balance_type: "ITAV", v: 1 },
      { balance_type: "CLBD", v: 2 },
    ]);
    expect(b?.v).toBe(2);
  });
});

describe("saisie manuelle", () => {
  it("refuse un type inconnu ou un montant invalide", () => {
    expect(() => validateManualInput({ name: "x", kind: "nope", balance: 1 })).toThrow();
    expect(() => validateManualInput({ name: "x", kind: "real_estate", balance: "1" })).toThrow();
    expect(validateManualInput({ name: " Appart ", kind: "real_estate", balance: 1 }).name).toBe("Appart");
  });
});
