import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import type { JsonStore } from "./services/store.ts";

const COOKIE = "cairn_session";
const SESSION_DAYS = 180;
const MAX_FAILURES = 5;
const LOCK_MS = 60_000;

const sha256 = (s: string) => createHash("sha256").update(s).digest();
const hashToken = (t: string) => sha256(t).toString("hex");

/**
 * Protection par code d'accès, indispensable dès que l'app est joignable depuis
 * un autre appareil (téléphone). Cookie HttpOnly + SameSite=Strict, sessions
 * stockées hachées, verrouillage temporaire après plusieurs codes erronés.
 */
export function installAuth(app: Express, store: JsonStore, accessCode: string | undefined) {
  const failures = new Map<string, { count: number; until: number }>();

  const tokenOf = (req: Request) =>
    (req.headers.cookie ?? "")
      .split(";")
      .map((c) => c.trim().split("="))
      .find(([k]) => k === COOKIE)?.[1];

  const isAuthenticated = (req: Request) => {
    if (!accessCode) return true;
    const t = tokenOf(req);
    if (!t) return false;
    const h = hashToken(t);
    const now = new Date().toISOString();
    return store.read().sessions.some((s) => s.hash === h && s.expiresAt > now);
  };

  app.get("/api/auth/status", (req, res) =>
    res.json({ required: Boolean(accessCode), authenticated: isAuthenticated(req) }),
  );

  app.post("/api/auth/login", (req, res) => {
    if (!accessCode) return res.json({ ok: true });
    const ip = req.socket.remoteAddress ?? "?";
    const f = failures.get(ip);
    if (f && f.until > Date.now()) {
      return res.status(429).json({ error: "Trop d'essais. Réessayez dans une minute." });
    }
    const code = String((req.body as { code?: unknown })?.code ?? "");
    if (!timingSafeEqual(sha256(code), sha256(accessCode))) {
      const count = (f?.count ?? 0) + 1;
      failures.set(ip, { count, until: count >= MAX_FAILURES ? Date.now() + LOCK_MS : 0 });
      return res.status(401).json({ error: "Code incorrect." });
    }
    failures.delete(ip);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
    const now = new Date().toISOString();
    store.update((d) => {
      d.sessions = [...d.sessions.filter((s) => s.expiresAt > now), { hash: hashToken(token), expiresAt }];
    });
    const secure = req.secure ? "; Secure" : "";
    res.setHeader(
      "Set-Cookie",
      `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}${secure}`,
    );
    res.json({ ok: true });
  });

  app.post("/api/auth/logout", (req, res) => {
    const t = tokenOf(req);
    if (t) {
      const h = hashToken(t);
      store.update((d) => {
        d.sessions = d.sessions.filter((s) => s.hash !== h);
      });
    }
    res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
    res.status(204).end();
  });

  // Toutes les autres routes /api exigent une session, sauf le retour de la banque
  // (protégé par son propre paramètre « state » à usage unique).
  app.use("/api", (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/auth/") || req.path === "/banks/callback") return next();
    if (isAuthenticated(req)) return next();
    res.status(401).json({ error: "Code d'accès requis" });
  });
}
