import { importPKCS8, SignJWT } from "jose";
import type { Account, AccountKind } from "../../shared/types.ts";
import type { BankSession, Store } from "../services/store.ts";
import type { AccountProvider } from "./AccountProvider.ts";

/**
 * Banques via Enable Banking, prestataire agréé d'information sur les comptes (AIS, DSP2).
 * Le consentement est donné directement sur le site de la banque : l'application ne voit
 * jamais vos identifiants, et l'accès AIS ne permet par nature que la lecture
 * (soldes, transactions). Le consentement expire seul (90 à 180 jours) et se révoque ici.
 */
export class EnableBankingProvider implements AccountProvider {
  readonly source = "enablebanking";
  readonly label = "Banques (Enable Banking, DSP2)";

  constructor(
    private readonly cfg: { appId?: string; privateKey?: string; apiUrl: string },
    private readonly store: Store,
  ) {}

  isConfigured() {
    return Boolean(this.cfg.appId && this.cfg.privateKey);
  }
  describe() {
    return "Accès DSP2 en lecture seule, consentement donné sur le site de votre banque.";
  }

  private async token(): Promise<string> {
    if (this.cfg.privateKey!.includes("BEGIN RSA PRIVATE KEY")) {
      throw new Error(
        "Enable Banking : clé au format PKCS#1. Convertissez-la : openssl pkcs8 -topk8 -nocrypt -in cle.pem",
      );
    }
    const key = await importPKCS8(this.cfg.privateKey!, "RS256");
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: "RS256", typ: "JWT", kid: this.cfg.appId! })
      .setIssuer("enablebanking.com")
      .setAudience("api.enablebanking.com")
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(key);
  }

  private async call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.cfg.apiUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Enable Banking ${path} : HTTP ${res.status} ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : {}) as T;
  }

  async listBanks(country: string): Promise<{ name: string; country: string; logo?: string }[]> {
    const r = await this.call<{ aspsps: { name: string; country: string; logo?: string }[] }>(
      "GET",
      `/aspsps?country=${encodeURIComponent(country)}&psu_type=personal`,
    );
    return r.aspsps.map(({ name, country, logo }) => ({ name, country, logo }));
  }

  /** Démarre le consentement : renvoie l'URL de la banque où l'utilisateur s'authentifie. */
  async startAuthorization(bank: string, country: string, state: string, redirectUrl: string) {
    const validUntil = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString();
    const r = await this.call<{ url: string }>("POST", "/auth", {
      access: { valid_until: validUntil },
      aspsp: { name: bank, country },
      state,
      redirect_url: redirectUrl,
      psu_type: "personal",
    });
    return r.url;
  }

  async completeAuthorization(code: string): Promise<BankSession> {
    type RawAccount = {
      uid: string;
      name?: string;
      account_id?: { iban?: string };
      cash_account_type?: string;
      currency?: string;
    };
    const r = await this.call<{
      session_id: string;
      accounts: RawAccount[];
      aspsp: { name: string; country: string };
      access: { valid_until: string };
    }>("POST", "/sessions", { code });
    const session: BankSession = {
      sessionId: r.session_id,
      bank: r.aspsp.name,
      country: r.aspsp.country,
      validUntil: r.access.valid_until,
      accounts: r.accounts.map((a) => ({
        uid: a.uid,
        name: a.name ?? a.account_id?.iban ?? "Compte",
        iban: a.account_id?.iban,
        cashAccountType: a.cash_account_type,
        currency: a.currency,
      })),
    };
    await this.store.update((d) => {
      d.bankSessions = [...d.bankSessions.filter((s) => s.bank !== session.bank), session];
    });
    return session;
  }

  async revoke(sessionId: string) {
    await this.call("DELETE", `/sessions/${encodeURIComponent(sessionId)}`).catch(() => undefined);
    await this.store.update((d) => {
      d.bankSessions = d.bankSessions.filter((s) => s.sessionId !== sessionId);
    });
  }

  async fetchAccounts(): Promise<Account[]> {
    const out: Account[] = [];
    const now = new Date().toISOString();
    for (const s of (await this.store.read()).bankSessions) {
      if (s.validUntil < now) continue;
      for (const a of s.accounts) {
        const r = await this.call<{
          balances: { balance_amount: { amount: string; currency: string }; balance_type: string }[];
        }>("GET", `/accounts/${encodeURIComponent(a.uid)}/balances`);
        const b = pickBalance(r.balances);
        if (!b) continue;
        const kind = kindOf(a.cashAccountType);
        const amount = Number(b.balance_amount.amount);
        out.push({
          id: `enablebanking:${a.uid}`,
          source: this.source,
          institution: s.bank,
          name: a.name,
          kind,
          balance: kind === "loan" ? -Math.abs(amount) : amount,
          currency: "EUR",
          updatedAt: now,
        });
      }
    }
    return out;
  }
}

const BALANCE_PREFERENCE = ["CLBD", "ITBD", "XPCD", "ITAV", "CLAV", "OPBD"];

export function pickBalance<T extends { balance_type: string }>(balances: T[]): T | undefined {
  for (const t of BALANCE_PREFERENCE) {
    const b = balances.find((x) => x.balance_type === t);
    if (b) return b;
  }
  return balances[0];
}

function kindOf(cashAccountType?: string): AccountKind {
  switch (cashAccountType) {
    case "CACC":
    case "CARD":
      return "checking";
    case "SVGS":
      return "savings";
    case "LOAN":
      return "loan";
    default:
      return "other";
  }
}
