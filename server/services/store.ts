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
  /** Notes libres par identifiant de compte (champ facultatif, absent des anciens stores). */
  notes?: Record<string, string>;
  /** Objectif de patrimoine net en € (champ facultatif, absent des anciens stores). */
  goal?: number;
  /** Consentements DSP2 (identifiants de session révocables, jamais d'identifiants bancaires). */
  bankSessions: BankSession[];
  /** Sessions de l'app : empreinte SHA-256 du jeton, jamais le jeton lui-même. */
  sessions: { hash: string; expiresAt: string }[];
  /** « state » à usage unique des connexions bancaires en cours (anti-CSRF). */
  pendingBankStates: { state: string; at: number }[];
  /** Essais de code ratés récents (horodatages) et verrouillage global. */
  loginFailures: number[];
  loginLockedUntil: number;
}

export const emptyStore = (): StoreData => ({
  history: [],
  manualAssets: [],
  bankSessions: [],
  sessions: [],
  pendingBankStates: [],
  loginFailures: [],
  loginLockedUntil: 0,
});

/** Un seul document JSON : sur disque en local, dans Cloudflare KV en ligne. */
export interface Store {
  read(): Promise<StoreData>;
  update(fn: (d: StoreData) => void): Promise<StoreData>;
}

/** Stockage en mémoire (tests). */
export class MemoryStore implements Store {
  private data = emptyStore();
  async read() {
    return this.data;
  }
  async update(fn: (d: StoreData) => void) {
    fn(this.data);
    return this.data;
  }
}

interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

/** Stockage Cloudflare KV (offre gratuite : 1 000 écritures/jour, largement suffisant ici). */
export class KvStore implements Store {
  constructor(private readonly kv: KVLike, private readonly key = "store") {}
  async read(): Promise<StoreData> {
    const raw = await this.kv.get(this.key);
    return { ...emptyStore(), ...(raw ? JSON.parse(raw) : {}) };
  }
  async update(fn: (d: StoreData) => void) {
    const d = await this.read();
    fn(d);
    await this.kv.put(this.key, JSON.stringify(d));
    return d;
  }
}
