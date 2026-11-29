import { existsSync } from "node:fs";
import { resolve } from "node:path";
import express from "express";
import { config } from "./config.ts";
import { createApp } from "./app.ts";

const app = createApp();

// En production, le serveur sert aussi l'interface compilée.
const dist = resolve("dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(resolve(dist, "index.html")));
}

app.listen(config.port, config.host, () => {
  console.log(`Cairn API sur http://${config.host}:${config.port}`);
});
