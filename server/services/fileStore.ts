import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { emptyStore, type Store, type StoreData } from "./store.ts";

/** Stockage local : data/store.json, lisible seulement par l'utilisateur système. */
export class FileStore implements Store {
  private readonly file: string;
  private data: StoreData;

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, "store.json");
    try {
      this.data = { ...emptyStore(), ...JSON.parse(readFileSync(this.file, "utf8")) };
    } catch {
      this.data = emptyStore();
    }
  }

  async read() {
    return this.data;
  }

  async update(fn: (d: StoreData) => void) {
    fn(this.data);
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
    chmodSync(this.file, 0o600);
    return this.data;
  }
}
