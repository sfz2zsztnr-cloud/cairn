import "dotenv/config";

const env = (k: string) => process.env[k]?.trim() || undefined;

export const config = {
  port: Number(env("PORT") ?? 3001),
  host: env("HOST") ?? "127.0.0.1",
  appUrl: env("APP_URL") ?? "http://localhost:5173",
  dataDir: env("DATA_DIR") ?? "data",
  demoMode: env("DEMO_MODE") === "true",
  /** Code demandé à l'ouverture de l'app. Obligatoire dès qu'elle est accessible hors de l'ordinateur. */
  accessCode: env("ACCESS_CODE"),
  enableBanking: {
    appId: env("ENABLEBANKING_APP_ID"),
    keyPath: env("ENABLEBANKING_KEY_PATH") ?? "data/enablebanking.pem",
    apiUrl: "https://api.enablebanking.com",
  },
  kraken: { key: env("KRAKEN_API_KEY"), secret: env("KRAKEN_API_SECRET") },
  binance: { key: env("BINANCE_API_KEY"), secret: env("BINANCE_API_SECRET") },
};
