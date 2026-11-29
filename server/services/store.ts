import { mkdirSync, readFileSync, renameSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import type { Account, Snapshot } from "../../shared/types.ts";

export interface BankSession {
  sessionId: string;
  bank: string;
  country: string;
  validUntil: string;
  accounts: { uid: string; name: string; iban?: string; cashAccountType?: string; currency?: string }[];
}

export interface StoreData {
  history: Snapshot[];
  manualAssets: Account[];
  bankSessions: BankSession[];
  /** Sessions de connexion à l'app (hash SHA-256 du jeton, jamais le jeton lui-même). */
  sessions: { hash: string; expiresAt: string }[];
}

const EMPTY: StoreData = { history: [], manualAssets: [], bankSessions: [], sessions: [] };

/**
 * Stockage local dans un fichier JSON (lisible seulement par l'utilisateur système).
 * Il ne contient jamais d'identifiant bancaire : seulement des identifiants de session
 * de consentement DSP2, révocables à tout moment, et l'historique des soldes.
 */
export class JsonStore {
  private readonly file: string;
  private data: StoreData;

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, "store.json");
    try {
      this.data = { ...EMPTY, ...JSON.parse(readFileSync(this.file, "utf8")) };
    } catch {
      this.data = structuredClone(EMPTY);
    }
  }

  read(): Readonly<StoreData> {
    return this.data;
  }

  update(fn: (d: StoreData) => void): void {
    fn(this.data);
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
    chmodSync(this.file, 0o600);
  }
}
