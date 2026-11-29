import { createHash, createHmac } from "node:crypto";
import type { Account } from "../../shared/types.ts";
import type { AccountProvider } from "./AccountProvider.ts";
import { cryptoAccount } from "./cryptoAccount.ts";

const KRAKEN_ALIASES: Record<string, string> = { XBT: "BTC", XDG: "DOGE" };

/** XXBT → BTC, ZEUR → EUR, ETH2.S → ETH, DOT.S → DOT… */
export function normalizeKrakenAsset(raw: string): string {
  let s = raw.replace(/\.(S|M|F|B|P)$/, "").replace(/\d+$/, "");
  if (s.length === 4 && (s[0] === "X" || s[0] === "Z")) s = s.slice(1);
  return KRAKEN_ALIASES[s] ?? s;
}

export function krakenSignature(path: string, nonce: string, body: string, secret: string): string {
  const sha = createHash("sha256").update(nonce + body).digest();
  return createHmac("sha512", Buffer.from(secret, "base64"))
    .update(Buffer.concat([Buffer.from(path), sha]))
    .digest("base64");
}

/** Kraken, avec une clé API limitée à « Query Funds ». */
export class KrakenProvider implements AccountProvider {
  readonly source = "kraken";
  readonly label = "Kraken";
  constructor(private readonly creds: { key?: string; secret?: string }) {}

  isConfigured() {
    return Boolean(this.creds.key && this.creds.secret);
  }
  describe() {
    return "Clé API avec la seule permission « Query Funds ».";
  }

  async fetchAccounts(): Promise<Account[]> {
    const path = "/0/private/Balance";
    const nonce = String(Date.now() * 1000);
    const body = new URLSearchParams({ nonce }).toString();
    const res = await fetch(`https://api.kraken.com${path}`, {
      method: "POST",
      headers: {
        "API-Key": this.creds.key!,
        "API-Sign": krakenSignature(path, nonce, body, this.creds.secret!),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    const json = (await res.json()) as { error: string[]; result?: Record<string, string> };
    if (json.error?.length) throw new Error(`Kraken : ${json.error.join(", ")}`);
    const balances: Record<string, number> = {};
    for (const [asset, qty] of Object.entries(json.result ?? {})) {
      const s = normalizeKrakenAsset(asset);
      balances[s] = (balances[s] ?? 0) + Number(qty);
    }
    return [await cryptoAccount(this.source, this.label, balances)];
  }
}
