import { useState } from "react";
import { ACCOUNT_KIND_LABELS, ASSET_CLASSES, ASSET_CLASS_LABELS, type Account, type AccountKind, type AssetClass } from "../../shared/types.ts";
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
                <AccountRow
                  key={a.id}
                  account={a}
                  total={g === "loan" ? undefined : t.assets}
                  actions={a.source === "manual" ? (
                    <button
                      className="btn btn-ghost btn-danger small"
                      style={{ padding: "0 4px" }}
                      onClick={async () => {
                        await api.removeManual(a.id.replace(/^manual:/, ""));
                        await refresh(true);
                      }}
                    >
                      Supprimer
                    </button>
                  ) : null}
                />
              ))}
            </div>
          );
        })}
      </section>
      <ManualAssetForm onAdded={() => refresh(true)} />
    </div>
  );
}

const MANUAL_KINDS: AccountKind[] = ["real_estate", "savings", "pea", "cto", "per", "life_insurance", "crypto_wallet", "loan", "other"];

export function ManualAssetForm({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [kind, setKind] = useState<AccountKind>("real_estate");
  const [balance, setBalance] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  return (
    <section className="card">
      <h2>Ajouter un bien ou un compte manuellement</h2>
      <p className="muted small" style={{ marginTop: -8 }}>
        Pour ce qu'aucun connecteur ne couvre : bien immobilier, PEA chez un courtier non compatible DSP2, prêt familial…
      </p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api.addManual({ name, institution, kind, balance: Number(balance.replace(/\s/g, "").replace(",", ".")) });
            setName(""); setInstitution(""); setBalance(""); setError(undefined);
            onAdded();
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">Nom<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Appartement Paris 11e" required /></label>
        <label className="field">Établissement<input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Facultatif" /></label>
        <label className="field">Type
          <select value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
            {MANUAL_KINDS.map((k) => <option key={k} value={k}>{ACCOUNT_KIND_LABELS[k]}</option>)}
          </select>
        </label>
        <label className="field">{kind === "loan" ? "Capital restant dû (€)" : "Valeur (€)"}<input inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="250 000" required /></label>
        <button className="btn btn-primary" disabled={busy}>Ajouter</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
