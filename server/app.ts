import { Hono } from "hono";
import type { Config } from "./config.ts";
import { installAuth } from "./auth.ts";
import { randomToken } from "./crypto.ts";
import type { Store } from "./services/store.ts";
import { PortfolioService } from "./services/portfolioService.ts";
import { EnableBankingProvider } from "./providers/enableBanking.ts";
import { KrakenProvider } from "./providers/kraken.ts";
import { BinanceProvider } from "./providers/binance.ts";
import { ManualProvider, validateManualInput, validatePositionInput, validatePropertyInput } from "./providers/manual.ts";
import { geocode, type EstimateProperty } from "./services/realEstate.ts";
import { eurQuote, searchSecurities } from "./services/quotes.ts";
import { cleanNote } from "../shared/portfolio.ts";
import { GOAL_MAX } from "../shared/goal.ts";
import { NOTE_MAX } from "../shared/types.ts";

/**
 * L'API, indépendante de l'hébergement : la même app tourne sous Node (ordinateur)
 * et sous Cloudflare Workers (en ligne, gratuit).
 */
export function createApp(cfg: Config, store: Store, deps: { quote?: (s: string) => Promise<number>; estimate?: EstimateProperty } = {}) {
  const bank = new EnableBankingProvider(cfg.enableBanking, store);
  const manual = new ManualProvider(store, deps.quote, deps.estimate);
  const providers = [bank, new KrakenProvider(cfg.kraken), new BinanceProvider(cfg.binance), manual];
  const portfolio = new PortfolioService(providers, store, cfg.demoMode);

  const app = new Hono();

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Frame-Options", "DENY");
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    if (cfg.publicDeploy) c.header("Strict-Transport-Security", "max-age=31536000");
  });

  installAuth(app, store, cfg.accessCode, cfg.publicDeploy);

  // Diagnostic public, sans donnée personnelle : la source de cours répond-elle depuis l'hébergeur ?
  app.get("/api/health", async (c) => {
    const check = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        return "ok";
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    };
    return c.json({
      quote: await check(() => (deps.quote ?? eurQuote)("CW8.PA")),
      search: await check(async () => {
        if (!(await searchSecurities("CW8")).length) throw new Error("aucun résultat");
      }),
      geocode: await check(() => geocode("1 place de la Comédie 69001 Lyon")),
      dvf: await check(async () => {
        const r = await fetch("https://files.data.gouv.fr/geo-dvf/latest/csv/2024/communes/01/01001.csv");
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        await r.body?.cancel();
      }),
    });
  });

  app.get("/api/portfolio", async (c) => c.json(await portfolio.get()));
  app.post("/api/sync", async (c) => c.json(await portfolio.get(true)));

  // Note libre sur un compte ou un bien (n'importe quelle source, lecture seule côté banque).
  app.put("/api/notes", async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as { accountId?: unknown; note?: unknown };
    const accountId = typeof b.accountId === "string" ? b.accountId : "";
    const { accounts } = await portfolio.get();
    if (!accountId || !accounts.some((a) => a.id === accountId)) return c.json({ error: "Compte introuvable" }, 404);
    if (typeof b.note === "string" && b.note.trim().length > NOTE_MAX) return c.json({ error: `Note trop longue (${NOTE_MAX} caractères max.)` }, 400);
    const note = cleanNote(b.note, NOTE_MAX);
    await store.update((d) => {
      const notes = { ...(d.notes ?? {}) };
      if (note) notes[accountId] = note;
      else delete notes[accountId];
      d.notes = notes;
    });
    return c.json({ accountId, note });
  });

  // Objectif de patrimoine net, gardé en ligne pour le retrouver sur tous les appareils. null = supprimer.
  app.put("/api/goal", async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as { goal?: unknown };
    if (!b || typeof b !== "object" || !("goal" in b)) return c.json({ error: "Objectif manquant" }, 400);
    const goal = b.goal === null ? undefined : b.goal;
    if (goal !== undefined && (typeof goal !== "number" || !Number.isFinite(goal) || goal <= 0 || goal > GOAL_MAX))
      return c.json({ error: "Objectif invalide" }, 400);
    await store.update((d) => {
      if (goal === undefined) delete d.goal;
      else d.goal = Math.round(goal);
    });
    return c.json({ goal: goal === undefined ? null : Math.round(goal) });
  });

  // --- Saisie manuelle -------------------------------------------------------
  app.post("/api/manual-assets", async (c) => {
    const a = await manual.add(validateManualInput(await c.req.json()));
    portfolio.invalidate();
    return c.json(a, 201);
  });
  app.put("/api/manual-assets/:id", async (c) => {
    const a = await manual.update(c.req.param("id"), validateManualInput(await c.req.json()));
    portfolio.invalidate();
    return a ? c.json(a) : c.json({ error: "Introuvable" }, 404);
  });
  app.delete("/api/manual-assets/:id", async (c) => {
    await manual.remove(c.req.param("id"));
    await store.update((d) => {
      if (d.notes) delete d.notes[`manual:${c.req.param("id")}`];
    });
    portfolio.invalidate();
    return c.body(null, 204);
  });

  // Estimation d'un bien immobilier (ventes DVF autour de l'adresse), avant enregistrement.
  app.post("/api/real-estate/estimate", async (c) =>
    c.json(await manual.previewProperty(validatePropertyInput(await c.req.json()))),
  );

  // --- Lignes des comptes titres saisis à la main ----------------------------
  app.get("/api/securities/search", async (c) => {
    const q = (c.req.query("q") ?? "").trim();
    return c.json(q.length < 2 ? [] : await searchSecurities(q.slice(0, 40)));
  });
  app.put("/api/manual-assets/:id/positions", async (c) => {
    const a = await manual.upsertPosition(c.req.param("id"), validatePositionInput(await c.req.json()));
    portfolio.invalidate();
    return a ? c.json(a) : c.json({ error: "Introuvable" }, 404);
  });
  app.delete("/api/manual-assets/:id/positions/:symbol", async (c) => {
    const a = await manual.removePosition(c.req.param("id"), c.req.param("symbol"));
    portfolio.invalidate();
    return a ? c.json(a) : c.json({ error: "Introuvable" }, 404);
  });

  // --- Banques (DSP2) --------------------------------------------------------
  const baseUrl = (c: { req: { url: string } }) => cfg.appUrl ?? new URL(c.req.url).origin;
  const notConfigured = { error: "Enable Banking n'est pas configuré (voir le guide)." };

  app.get("/api/banks", async (c) => {
    if (!bank.isConfigured()) return c.json(notConfigured, 400);
    return c.json(await bank.listBanks(c.req.query("country") ?? "FR"));
  });
  app.get("/api/banks/sessions", async (c) =>
    c.json((await store.read()).bankSessions.map(({ sessionId, bank, validUntil, accounts }) => ({
      sessionId, bank, validUntil, accounts: accounts.length,
    }))),
  );
  app.post("/api/banks/connect", async (c) => {
    if (!bank.isConfigured()) return c.json(notConfigured, 400);
    const { bank: name, country } = (await c.req.json()) as { bank?: string; country?: string };
    if (!name) return c.json({ error: "Banque requise" }, 400);
    const state = randomToken(16);
    const now = Date.now();
    await store.update((d) => {
      d.pendingBankStates = [...d.pendingBankStates.filter((p) => p.at > now - 15 * 60_000), { state, at: now }];
    });
    const url = await bank.startAuthorization(name, country ?? "FR", state, `${baseUrl(c)}/api/banks/callback`);
    return c.json({ url });
  });
  app.get("/api/banks/callback", async (c) => {
    const { code, state, error } = c.req.query();
    let valid = false;
    const now = Date.now();
    await store.update((d) => {
      valid = Boolean(state && d.pendingBankStates.some((p) => p.state === state && p.at > now - 15 * 60_000));
      d.pendingBankStates = d.pendingBankStates.filter((p) => p.state !== state);
    });
    if (error || !code || !valid) {
      return c.redirect(`${baseUrl(c)}/connexions?erreur=${encodeURIComponent(error ?? "consentement")}`);
    }
    await bank.completeAuthorization(code);
    portfolio.invalidate();
    return c.redirect(`${baseUrl(c)}/connexions?ok=1`);
  });
  app.delete("/api/banks/sessions/:id", async (c) => {
    await bank.revoke(c.req.param("id"));
    portfolio.invalidate();
    return c.body(null, 204);
  });

  app.onError((err, c) => {
    const message = err instanceof Error ? err.message : "Erreur";
    return c.json({ error: message }, message.startsWith("Enable Banking") ? 502 : 400);
  });

  return { app, portfolio };
}
