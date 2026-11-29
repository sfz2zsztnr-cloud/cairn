import type { PropertyEstimate, PropertyType } from "../../shared/types.ts";

/**
 * Estimation d'un bien immobilier à partir des données publiques :
 *  - géocodage de l'adresse par la Géoplateforme (IGN / Base Adresse Nationale) ;
 *  - ventes réelles enregistrées par les notaires et l'administration fiscale
 *    (DVF, Etalab, fichiers par commune sur files.data.gouv.fr).
 * Prix au m² = médiane des ventes du même type (appartement/maison) dans un rayon
 * d'un kilomètre sur les 24 derniers mois, ou de toute la commune s'il y en a trop peu.
 */

export interface GeocodedAddress {
  label: string;
  citycode: string;
  lat: number;
  lon: number;
}

export interface Sale {
  date: string;
  type: PropertyType;
  price: number;
  surface: number;
  lat?: number;
  lon?: number;
}

type Fetch = typeof fetch;

export async function geocode(address: string, f: Fetch = fetch): Promise<GeocodedAddress> {
  const res = await f(
    `https://data.geopf.fr/geocodage/search?index=address&limit=1&q=${encodeURIComponent(address)}`,
  );
  if (!res.ok) throw new Error(`Géocodage : HTTP ${res.status}`);
  const j = (await res.json()) as {
    features?: { geometry: { coordinates: [number, number] }; properties: { label: string; citycode: string; score: number } }[];
  };
  const hit = j.features?.[0];
  if (!hit || hit.properties.score < 0.4) throw new Error("Adresse introuvable. Précisez la rue, le code postal et la ville.");
  const [lon, lat] = hit.geometry.coordinates;
  return { label: hit.properties.label, citycode: hit.properties.citycode, lat, lon };
}

/** Département du fichier DVF : 2 caractères (01…95, 2A, 2B), 3 pour l'outre-mer. */
const department = (citycode: string) => (citycode.startsWith("97") ? citycode.slice(0, 3) : citycode.slice(0, 2));

const TYPES: Record<string, PropertyType> = { Appartement: "apartment", Maison: "house" };

/**
 * Lit un fichier DVF communal. Une vente (« mutation ») peut compter plusieurs lignes
 * (parking, cave…) : on ne garde que les ventes d'un seul logement, sinon le prix
 * couvrirait plusieurs biens.
 */
export function parseDvf(csv: string, only?: PropertyType): Sale[] {
  const wanted = only ? [only === "house" ? ",Maison," : ",Appartement,"] : [",Appartement,", ",Maison,"];
  const headEnd = csv.indexOf("\n");
  const head = csv.slice(0, headEnd).split(",");
  const col = (n: string) => head.indexOf(n);
  const iId = col("id_mutation"), iDate = col("date_mutation"), iNature = col("nature_mutation");
  const iPrice = col("valeur_fonciere"), iType = col("type_local"), iSurf = col("surface_reelle_bati");
  const iLon = col("longitude"), iLat = col("latitude");
  if ([iId, iDate, iPrice, iType, iSurf].includes(-1)) throw new Error("Format DVF inattendu");

  const byId = new Map<string, { sale?: Sale; homes: number; nature: string }>();
  // On saute directement aux lignes de logement (le reste : caves, parkings, terrains) sans
  // découper tout le fichier : la lecture reste rapide même pour Paris ou Lyon.
  for (const marker of wanted) {
    let pos = headEnd;
    while ((pos = csv.indexOf(marker, pos)) !== -1) {
      const start = csv.lastIndexOf("\n", pos) + 1;
      let end = csv.indexOf("\n", pos);
      if (end === -1) end = csv.length;
      pos = end;
      const c = csv.slice(start, end).split(",");
      const type = TYPES[c[iType]];
      if (!type) continue;
      const id = c[iId];
      let m = byId.get(id);
      if (!m) byId.set(id, (m = { homes: 0, nature: c[iNature] }));
      m.homes++;
      m.sale = {
        date: c[iDate],
        type,
        price: Number(c[iPrice]),
        surface: Number(c[iSurf]),
        lat: c[iLat] ? Number(c[iLat]) : undefined,
        lon: c[iLon] ? Number(c[iLon]) : undefined,
      };
    }
  }
  const sales: Sale[] = [];
  for (const m of byId.values()) {
    const s = m.sale;
    if (m.homes !== 1 || !s || m.nature !== "Vente") continue;
    if (!(s.price > 0) || !(s.surface >= 9)) continue;
    const perSqm = s.price / s.surface;
    if (perSqm < 300 || perSqm > 40_000) continue; // erreurs de saisie, ventes symboliques
    sales.push(s);
  }
  return sales;
}

