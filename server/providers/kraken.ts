import { fromBase64, hmac, sha256, toBase64 } from "../crypto.ts";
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

export async function krakenSignature(path: string, nonce: string, body: string, secret: string): Promise<string> {
  const digest = new Uint8Array(await sha256(nonce + body));
  const pathBytes = new TextEncoder().encode(path);
  const msg = new Uint8Array(pathBytes.length + digest.length);
  msg.set(pathBytes);
  msg.set(digest, pathBytes.length);
  return toBase64(await hmac("SHA-512", fromBase64(secret), msg));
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
        "API-Sign": await krakenSignature(path, nonce, body, this.creds.secret!),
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
