import type { Account, ConnectionStatus, PortfolioResponse } from "../../shared/types.ts";
import { snapshotOf, upsertSnapshot, withNotes } from "../../shared/portfolio.ts";
import type { AccountProvider } from "../providers/AccountProvider.ts";
import { demoHistory, DemoProvider } from "../providers/demo.ts";
import type { Store } from "./store.ts";

const CACHE_MS = 15 * 60_000;

/**
 * Interroge chaque source (en lecture), agrège les comptes et enregistre un point
 * d'historique par jour. Une source en erreur n'empêche pas d'afficher les autres.
 */
export class PortfolioService {
  private last?: PortfolioResponse;
  private readonly demo = new DemoProvider();

  constructor(
    private readonly providers: AccountProvider[],
    private readonly store: Store,
    private readonly forceDemo: boolean,
  ) {}

    /** Démo si forcée, ou tant qu'il n'y a ni source réelle configurée ni bien saisi à la main. */
  async isDemo(): Promise<boolean> {
    if (this.forceDemo) return true;
    if (this.providers.some((p) => p.source !== "manual" && p.isConfigured())) return false;
    return (await this.store.read()).manualAssets.length === 0;
  }

  invalidate() {
    this.last = undefined;
  }

  async get(force = false): Promise<PortfolioResponse> {
    const res = !force && this.last && Date.now() - Date.parse(this.last.syncedAt) < CACHE_MS ? this.last : await this.sync();
    const { notes, goal } = await this.store.read();
    return { ...res, accounts: withNotes(res.accounts, notes), ...(goal ? { goal } : {}) };
  }

  private async sync(): Promise<PortfolioResponse> {
    const demo = await this.isDemo();
    const accounts: Account[] = [];
    const connections: ConnectionStatus[] = [];
    const sources = demo ? [this.demo, ...this.providers.filter((p) => p.source === "manual")] : this.providers;

    await Promise.all(
      sources.map(async (p) => {
        const status: ConnectionStatus = {
          source: p.source,
          label: p.label,
          configured: p.isConfigured(),
          readOnly: true,
          detail: p.describe(),
        };
        if (status.configured) {
          try {
            accounts.push(...(await p.fetchAccounts()));
          } catch (e) {
            status.lastError = e instanceof Error ? e.message : String(e);
          }
        }
        connections.push(status);
      }),
    );
    if (demo) {
      for (const p of this.providers)
        if (p.source !== "manual")
          connections.push({ source: p.source, label: p.label, configured: false, readOnly: true, detail: p.describe() });
    }

    const today = new Date().toISOString().slice(0, 10);
    let history;
    if (demo) {
      history = demoHistory(accounts);
    } else {
      const snap = snapshotOf(accounts, today);
      // N'écrase pas le point du jour avec un total partiel si une source a échoué.
      if (!connections.some((c) => c.lastError)) {
        await this.store.update((d) => {
          d.history = upsertSnapshot(d.history, snap);
        });
      }
      history = upsertSnapshot((await this.store.read()).history, snap);
    }

    const order = (c: ConnectionStatus) => this.providers.findIndex((p) => p.source === c.source);
    this.last = {
      demo,
      accounts: accounts.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)),
      history,
      connections: connections.sort((a, b) => order(a) - order(b)),
      syncedAt: new Date().toISOString(),
    };
    return this.last;
  }
}
