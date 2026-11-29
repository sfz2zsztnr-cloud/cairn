import { createHmac } from "node:crypto";
import type { Account } from "../../shared/types.ts";
import type { AccountProvider } from "./AccountProvider.ts";
import { cryptoAccount } from "./cryptoAccount.ts";

/** Binance, avec une clé API « Enable Reading » uniquement. */
export class BinanceProvider implements AccountProvider {
  readonly source = "binance";
  readonly label = "Binance";
  constructor(private readonly creds: { key?: string; secret?: string }) {}

  isConfigured() {
    return Boolean(this.creds.key && this.creds.secret);
  }
  describe() {
    return "Clé API avec la seule permission « Enable Reading ».";
  }

  private async signedGet<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const query = new URLSearchParams({ ...params, timestamp: String(Date.now()) }).toString();
    const signature = createHmac("sha256", this.creds.secret!).update(query).digest("hex");
    const res = await fetch(`https://api.binance.com${path}?${query}&signature=${signature}`, {
      headers: { "X-MBX-APIKEY": this.creds.key! },
    });
    const json = (await res.json()) as T & { msg?: string };
    if (!res.ok) throw new Error(`Binance : ${json.msg ?? res.status}`);
    return json;
  }

  async fetchAccounts(): Promise<Account[]> {
    // Refuse de fonctionner si la clé peut faire autre chose que lire.
    const r = await this.signedGet<Record<string, unknown>>("/sapi/v1/account/apiRestrictions");
    const dangerous = Object.entries(r).filter(
      ([k, v]) => v === true && k !== "enableReading" && k !== "ipRestrict",
    );
    if (dangerous.length) {
      throw new Error(
        `Binance : la clé n'est pas en lecture seule (${dangerous.map(([k]) => k).join(", ")}). ` +
          "Créez une clé avec seulement « Enable Reading ».",
      );
    }
    const json = await this.signedGet<{ balances?: { asset: string; free: string; locked: string }[] }>(
      "/api/v3/account",
      { omitZeroBalances: "true" },
    );
    const balances: Record<string, number> = {};
    for (const b of json.balances ?? []) balances[b.asset] = Number(b.free) + Number(b.locked);
    return [await cryptoAccount(this.source, this.label, balances)];
  }
}
