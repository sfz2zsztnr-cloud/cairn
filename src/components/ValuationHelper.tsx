import { useState } from "react";
import type { Account, AccountKind } from "../../shared/types.ts";
import { api } from "../api.ts";
import { fmt } from "../format.ts";

const q = (parts: (string | undefined)[]) => encodeURIComponent(parts.filter(Boolean).join(" ").trim());

/** Sites où l'on trouve le prix du marché d'un objet, recherche déjà remplie. */
export function marketLinks(a: Account): { label: string; url: string }[] {
  const d = a.details ?? {};
  const query = q([d.brand, d.model, d.reference]) || q([a.name]);
  const ebaySold = { label: "eBay (ventes conclues)", url: `https://www.ebay.fr/sch/i.html?_nkw=${query}&LH_Sold=1&LH_Complete=1` };
  const catawiki = { label: "Catawiki (enchères)", url: `https://www.catawiki.com/fr/s?q=${query}` };
  const byKind: Partial<Record<AccountKind, { label: string; url: string }[]>> = {
    watch: [{ label: "Chrono24", url: `https://www.chrono24.fr/search/index.htm?dosearch=true&query=${query}` }, ebaySold],
    vehicle: [
      { label: "La Centrale (cote)", url: "https://www.lacentrale.fr/cote-voitures-occasion.html" },
      { label: "Leboncoin", url: `https://www.leboncoin.fr/recherche?category=2&text=${q([d.brand, d.model, d.year])}` },
    ],
    wine: [{ label: "Wine-Searcher", url: `https://www.wine-searcher.com/find/${q([d.brand, d.model]).replace(/%20/g, "+")}` }, catawiki],
    art: [catawiki, { label: "Drouot", url: `https://drouot.com/fr/s?query=${query}` }],
    jewelry: [catawiki, ebaySold],
    collectible: [ebaySold, catawiki],
  };
  return byKind[a.kind] ?? [];
}

/** Repère de décote d'un véhicule : environ −15 % par an depuis l'achat. */
export function vehicleDepreciation(a: Account, now = new Date()): number | undefined {
  if (a.kind !== "vehicle" || !a.purchasePrice) return undefined;
  const since = a.purchaseDate ? new Date(a.purchaseDate) : a.details?.year ? new Date(`${a.details.year}-07-01`) : undefined;
  if (!since || Number.isNaN(since.getTime())) return undefined;
  const years = Math.max(0, (now.getTime() - since.getTime()) / (365.25 * 24 * 3600_000));
  return Math.round((a.purchasePrice * Math.max(0.1, 0.85 ** years)) / 100) * 100;
}

const toNum = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

/**
 * Aide à l'estimation d'un objet : liens vers les prix du marché (Chrono24, La Centrale…)
 * et saisie rapide de la nouvelle valeur. Ces sites n'offrent pas d'accès automatique
 * autorisé : la valeur se recopie en un geste.
 */
export function ValuationHelper({ account: a, onSaved }: { account: Account; onSaved: () => Promise<void> }) {
  const links = marketLinks(a);
  const depreciation = vehicleDepreciation(a);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!links.length) return null;

  const save = async (v: number) => {
    setBusy(true);
    setError(undefined);
    try {
      await api.updateManual(a.id.replace(/^manual:/, ""), {
        name: a.name,
        institution: a.institution === "Saisie manuelle" ? undefined : a.institution,
        kind: a.kind,
        balance: v,
        purchasePrice: a.purchasePrice,
        purchaseDate: a.purchaseDate,
        details: a.details,
      });
      setValue("");
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="valuation">
      <h3>Estimer la valeur</h3>
      <p className="muted small">Regardez le prix des modèles identiques, puis notez votre estimation. Dernière estimation : {fmt.date(a.updatedAt)}.</p>
      <div className="link-chips">
        {links.map((l) => (
          <a key={l.label} className="chip" href={l.url} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>
        ))}
      </div>
      {depreciation !== undefined && (
        <button className="btn btn-block" disabled={busy} onClick={() => save(depreciation)}>
          Utiliser la décote type : ≈ {fmt.eur(depreciation)}
        </button>
      )}
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          const v = toNum(value);
          if (!(v >= 0)) return setError("Montant invalide");
          void save(v);
        }}
      >
        <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Nouvelle estimation (€)" aria-label="Nouvelle estimation en euros" />
        <button className="btn btn-primary" disabled={busy || !value.trim()}>{busy ? "…" : "Mettre à jour"}</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
