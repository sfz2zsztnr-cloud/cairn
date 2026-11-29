/// <reference types="@cloudflare/workers-types" />
import { createConfig } from "./config.ts";
import { createApp } from "./app.ts";
import { KvStore } from "./services/store.ts";

/**
 * Point d'entrée Cloudflare Workers (offre gratuite) :
 * - fetch : l'API ; l'interface est servie par les « static assets » de Workers ;
 * - scheduled : synchronisation automatique chaque jour (cron dans wrangler.jsonc),
 *   pour que l'historique se remplisse même sans ouvrir l'app.
 */
interface Env {
  CAIRN: KVNamespace;
  ASSETS: Fetcher;
  [key: string]: unknown;
}

function build(env: Env) {
  const cfg = createConfig({ ...env, PUBLIC_DEPLOY: "true" });
  if (!cfg.accessCode || cfg.accessCode.length < 12) {
    throw new Error("ACCESS_CODE manquant ou trop court (12 caractères minimum).");
  }
  return createApp(cfg, new KvStore(env.CAIRN));
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      return await build(env).app.fetch(req, env, ctx);
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
    }
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(build(env).portfolio.get(true).then(() => undefined));
  },
} satisfies ExportedHandler<Env>;
