import type { SecurityHit } from "../../shared/types.ts";

/**
 * Cours des actions/ETF/fonds via les points d'accès publics de Yahoo Finance
 * (sans compte ni clé). Ils ne sont pas officiels : en cas d'échec, l'appelant
 * garde le dernier cours connu.
 */
const UA = { "User-Agent": "Mozilla/5.0 (compatible; Cairn/0.3)" };
const TTL = 10 * 60_000;
const cache = new Map<string, { at: number; price: number }>();

async function rawQuote(symbol: string): Promise<{ price: number; currency: string }> {
  const res = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`,
    { headers: UA },
  );
  if (!res.ok) throw new Error(`Cours ${symbol} : HTTP ${res.status}`);
  const j = (await res.json()) as {
    chart?: { result?: { meta: { regularMarketPrice?: number; currency?: string } }[] };
  };
  const meta = j.chart?.result?.[0]?.meta;
  if (!meta?.regularMarketPrice) throw new Error(`Cours ${symbol} introuvable`);
  return { price: meta.regularMarketPrice, currency: meta.currency ?? "EUR" };
}

/** Cours en EUR (conversion automatique si le titre cote en USD, GBP…; GBp = pence). */
export async function eurQuote(symbol: string): Promise<number> {
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < TTL) return hit.price;
  const q = await rawQuote(symbol);
  let price = q.price;
  let currency = q.currency;
  if (currency === "GBp") {
    price /= 100;
    currency = "GBP";
  }
  if (currency !== "EUR") price *= (await rawQuote(`${currency}EUR=X`)).price;
  cache.set(symbol, { at: Date.now(), price });
  return price;
}

/** Recherche par nom, ticker ou ISIN. Les places européennes sont proposées en premier. */
export async function searchSecurities(q: string): Promise<SecurityHit[]> {
  const res = await fetch(
    `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0`,
    { headers: UA },
  );
  if (!res.ok) throw new Error(`Recherche : HTTP ${res.status}`);
  const j = (await res.json()) as {
    quotes?: { symbol: string; shortname?: string; longname?: string; exchDisp?: string; typeDisp?: string; quoteType?: string }[];
  };
  const PREFERRED = ["Paris", "Amsterdam", "XETRA", "Milan", "Brussels"];
  return (j.quotes ?? [])
    .filter((x) => ["EQUITY", "ETF", "MUTUALFUND"].includes(x.quoteType ?? ""))
    .map((x) => ({
      symbol: x.symbol,
      name: x.longname ?? x.shortname ?? x.symbol,
      exchange: x.exchDisp ?? "",
      type: x.typeDisp ?? x.quoteType ?? "",
    }))
    .sort((a, b) => Number(PREFERRED.includes(b.exchange)) - Number(PREFERRED.includes(a.exchange)));
}
