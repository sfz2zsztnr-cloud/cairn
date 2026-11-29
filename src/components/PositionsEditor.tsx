import { useEffect, useState } from "react";
import type { Account, SecurityHit } from "../../shared/types.ts";
import { api } from "../api.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";

const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

/** Lignes d'un compte titres saisi à la main : on saisit titre, quantité et PRU ; le cours se met à jour seul. */
export function PositionsEditor({ account, onChange }: { account: Account; onChange: () => void }) {
  const id = account.id.replace(/^manual:/, "");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SecurityHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [picked, setPicked] = useState<SecurityHit>();
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [cash, setCash] = useState(String(account.cash ?? 0).replace(".", ","));

  useEffect(() => {
    setSearched(false);
    if (picked || query.trim().length < 2) return setHits([]);
    const t = setTimeout(() => {
      api.searchSecurities(query.trim())
        .then((h) => { setHits(h); setSearched(true); })
        .catch((e) => setError(String(e.message ?? e)));
    }, 350);
    return () => clearTimeout(t);
  }, [query, picked]);

  const reset = () => {
    setPicked(undefined); setQuery(""); setQuantity(""); setUnitCost(""); setHits([]);
  };

  return (
    <div className="positions">
      {(account.positions ?? []).map((p) => {
        const gain = p.unitCost !== undefined ? p.value - p.unitCost * p.quantity : undefined;
        return (
          <div className="pos-row" key={p.symbol}>
            <div style={{ minWidth: 0 }}>
              <div className="title">{p.name}</div>
              <div className="sub">{p.symbol} · {fmt.qty(p.quantity)} × {fmt.eurCents(p.unitPrice)}{p.unitCost !== undefined ? ` · PRU ${fmt.eurCents(p.unitCost)}` : ""}</div>
            </div>
            <div className="right">
              <div className="title"><Amount value={p.value} format={fmt.eur} /></div>
              {gain !== undefined && <div className={`sub delta ${gain >= 0 ? "up" : "down"}`}><Amount value={gain} format={fmt.signedEur} /></div>}
            </div>
            <button
              className="btn btn-ghost btn-danger small"
              aria-label={`Supprimer ${p.name}`}
              onClick={async () => { await api.removePosition(id, p.symbol); onChange(); }}
            >✕</button>
          </div>
        );
      })}
      {!account.positions?.length && (
        <p className="muted small">
          Aucune ligne. Ajoutez vos titres ci-dessous : la valeur du compte sera alors la somme des lignes et des espèces.
        </p>
      )}

      <form
        className="cash-row"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.updateManual(id, { name: account.name, institution: account.institution, kind: account.kind, balance: num(cash) || 0 });
            onChange();
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          }
        }}
      >
        <label className="field" style={{ flex: 1 }}>Espèces disponibles (€)
          <input inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} />
        </label>
        <button className="btn">Enregistrer</button>
      </form>

      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!picked) return setError("Choisissez un titre dans la liste.");
          setBusy(true);
          try {
            await api.upsertPosition(id, {
              symbol: picked.symbol,
              name: picked.name,
              quantity: num(quantity),
              unitCost: unitCost ? num(unitCost) : undefined,
            });
            reset(); setError(undefined); onChange();
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field" style={{ position: "relative", gridColumn: "1 / -1" }}>
          Titre (nom, ticker ou ISIN)
          <input
            value={picked ? `${picked.name} (${picked.symbol})` : query}
            onChange={(e) => { setPicked(undefined); setQuery(e.target.value); }}
            placeholder="ex. FR0011869353 ou Amundi MSCI World"
            autoComplete="off"
          />
          {hits.length > 0 && !picked && (
            <ul className="hits" role="listbox">
              {hits.map((h) => (
                <li key={h.symbol} role="option" aria-selected={false} onClick={() => { setPicked(h); setHits([]); }}>
                  <b>{h.name}</b>
                  <span className="muted small"> {h.symbol} · {h.exchange} · {h.type}</span>
                </li>
              ))}
            </ul>
          )}
          {searched && !picked && hits.length === 0 && (
            <span className="small muted">Aucun titre trouvé. Essayez le ticker (ex. CW8) ou le nom.</span>
          )}
        </label>
        <label className="field">Quantité<input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required /></label>
        <label className="field">PRU (€, facultatif)<input inputMode="decimal" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} /></label>
        <button className="btn btn-primary" disabled={busy || !picked}>Ajouter la ligne</button>
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
