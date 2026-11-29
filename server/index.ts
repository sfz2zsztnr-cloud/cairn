import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join, resolve } from "node:path";
import { randomInt } from "node:crypto";
import express from "express";
import qrcode from "qrcode-terminal";
import { config } from "./config.ts";
import { createApp } from "./app.ts";

/**
 * `--lan` : rend l'app joignable depuis les appareils du même Wi-Fi (téléphone).
 * Un code d'accès est alors obligatoire ; s'il n'est pas dans .env, on en génère un
 * à 6 chiffres, conservé dans data/access-code.txt pour rester le même d'un lancement à l'autre.
 */
const lan = process.argv.includes("--lan");
const cfg = { ...config };

if (lan) {
  cfg.host = "0.0.0.0";
  if (!cfg.accessCode) {
    const file = join(cfg.dataDir, "access-code.txt");
    if (existsSync(file)) cfg.accessCode = readFileSync(file, "utf8").trim();
    else {
      mkdirSync(cfg.dataDir, { recursive: true });
      cfg.accessCode = String(randomInt(0, 1_000_000)).padStart(6, "0");
      writeFileSync(file, cfg.accessCode, { mode: 0o600 });
    }
  }
}

const loopback = ["127.0.0.1", "localhost", "::1"].includes(cfg.host);
if (!loopback && !cfg.accessCode) {
  console.error("Refus de démarrer : l'app serait accessible sur le réseau sans code d'accès. Définissez ACCESS_CODE.");
  process.exit(1);
}

const app = createApp(cfg);

// En production, le serveur sert aussi l'interface compilée.
const dist = resolve("dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(resolve(dist, "index.html")));
}

function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => i!.address);
}

app.listen(cfg.port, cfg.host, () => {
  if (!lan) {
    console.log(`Cairn sur http://localhost:${cfg.port}`);
    return;
  }
  const urls = lanAddresses().map((ip) => `http://${ip}:${cfg.port}`);
  console.log("\nCairn est accessible depuis votre téléphone (même Wi-Fi) :\n");
  for (const u of urls) console.log(`   ${u}`);
  if (urls[0]) {
    console.log("\nScannez ce QR code avec l'appareil photo du téléphone :\n");
    qrcode.generate(urls[0], { small: true });
  }
  console.log(`Code d'accès : ${cfg.accessCode}\n`);
  console.log("Puis « Ajouter à l'écran d'accueil » (Safari : bouton Partager ; Chrome : menu ⋮).");
  console.log("Laissez cette fenêtre ouverte : l'app s'arrête quand vous la fermez.\n");
});
