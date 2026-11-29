import type { Account, Position } from "../../shared/types.ts";
import { CRYPTO_NAMES, eurPrices } from "../services/prices.ts";

/** Transforme des soldes bruts {symbole: quantité} en un compte valorisé en EUR. */
export async function cryptoAccount(
  source: string,
  institution: string,
  balances: Record<string, number>,
): Promise<Account> {
  const symbols = Object.keys(balances).filter((s) => balances[s] > 0);
  const prices = await eurPrices(symbols);
  const positions: Position[] = symbols.map((s) => {
    const unitPrice = prices[s] ?? 0;
    return {
      symbol: s,
      name: s === "EUR" ? "Euros" : (CRYPTO_NAMES[s] ?? s),
      quantity: balances[s],
      unitPrice,
      value: balances[s] * unitPrice,
      assetClass: s === "EUR" ? "cash" : "crypto",
    };
  });
  return {
    id: `${source}:main`,
    source,
    institution,
    name: institution,
    kind: "crypto_exchange",
    balance: positions.reduce((t, p) => t + p.value, 0),
    currency: "EUR",
    positions: positions.sort((a, b) => b.value - a.value),
    updatedAt: new Date().toISOString(),
  };
}
