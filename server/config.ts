/** Configuration lue depuis les variables d'environnement (process.env ou bindings Cloudflare). */
export type Env = Record<string, unknown>;

export function createConfig(raw: Env) {
  const env = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string).trim() : "") || undefined;
  return {
    /** Adresse publique de l'app. Facultative : à défaut, on prend celle de la requête. */
    appUrl: env("APP_URL"),
    demoMode: env("DEMO_MODE") === "true",
    /** Code demandé à l'ouverture de l'app. Obligatoire dès qu'elle est accessible hors de l'ordinateur. */
    accessCode: env("ACCESS_CODE"),
    /** Déploiement sur Internet : cookie Secure, HSTS, code d'au moins 12 caractères. */
    publicDeploy: env("PUBLIC_DEPLOY") === "true",
    enableBanking: {
      appId: env("ENABLEBANKING_APP_ID"),
      /** Clé privée PEM (PKCS#8, « BEGIN PRIVATE KEY »). Les \n littéraux sont acceptés. */
      privateKey: env("ENABLEBANKING_PRIVATE_KEY")?.replace(/\\n/g, "\n"),
      apiUrl: "https://api.enablebanking.com",
    },
    kraken: { key: env("KRAKEN_API_KEY"), secret: env("KRAKEN_API_SECRET") },
    binance: { key: env("BINANCE_API_KEY"), secret: env("BINANCE_API_SECRET") },
  };
}

export type Config = ReturnType<typeof createConfig>;
