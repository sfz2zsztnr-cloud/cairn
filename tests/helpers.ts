import { createApp } from "../server/app.ts";
import { createConfig } from "../server/config.ts";
import { MemoryStore } from "../server/services/store.ts";

export function testApp(env: Record<string, string> = {}) {
  const { app } = createApp(createConfig(env), new MemoryStore());
  const call = (path: string, init?: RequestInit & { json?: unknown }) =>
    app.request(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    });
  return { app, call };
}
