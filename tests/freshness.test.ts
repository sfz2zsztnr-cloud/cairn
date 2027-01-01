import { describe, expect, it } from "vitest";
import { needsReload, relativeAge } from "../shared/freshness.ts";

const now = Date.parse("2026-12-31T20:00:00Z");
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

describe("fraîcheur des données", () => {
  it("décrit l'âge en minutes, heures puis jours", () => {
    expect(relativeAge(ago(0.5), now)).toBe("à l'instant");
    expect(relativeAge(ago(1), now)).toBe("il y a 1 min");
    expect(relativeAge(ago(59), now)).toBe("il y a 59 min");
    expect(relativeAge(ago(60), now)).toBe("il y a 1 h");
    expect(relativeAge(ago(23 * 60 + 59), now)).toBe("il y a 23 h");
    expect(relativeAge(ago(24 * 60), now)).toBe("il y a 1 jour");
    expect(relativeAge(ago(72 * 60), now)).toBe("il y a 3 jours");
  });

  it("supporte une horloge en avance ou une date illisible", () => {
    expect(relativeAge(ago(-5), now)).toBe("à l'instant");
    expect(relativeAge("?", now)).toBe("à l'instant");
    expect(needsReload("?", now)).toBe(false);
  });

  it("ne recharge qu'après une heure", () => {
    expect(needsReload(ago(59), now)).toBe(false);
    expect(needsReload(ago(60), now)).toBe(true);
  });
});
