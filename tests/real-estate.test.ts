import { describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { createConfig } from "../server/config.ts";
import { MemoryStore } from "../server/services/store.ts";
import { estimateFromSales, fetchSales, parseDvf, type EstimateProperty } from "../server/services/realEstate.ts";
import type { Account, PortfolioResponse } from "../shared/types.ts";
import { vehicleDepreciation, marketLinks } from "../src/components/ValuationHelper.tsx";

const HEAD =
  "id_mutation,date_mutation,numero_disposition,nature_mutation,valeur_fonciere,adresse_numero,adresse_suffixe,adresse_nom_voie,adresse_code_voie,code_postal,code_commune,nom_commune,code_departement,ancien_code_commune,ancien_nom_commune,id_parcelle,ancien_id_parcelle,numero_volume,lot1_numero,lot1_surface_carrez,lot2_numero,lot2_surface_carrez,lot3_numero,lot3_surface_carrez,lot4_numero,lot4_surface_carrez,lot5_numero,lot5_surface_carrez,nombre_lots,code_type_local,type_local,surface_reelle_bati,nombre_pieces_principales,code_nature_culture,nature_culture,code_nature_culture_speciale,nature_culture_speciale,surface_terrain,longitude,latitude";
const row = (id: string, date: string, nature: string, price: number, type: string, surface: number | "", lon = 4.85, lat = 45.75) =>
  `${id},${date},000001,${nature},${price},1,,RUE X,0001,69003,69383,Lyon 3e,69,,,P,,,,,,,,,,,,,1,2,${type},${surface},3,,,,,,${lon},${lat}`;

describe("estimation immobilière (DVF)", () => {
  it("ne garde que les ventes d'un seul logement, sans les dépendances ni les erreurs", () => {
    const csv = [
      HEAD,
      row("A", "2025-03-01", "Vente", 300000, "Appartement", 60), // 5 000 €/m²
      row("A", "2025-03-01", "Vente", 300000, "Dépendance", ""), // cave de la même vente : ignorée
      row("B", "2025-04-01", "Vente", 900000, "Appartement", 50), // deux logements vendus ensemble : exclu
      row("B", "2025-04-01", "Vente", 900000, "Appartement", 70),
      row("C", "2025-05-01", "Echange", 200000, "Appartement", 40), // pas une vente
      row("D", "2025-06-01", "Vente", 1, "Appartement", 40), // vente symbolique
      row("E", "2025-06-02", "Vente", 400000, "Maison", 100),
    ].join("\n");
    const all = parseDvf(csv);
    expect(all.map((s) => s.price)).toEqual([300000, 400000]);
    expect(parseDvf(csv, "apartment")).toHaveLength(1);
    expect(parseDvf(csv, "house")[0]).toMatchObject({ type: "house", surface: 100 });
  });

  it("prend la médiane du quartier s'il y a assez de ventes, sinon de la commune", () => {
    const place = { label: "", citycode: "69383", lat: 45.75, lon: 4.85 };
    const near = Array.from({ length: 15 }, (_, i) => ({ date: "2025-01-10", type: "apartment" as const, price: (5000 + i * 10) * 50, surface: 50, lat: 45.75, lon: 4.85 }));
    const far = Array.from({ length: 30 }, () => ({ date: "2025-01-10", type: "apartment" as const, price: 3000 * 50, surface: 50, lat: 45.8, lon: 4.95 }));
    const e = estimateFromSales([...near, ...far], place, "apartment", 70);
    expect(e).toMatchObject({ scope: "nearby", sales: 15, pricePerSqm: 5070, value: 354900 });
    const e2 = estimateFromSales([...near.slice(0, 5), ...far], place, "apartment", 70);
    expect(e2.scope).toBe("commune");
    expect(e2.pricePerSqm).toBe(3000);
    expect(() => estimateFromSales(far, place, "house", 70)).toThrow(/Pas assez/);
  });

  it("lit l'année la plus récente publiée, puis la précédente", async () => {
    const urls: string[] = [];
    const f = (async (url: string) => {
      urls.push(url);
      if (url.includes("/2026/")) return new Response("", { status: 404 });
      return new Response([HEAD, row("A", "2025-03-01", "Vente", 300000, "Appartement", 60)].join("\n"));
    }) as typeof fetch;
    const sales = await fetchSales("69383", "apartment", new Date("2026-11-29"), f);
    expect(sales).toHaveLength(2);
    expect(urls).toEqual([
      "https://files.data.gouv.fr/geo-dvf/latest/csv/2026/communes/69/69383.csv",
      "https://files.data.gouv.fr/geo-dvf/latest/csv/2025/communes/69/69383.csv",
      "https://files.data.gouv.fr/geo-dvf/latest/csv/2024/communes/69/69383.csv",
    ]);
  });

  const fakeEstimate: EstimateProperty = async ({ surface }) => ({
    place: { label: "10 Rue X 69003 Lyon", citycode: "69383", lat: 45.75, lon: 4.85 },
    estimate: { pricePerSqm: 5000, value: surface * 5000, sales: 42, scope: "nearby", from: "2024-07-01", to: "2025-06-30", updatedAt: new Date().toISOString() },
  });

  function setup(estimate: EstimateProperty) {
    const { app } = createApp(createConfig({}), new MemoryStore(), { quote: async () => 1, estimate });
    return (path: string, method = "GET", json?: unknown) =>
      app.request(path, { method, headers: { "Content-Type": "application/json" }, body: json ? JSON.stringify(json) : undefined });
  }

  it("valorise un bien à partir de son adresse et de sa surface, et suit la surface modifiée", async () => {
    const call = setup(fakeEstimate);
    const res = await call("/api/manual-assets", "POST", {
      name: "Appartement", kind: "real_estate", balance: 0, purchasePrice: 250000,
      property: { address: "10 rue X, Lyon", surface: 60, type: "apartment", autoValue: true },
    });
    expect(res.status).toBe(201);
    const a = (await res.json()) as Account;
    expect(a.balance).toBe(300000);
    expect(a.property).toMatchObject({ citycode: "69383", label: "10 Rue X 69003 Lyon" });

    const id = a.id.replace("manual:", "");
    const b = (await (await call(`/api/manual-assets/${id}`, "PUT", {
      name: "Appartement", kind: "real_estate", balance: 0,
      property: { address: "10 rue X, Lyon", surface: 62, type: "apartment", autoValue: true },
    })).json()) as Account;
    expect(b.balance).toBe(310000);

    const p = (await (await call("/api/portfolio")).json()) as PortfolioResponse;
    expect(p.accounts.find((x) => x.kind === "real_estate")?.balance).toBe(310000);
  });

  it("garde la valeur saisie si l'estimation automatique est désactivée", async () => {
    const call = setup(fakeEstimate);
    const a = (await (await call("/api/manual-assets", "POST", {
      name: "Maison", kind: "real_estate", balance: 420000,
      property: { address: "10 rue X, Lyon", surface: 100, type: "house", autoValue: false },
    })).json()) as Account;
    expect(a.balance).toBe(420000);
    expect(a.estimate?.value).toBe(500000);
  });

  it("explique pourquoi l'estimation est impossible", async () => {
    const call = setup(async () => { throw new Error("Adresse introuvable."); });
    const res = await call("/api/manual-assets", "POST", {
      name: "Maison", kind: "real_estate", balance: 0,
      property: { address: "nulle part", surface: 100, type: "house", autoValue: true },
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/Adresse introuvable.*décocher/);
    const preview = await call("/api/real-estate/estimate", "POST", { address: "x", surface: 3, type: "house" });
    expect(preview.status).toBe(400);
  });
});

describe("aide à l'estimation des objets", () => {
  const base: Account = { id: "manual:1", source: "manual", institution: "Saisie manuelle", name: "Sub", kind: "watch", balance: 9000, currency: "EUR", updatedAt: "2026-01-01" };
  it("prépare la recherche Chrono24 avec marque, modèle et référence", () => {
    const links = marketLinks({ ...base, details: { brand: "Rolex", model: "Submariner", reference: "124060" } });
    expect(links[0].url).toBe("https://www.chrono24.fr/search/index.htm?dosearch=true&query=Rolex%20Submariner%20124060");
  });
  it("calcule une décote type pour un véhicule", () => {
    const car = { ...base, kind: "vehicle" as const, purchasePrice: 30000, purchaseDate: "2024-11-29" };
    expect(vehicleDepreciation(car, new Date("2026-11-29"))).toBe(21700);
    expect(vehicleDepreciation({ ...base, purchasePrice: 30000 })).toBeUndefined();
  });
});