/**
 * Ventes récentes de la commune, en partant de l'année la plus récente publiée.
 * Les années plus anciennes ne sont lues que s'il manque des ventes : le calcul reste
 * léger, même pour les grandes villes (limite de temps de calcul des Workers gratuits).
 */
export async function fetchSales(citycode: string, type: PropertyType, now = new Date(), f: Fetch = fetch): Promise<Sale[]> {
  const y = now.getUTCFullYear();
  const sales: Sale[] = [];
  let read = 0;
  for (const year of [y, y - 1, y - 2, y - 3]) {
    const res = await f(`https://files.data.gouv.fr/geo-dvf/latest/csv/${year}/communes/${department(citycode)}/${citycode}.csv`);
    if (res.status === 404) {
      if (read === 0 && year > y - 2) continue; // année pas encore publiée
      break;
    }
    if (!res.ok) throw new Error(`Données DVF : HTTP ${res.status}`);
    sales.push(...parseDvf(await res.text(), type));
    if (++read >= 2 || sales.length >= ENOUGH) break;
  }
  return sales;
}

const ENOUGH = 300;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const x = (bLon - aLon) * rad * Math.cos(((aLat + bLat) / 2) * rad);
  const y = (bLat - aLat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

const MIN_NEARBY = 15;
const MIN_COMMUNE = 5;

/** Prix au m² médian des ventes comparables, sur les 24 mois précédant la dernière vente connue. */
export function estimateFromSales(
  sales: Sale[],
  place: GeocodedAddress,
  type: PropertyType,
  surface: number,
): Omit<PropertyEstimate, "updatedAt"> {
  const sameType = sales.filter((s) => s.type === type);
  if (sameType.length < MIN_COMMUNE) {
    throw new Error(`Pas assez de ventes de ${type === "house" ? "maisons" : "appartements"} récentes dans cette commune pour estimer.`);
  }
  const last = sameType.reduce((d, s) => (s.date > d ? s.date : d), "");
  const from = `${Number(last.slice(0, 4)) - 2}${last.slice(4)}`;
  const recent = sameType.filter((s) => s.date > from);
  const nearby = recent.filter((s) => s.lat !== undefined && s.lon !== undefined && distanceKm(place.lat, place.lon, s.lat, s.lon) <= 1);
  const [pool, scope] = nearby.length >= MIN_NEARBY ? [nearby, "nearby" as const] : [recent, "commune" as const];
  if (pool.length < MIN_COMMUNE) throw new Error("Pas assez de ventes récentes pour estimer ce bien.");
  const pricePerSqm = Math.round(median(pool.map((s) => s.price / s.surface)));
  return {
    pricePerSqm,
    value: Math.round((pricePerSqm * surface) / 100) * 100,
    sales: pool.length,
    scope,
    from: pool.reduce((d, s) => (s.date < d ? s.date : d), pool[0].date),
    to: pool.reduce((d, s) => (s.date > d ? s.date : d), pool[0].date),
  };
}

export type EstimateProperty = (input: { address: string; surface: number; type: PropertyType }) => Promise<{
  place: GeocodedAddress;
  estimate: PropertyEstimate;
}>;

export const estimateProperty: EstimateProperty = async ({ address, surface, type }) => {
  const place = await geocode(address);
  const sales = await fetchSales(place.citycode, type);
  return { place, estimate: { ...estimateFromSales(sales, place, type, surface), updatedAt: new Date().toISOString() } };
};
