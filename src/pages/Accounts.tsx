import { useState } from "react";
import { ACCOUNT_KIND_LABELS, ASSET_CLASSES, ASSET_CLASS_LABELS, SECURITIES_KINDS, type Account, type AccountKind, type AssetClass } from "../../shared/types.ts";
import { PositionsEditor } from "../components/PositionsEditor.tsx";
import { assetClassOf, totals } from "../../shared/portfolio.ts";
import { AccountRow } from "../components/AccountRow.tsx";
import { api } from "../api.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";
import { usePortfolio } from "../usePortfolio.tsx";

type Group = AssetClass | "loan";
const GROUP_LABEL = (g: Group) => (g === "loan" ? "Dettes" : ASSET_CLASS_LABELS[g]);

export function Accounts() {
  const { data, refresh } = usePortfolio();
  const [open, setOpen] = useState<string>();
  const [editing, setEditing] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState<string>();
  const accounts = data!.accounts;
  const t = totals(accounts);
  const groups: Group[] = [...ASSET_CLASSES, "loan"];
  const groupOf = (a: Account): Group => (a.kind === "loan" ? "loan" : assetClassOf(a.kind));

  return (
    <div className="grid">
      <section className="card">
        {groups.map((g) => {
          const list = accounts.filter((a) => groupOf(a) === g);
          if (!list.length) return null;
          const sum = list.reduce((s, a) => s + a.balance, 0);
          return (
            <div className="group" key={g}>
              <div className="group-head">
                {g !== "loan" && <span className="swatch" style={{ background: `var(--c-${g})` }} />}
                <h3>{GROUP_LABEL(g)}</h3>
                <b><Amount value={sum} format={fmt.eur} /></b>
              </div>
              {list.map((a) => (
                <div key={a.id}>
                <AccountRow
                  account={a}
                  total={g === "loan" ? undefined : t.assets}
                  actions={a.source === "manual" ? (
                    <div className="row-actions">
                    <button className="link-btn" onClick={() => { setEditing(editing === a.id ? undefined : a.id); setOpen(undefined); }}>
                      {editing === a.id ? "Fermer" : "Modifier"}
                    </button>
                    {SECURITIES_KINDS.includes(a.kind) && (
                      <button className="link-btn" onClick={() => { setOpen(open === a.id ? undefined : a.id); setEditing(undefined); }}>
                        {open === a.id ? "Fermer" : `Lignes (${a.positions?.length ?? 0})`}
                      </button>
                    )}
                    <button
                      className="link-btn danger"
                      onClick={async () => {
                        if (confirmDelete !== a.id) return setConfirmDelete(a.id);
                        await api.removeManual(a.id.replace(/^manual:/, ""));
                        setConfirmDelete(undefined);
                        await refresh(true);
                      }}
                    >
                      {confirmDelete === a.id ? "Confirmer ?" : "Supprimer"}
                    </button>
                    </div>
                  ) : null}
                />
                {open === a.id && <PositionsEditor account={a} onChange={() => refresh(true)} />}
                {editing === a.id && (
                  <EditManualForm account={a} onSaved={async () => { setEditing(undefined); await refresh(true); }} />
                )}
                </div>
              ))}
            </div>
          );
        })}
      </section>
      <ManualAssetForm onAdded={async (a) => { await refresh(true); if (SECURITIES_KINDS.includes(a.kind)) setOpen(a.id); }} />
    </div>
  );
}

const MANUAL_KINDS: AccountKind[] = ["pea", "cto", "per", "life_insurance", "real_estate", "savings", "crypto_wallet", "loan", "other"];

export function ManualAssetForm({ onAdded }: { onAdded: (a: Account) => void }) {
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [kind, setKind] = useState<AccountKind>("pea");
  const [balance, setBalance] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  return (
    <section className="card">
      <h2>Ajouter un bien ou un compte manuellement</h2>
      <p className="muted small" style={{ marginTop: -8 }}>
        Pour ce qu'aucun connecteur ne couvre : PEA ou compte-titres (Bourse Direct…), bien immobilier, prêt… Pour un PEA, vous ajoutez ensuite vos lignes une fois : les cours se mettent à jour seuls.
      </p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const a = await api.addManual({ name, institution, kind, balance: Number(balance.replace(/\s/g, "").replace(",", ".") || 0) });
            setName(""); setInstitution(""); setBalance(""); setError(undefined);
            onAdded(a);
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">Nom<input value={name} onChange={(e) => setName(e.target.value)} placeholder={SECURITIES_KINDS.includes(kind) ? "PEA" : "Appartement Paris 11e"} required /></label>
        <label className="field">Établissement<input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Facultatif" /></label>
        <label className="field">Type
          <select value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
            {MANUAL_KINDS.map((k) => <option key={k} value={k}>{ACCOUNT_KIND_LABELS[k]}</option>)}
          </select>
        </label>
        <label className="field">{kind === "loan" ? "Capital restant dû (€)" : SECURITIES_KINDS.includes(kind) ? "Espèces sur le compte (€)" : "Valeur (€)"}<input inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder={SECURITIES_KINDS.includes(kind) ? "0" : "250 000"} required={!SECURITIES_KINDS.includes(kind)} /></label>
        <button className="btn btn-primary" disabled={busy}>Ajouter</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}

const parseAmount = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

/** Modifier un compte saisi à la main : nom, établissement, et espèces (compte titres) ou valeur. */
function EditManualForm({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const securities = SECURITIES_KINDS.includes(account.kind);
  const initial = securities ? (account.cash ?? 0) : Math.abs(account.balance);
  const [name, setName] = useState(account.name);
  const [institution, setInstitution] = useState(account.institution === "Saisie manuelle" ? "" : account.institution);
  const [amount, setAmount] = useState(String(initial).replace(".", ","));
  const [error, setError] = useState<string>();
  const label = account.kind === "loan" ? "Capital restant dû (€)" : securities ? "Espèces disponibles (€)" : "Valeur (€)";

  return (
    <form
      className="positions form"
      onSubmit={async (e) => {
        e.preventDefault();
        const balance = parseAmount(amount);
        if (!Number.isFinite(balance)) return setError("Montant invalide");
        try {
          await api.updateManual(account.id.replace(/^manual:/, ""), { name, institution, kind: account.kind, balance });
          onSaved();
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }}
    >
      <label className="field">Nom<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label className="field">Établissement<input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Facultatif" /></label>
      <label className="field">{label}<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></label>
      <button className="btn btn-primary">Enregistrer</button>
      {securities && <p className="muted small" style={{ gridColumn: "1 / -1", margin: 0 }}>La valeur du compte = espèces + lignes au cours du jour.</p>}
      {error && <p className="error" style={{ gridColumn: "1 / -1" }}>{error}</p>}
    </form>
  );
}
