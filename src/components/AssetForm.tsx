import { useState } from "react";
import {
  ACCOUNT_KIND_LABELS,
  METALS,
  PROPERTY_TYPES,
  SECURITIES_KINDS,
  VALUABLE_KINDS,
  type Account,
  type AccountKind,
  type ManualAssetInput,
  type Metal,
  type PropertyEstimate,
  type PropertyType,
} from "../../shared/types.ts";
import { api } from "../api.ts";
import { fmt } from "../format.ts";
import { NAME_HINT, PURITY_PRESETS } from "../assetKinds.ts";

const toNum = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(/\s/g, "").replace(",", ".")));
const toStr = (n: number | undefined) => (n === undefined ? "" : String(n).replace(".", ","));

const BRAND_LABEL: Partial<Record<AccountKind, string>> = {
  watch: "Marque", jewelry: "Maison / joaillier", art: "Artiste", wine: "Domaine", vehicle: "Marque", collectible: "Catégorie",
};
const MODEL_LABEL: Partial<Record<AccountKind, string>> = {
  watch: "Modèle", jewelry: "Pièce", art: "Titre de l'œuvre", wine: "Cuvée / millésime", vehicle: "Modèle", collectible: "Description",
};
const REF_LABEL: Partial<Record<AccountKind, string>> = {
  watch: "Référence", jewelry: "Référence / certificat", art: "Technique / dimensions", vehicle: "Immatriculation (facultatif)",
};

