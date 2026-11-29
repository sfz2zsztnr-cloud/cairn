/** Cours crypto en EUR via l'API publique CoinGecko (sans clé, sans compte). */
const COINGECKO_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  XRP: "ripple",
  ADA: "cardano",
  DOT: "polkadot",
  DOGE: "dogecoin",
  LTC: "litecoin",
  XLM: "stellar",
  LINK: "chainlink",
  AVAX: "avalanche-2",
  MATIC: "matic-network",
  POL: "polygon-ecosystem-token",
  ATOM: "cosmos",
  BNB: "binancecoin",
  USDT: "tether",
  USDC: "usd-coin",
  EURC: "euro-coin",
  TRX: "tron",
  NEAR: "near",
  UNI: "uniswap",
};

export const CRYPTO_NAMES: Record<string, string> = {
  BTC: "Bitcoin",
  ETH: "Ethereum",
  SOL: "Solana",
  USDT: "Tether",
  USDC: "USD Coin",
};

const FIAT = new Set(["EUR"]);

let cache: { at: number; prices: Record<string, number> } = { at: 0, prices: {} };

export async function eurPrices(symbols: string[]): Promise<Record<string, number>> {
  const wanted = symbols.filter((s) => !FIAT.has(s) && COINGECKO_IDS[s]);
  const missing = wanted.filter((s) => cache.prices[s] === undefined);
  if (missing.length || Date.now() - cache.at > 5 * 60_000) {
    const ids = [...new Set(wanted.map((s) => COINGECKO_IDS[s]))].join(",");
    if (ids) {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=eur`,
      );
      if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
      const body = (await res.json()) as Record<string, { eur?: number }>;
      const prices: Record<string, number> = { ...cache.prices };
      for (const s of wanted) {
        const p = body[COINGECKO_IDS[s]]?.eur;
        if (p !== undefined) prices[s] = p;
      }
      cache = { at: Date.now(), prices };
    }
  }
  const out: Record<string, number> = { EUR: 1 };
  for (const s of symbols) if (cache.prices[s] !== undefined) out[s] = cache.prices[s];
  return out;
}
