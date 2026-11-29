import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import qrcode from "qrcode-terminal";
import { createConfig } from "./config.ts";
import { createApp } from "./app.ts";
import { FileStore } from "./services/fileStore.ts";

/**
 * Lancement sur l'ordinateur. `--lan` rend l'app joignable depuis le Wi-Fi local avec
 * un code à 6 chiffres (généré et conservé dans data/access-code.txt si absent du .env).
 */
const lan = process.argv.includes("--lan");
const dataDir = process.env.DATA_DIR ?? "data";
const port = Number(process.env.PORT ?? 3001);
let host = process.env.HOST ?? "127.0.0.1";

// La clé Enable Banking peut aussi être un fichier local.
const keyPath = process.env.ENABLEBANKING_KEY_PATH ?? join(dataDir, "enablebanking.pem");
if (!process.env.ENABLEBANKING_PRIVATE_KEY && existsSync(keyPath)) {
  process.env.ENABLEBANKING_PRIVATE_KEY = readFileSync(keyPath, "utf8");
}
const cfg = createConfig(process.env);

if (lan) {
  host = "0.0.0.0";
  if (!cfg.accessCode) {
    const file = join(dataDir, "access-code.txt");
    mkdirSync(dataDir, { recursive: true });
    if (existsSync(file)) cfg.accessCode = readFileSync(file, "utf8").trim();
    else {
      cfg.accessCode = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
      writeFileSync(file, cfg.accessCode, { mode: 0o600 });
    }
  }
}
if (!["127.0.0.1", "localhost", "::1"].includes(host) && !cfg.accessCode) {
  console.error("Refus de démarrer : l'app serait accessible sur le réseau sans code d'accès. Définissez ACCESS_CODE.");
  process.exit(1);
}

const { app } = createApp(cfg, new FileStore(dataDir));
if (existsSync("dist")) {
  app.use("/*", serveStatic({ root: "./dist" }));
  app.get("*", serveStatic({ path: "./dist/index.html" })); // routes de l'interface (SPA)
}

serve({ fetch: app.fetch, port, hostname: host }, () => {
  if (!lan) return console.log(`Cairn sur http://localhost:${port}`);
  const urls = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => `http://${i!.address}:${port}`);
  console.log("\nCairn est accessible depuis votre téléphone (même Wi-Fi) :\n");
  for (const u of urls) console.log(`   ${u}`);
  if (urls[0]) {
    console.log("\nScannez ce QR code avec l'appareil photo du téléphone :\n");
    qrcode.generate(urls[0], { small: true });
  }
  console.log(`Code d'accès : ${cfg.accessCode}\n`);
  console.log("Puis « Ajouter à l'écran d'accueil » (Safari : Partager ; Chrome : menu ⋮).");
  console.log("Laissez cette fenêtre ouverte : l'app s'arrête quand vous la fermez.\n");
});