/** Formulaire d'un actif saisi à la main, adapté au type (montre, or, PEA, bien immobilier…). */
export function AssetForm({
  kind,
  initial,
  submitLabel,
  onSubmit,
}: {
  kind: AccountKind;
  initial?: Account;
  submitLabel: string;
  onSubmit: (input: ManualAssetInput) => Promise<void>;
}) {
  const valuable = VALUABLE_KINDS.includes(kind);
  const securities = SECURITIES_KINDS.includes(kind);
  const metalKind = kind === "precious_metal";
  const tracksPurchase = valuable || metalKind || kind === "real_estate";

  const [name, setName] = useState(initial?.name ?? "");
  const [institution, setInstitution] = useState(initial?.institution === "Saisie manuelle" ? "" : (initial?.institution ?? ""));
  const [brand, setBrand] = useState(initial?.details?.brand ?? "");
  const [model, setModel] = useState(initial?.details?.model ?? "");
  const [reference, setReference] = useState(initial?.details?.reference ?? "");
  const [year, setYear] = useState(initial?.details?.year ?? "");
  const [value, setValue] = useState(
    toStr(initial ? (securities ? initial.cash : Math.abs(initial.balance)) : undefined),
  );
  const [purchasePrice, setPurchasePrice] = useState(toStr(initial?.purchasePrice));
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? "");
  const [metal, setMetal] = useState<Metal>(initial?.metal?.metal ?? "gold");
  const [grams, setGrams] = useState(toStr(initial?.metal?.grams));
  const [purity, setPurity] = useState(initial?.metal?.purity ?? 0.9999);
  const realEstate = kind === "real_estate";
  const [address, setAddress] = useState(initial?.property?.address ?? "");
  const [surface, setSurface] = useState(toStr(initial?.property?.surface));
  const [ptype, setPtype] = useState<PropertyType>(initial?.property?.type ?? "apartment");
  const [autoValue, setAutoValue] = useState(initial ? Boolean(initial.property?.autoValue) : true);
  const [preview, setPreview] = useState<{ label: string; estimate: PropertyEstimate }>();
  const [estimating, setEstimating] = useState(false);
  const located = realEstate && address.trim().length >= 5 && (toNum(surface) ?? 0) >= 9;
  const auto = realEstate && autoValue && located;
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const valueLabel =
    kind === "loan" ? "Capital restant dû (€)" : securities ? "Espèces disponibles (€)" : tracksPurchase ? "Valeur estimée aujourd'hui (€)" : "Valeur (€)";

  return (
    <form
      className="asset-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const pp = toNum(purchasePrice);
        const v = toNum(value);
        // Sans estimation, un bien de valeur est compté à son prix d'achat.
        // Or et immobilier en valeur automatique : la valeur est calculée par le serveur.
        const balance = metalKind ? 0 : (v ?? (tracksPurchase ? pp : undefined) ?? 0);
        if (Number.isNaN(balance) || (pp !== undefined && Number.isNaN(pp))) return setError("Montant invalide");
        // Sans nom saisi : « Omega Speedmaster », « Or 32,25 g », ou le type d'actif.
        const name2 =
          name.trim() ||
          [brand, model].filter(Boolean).join(" ").trim() ||
          (metalKind && grams ? `${METALS[metal]} ${grams} g` : "") ||
          (realEstate && preview ? `${PROPERTY_TYPES[ptype]} ${preview.label.replace(/^.*\d{5}\s*/, "")}` : "") ||
          ACCOUNT_KIND_LABELS[kind];
        setBusy(true);
        try {
          await onSubmit({
            name: name2,
            institution: institution || undefined,
            kind,
            balance,
            purchasePrice: tracksPurchase ? pp : undefined,
            purchaseDate: tracksPurchase && purchaseDate ? purchaseDate : undefined,
            details: valuable ? { brand, model, reference, year } : undefined,
            metal: metalKind ? { metal, grams: toNum(grams) ?? 0, purity } : undefined,
            property: located ? { address: address.trim(), surface: toNum(surface) ?? 0, type: ptype, autoValue } : undefined,
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      {valuable && (
        <div className="field-row">
          <label className="field">{BRAND_LABEL[kind] ?? "Marque"}<input value={brand} onChange={(e) => setBrand(e.target.value)} /></label>
          <label className="field">{MODEL_LABEL[kind] ?? "Modèle"}<input value={model} onChange={(e) => setModel(e.target.value)} /></label>
        </div>
      )}
      <label className="field">
        Nom affiché (facultatif)
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={NAME_HINT[kind] ?? "Nom"} />
      </label>
      {valuable && (
        <div className="field-row">
          {REF_LABEL[kind] && <label className="field">{REF_LABEL[kind]}<input value={reference} onChange={(e) => setReference(e.target.value)} /></label>}
          <label className="field">Année<input inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} placeholder="2021" /></label>
        </div>
      )}
      {(securities || ["savings", "loan", "other", "crypto_wallet"].includes(kind)) && (
        <label className="field">Établissement<input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Bourse Direct, Boursorama…" /></label>
      )}

      {metalKind && (
        <>
          <div className="field-row">
            <label className="field">Métal
              <select value={metal} onChange={(e) => setMetal(e.target.value as Metal)}>
                {Object.entries(METALS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label className="field">Poids total (g)<input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} placeholder="64,5" required /></label>
          </div>
          <label className="field">Titre (pureté)
            <select value={purity} onChange={(e) => setPurity(Number(e.target.value))}>
              {PURITY_PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
          <p className="hint">Valorisé automatiquement chaque jour au cours de l'{metal === "gold" ? "or" : "argent"}. Un Napoléon 20 F pèse 6,45 g.</p>
        </>
      )}

      {realEstate && (
        <>
          <label className="field">Adresse du bien
            <input value={address} onChange={(e) => { setAddress(e.target.value); setPreview(undefined); }} placeholder="12 rue de la République, 69002 Lyon" autoComplete="street-address" />
          </label>
          <div className="field-row">
            <label className="field">Type
              <select value={ptype} onChange={(e) => { setPtype(e.target.value as PropertyType); setPreview(undefined); }}>
                {Object.entries(PROPERTY_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label className="field">Surface habitable (m²)<input inputMode="decimal" value={surface} onChange={(e) => { setSurface(e.target.value); setPreview(undefined); }} placeholder="65" /></label>
          </div>
          <label className="check">
            <input type="checkbox" checked={autoValue} onChange={(e) => setAutoValue(e.target.checked)} />
            Valeur estimée automatiquement (ventes réelles du quartier, données publiques DVF)
          </label>
          {located && (
            <div className="estimate-box">
              {preview ? (
                <>
                  <div className="estimate-value">≈ {fmt.eur(preview.estimate.value)}</div>
                  <div className="muted small">{fmt.estimate(preview.estimate)}</div>
                  <div className="muted small">{preview.label}</div>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-block"
                  disabled={estimating}
                  onClick={async () => {
                    setEstimating(true);
                    setError(undefined);
                    try {
                      const r = await api.estimateProperty({ address: address.trim(), surface: toNum(surface) ?? 0, type: ptype, autoValue });
                      setPreview({ label: r.place.label, estimate: r.estimate });
                      if (!autoValue) setValue(toStr(r.estimate.value));
                    } catch (err) {
                      setError(err instanceof Error ? err.message : String(err));
                    } finally {
                      setEstimating(false);
                    }
                  }}
                >
                  {estimating ? "Recherche des ventes…" : "🔎 Estimer avec les ventes du quartier"}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {!metalKind && !auto && (
        <label className="field">{valueLabel}
          <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={securities ? "0" : tracksPurchase ? "Laisser vide = prix d'achat" : ""} required={!tracksPurchase && !securities} />
        </label>
      )}
      {tracksPurchase && (
        <div className="field-row">
          <label className="field">Prix d'achat (€)<input inputMode="decimal" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} /></label>
          <label className="field">Date d'achat<input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} /></label>
        </div>
      )}
      {securities && <p className="hint">Vous ajouterez ensuite vos lignes (actions, ETF) : leurs cours se mettent à jour seuls.</p>}
      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Enregistrement…" : submitLabel}</button>
    </form>
  );
}
