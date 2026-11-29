import { randomBytes } from "node:crypto";
import express, { type Request, type Response, type NextFunction } from "express";
import { config } from "./config.ts";
import { JsonStore } from "./services/store.ts";
import { PortfolioService } from "./services/portfolioService.ts";
import { EnableBankingProvider } from "./providers/enableBanking.ts";
import { KrakenProvider } from "./providers/kraken.ts";
import { BinanceProvider } from "./providers/binance.ts";
import { ManualProvider, validateManualInput } from "./providers/manual.ts";
import { installAuth } from "./auth.ts";

export function createApp(cfg = config) {
  const store = new JsonStore(cfg.dataDir);
  const bank = new EnableBankingProvider(cfg.enableBanking, store);
  const manual = new ManualProvider(store);
  const providers = [bank, new KrakenProvider(cfg.kraken), new BinanceProvider(cfg.binance), manual];
  const portfolio = new PortfolioService(providers, store, cfg.demoMode);
  const pendingStates = new Map<string, number>();

  const app = express();
  app.use(express.json({ limit: "20kb" }));
  app.disable("x-powered-by");
  installAuth(app, store, cfg.accessCode);

  const wrap =
    (fn: (req: Request, res: Response) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) =>
      fn(req, res).catch(next);

  app.get("/api/portfolio", wrap(async (_req, res) => res.json(await portfolio.get())));
  app.post("/api/sync", wrap(async (_req, res) => res.json(await portfolio.get(true))));

  // --- Saisie manuelle -------------------------------------------------------
  app.post("/api/manual-assets", (req, res) => {
    const a = manual.add(validateManualInput(req.body));
    portfolio.invalidate();
    res.status(201).json(a);
  });
  app.put("/api/manual-assets/:id", (req, res) => {
    const a = manual.update(String(req.params.id), validateManualInput(req.body));
    portfolio.invalidate();
    a ? res.json(a) : res.status(404).json({ error: "Introuvable" });
  });
  app.delete("/api/manual-assets/:id", (req, res) => {
    manual.remove(String(req.params.id));
    portfolio.invalidate();
    res.status(204).end();
  });

  // --- Banques (DSP2) --------------------------------------------------------
  const requireBank = (_req: Request, res: Response, next: NextFunction) =>
    bank.isConfigured()
      ? next()
      : res.status(400).json({ error: "Enable Banking n'est pas configuré (voir .env.example)." });

  app.get("/api/banks", requireBank, wrap(async (req, res) =>
    res.json(await bank.listBanks(String(req.query.country ?? "FR"))),
  ));
  app.get("/api/banks/sessions", (_req, res) =>
    res.json(store.read().bankSessions.map(({ sessionId, bank, validUntil, accounts }) => ({
      sessionId, bank, validUntil, accounts: accounts.length,
    }))),
  );
  app.post("/api/banks/connect", requireBank, wrap(async (req, res) => {
    const { bank: name, country } = req.body as { bank?: string; country?: string };
    if (!name) return res.status(400).json({ error: "Banque requise" });
    const state = randomBytes(16).toString("hex");
    pendingStates.set(state, Date.now());
    const url = await bank.startAuthorization(
      name, country ?? "FR", state, `${cfg.appUrl}/api/banks/callback`,
    );
    res.json({ url });
  }));
  app.get("/api/banks/callback", wrap(async (req, res) => {
    const { code, state, error } = req.query as Record<string, string | undefined>;
    const issued = state ? pendingStates.get(state) : undefined;
    if (state) pendingStates.delete(state);
    if (error || !code || !issued || Date.now() - issued > 15 * 60_000) {
      return res.redirect(`${cfg.appUrl}/connexions?erreur=${encodeURIComponent(error ?? "consentement")}`);
    }
    await bank.completeAuthorization(code);
    portfolio.invalidate();
    res.redirect(`${cfg.appUrl}/connexions?ok=1`);
  }));
  app.delete("/api/banks/sessions/:id", wrap(async (req, res) => {
    await bank.revoke(String(req.params.id));
    portfolio.invalidate();
    res.status(204).end();
  }));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : "Erreur";
    res.status(message.startsWith("Enable Banking") ? 502 : 400).json({ error: message });
  });

  return app;
}
