import type { Context, Hono, Next } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { randomToken, safeEqual, sha256, toHex } from "./crypto.ts";
import type { Store } from "./services/store.ts";

const COOKIE = "cairn_session";
const SESSION_DAYS = 180;
/** Tous essais confondus : au-delà de 10 codes faux en une heure, plus personne n'essaie pendant 15 min. */
const MAX_FAILURES_PER_HOUR = 10;
const LOCK_MS = 15 * 60_000;

const hashToken = async (t: string) => toHex(await sha256(t));

/**
 * Protection par code d'accès, indispensable dès que l'app est joignable hors de l'ordinateur.
 * Cookie HttpOnly + SameSite=Strict, sessions stockées hachées, verrouillage après des essais ratés.
 * L'état de verrouillage est dans le Store (partagé entre les instances Cloudflare).
 */
export function installAuth(app: Hono, store: Store, accessCode: string | undefined, secureCookie: boolean) {
  const isAuthenticated = async (c: Context) => {
    if (!accessCode) return true;
    const t = getCookie(c, COOKIE);
    if (!t) return false;
    const h = await hashToken(t);
    const now = new Date().toISOString();
    return (await store.read()).sessions.some((s) => s.hash === h && s.expiresAt > now);
  };

  app.get("/api/auth/status", async (c) =>
    c.json({ required: Boolean(accessCode), authenticated: await isAuthenticated(c) }),
  );

  app.post("/api/auth/login", async (c) => {
    if (!accessCode) return c.json({ ok: true });
    const now = Date.now();
    if ((await store.read()).loginLockedUntil > now) {
      return c.json({ error: "Trop d'essais. Réessayez dans 15 minutes." }, 429);
    }
    const body = (await c.req.json().catch(() => ({}))) as { code?: unknown };
    if (!(await safeEqual(String(body.code ?? ""), accessCode))) {
      await store.update((d) => {
        d.loginFailures = [...d.loginFailures.filter((t) => t > now - 3_600_000), now];
        if (d.loginFailures.length >= MAX_FAILURES_PER_HOUR) {
          d.loginLockedUntil = now + LOCK_MS;
          d.loginFailures = [];
        }
      });
      return c.json({ error: "Code incorrect." }, 401);
    }
    const token = randomToken();
    const hash = await hashToken(token);
    const expiresAt = new Date(now + SESSION_DAYS * 86_400_000).toISOString();
    const iso = new Date(now).toISOString();
    await store.update((d) => {
      d.loginFailures = [];
      d.sessions = [...d.sessions.filter((s) => s.expiresAt > iso), { hash, expiresAt }];
    });
    setCookie(c, COOKIE, token, {
      path: "/",
      httpOnly: true,
      sameSite: "Strict",
      secure: secureCookie,
      maxAge: SESSION_DAYS * 86400,
    });
    return c.json({ ok: true });
  });

  app.post("/api/auth/logout", async (c) => {
    const t = getCookie(c, COOKIE);
    if (t) {
      const h = await hashToken(t);
      await store.update((d) => {
        d.sessions = d.sessions.filter((s) => s.hash !== h);
      });
    }
    deleteCookie(c, COOKIE, { path: "/" });
    return c.body(null, 204);
  });

  // Toutes les autres routes /api exigent une session, sauf le retour de la banque
  // (protégé par son propre « state » à usage unique).
  app.use("/api/*", async (c: Context, next: Next) => {
    const path = c.req.path;
    if (path.startsWith("/api/auth/") || path === "/api/banks/callback" || path === "/api/health") return next();
    if (await isAuthenticated(c)) return next();
    return c.json({ error: "Code d'accès requis" }, 401);
  });
}
