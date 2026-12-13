import { ASSET_CLASSES, ASSET_CLASS_LABELS, type Account, type AssetClass } from "../../shared/types.ts";
import { useState } from "react";
import { assetClassOf, searchAccounts, totals } from "../../shared/portfolio.ts";
import { accountsCsv, csvFileName } from "../../shared/csv.ts";
import { AccountRow } from "../components/AccountRow.tsx";
import { saveTextFile } from "../download.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";
import { useUi } from "../ui.tsx";
import { usePortfolio } from "../usePortfolio.tsx";

type Group = AssetClass | "loan";
const GROUP_LABEL = (g: Group) => (g === "loan" ? "Dettes" : ASSET_CLASS_LABELS[g]);

export function Accounts() {
  const { data } = usePortfolio();
  const { openAdd } = useUi();
  const accounts = data!.accounts;
  const [query, setQuery] = useState("");
  const shown = searchAccounts(accounts, query);
  const searching = query.trim() !== "";
  const t = totals(accounts);
  const groups: Group[] = [...ASSET_CLASSES, "loan"];
  const groupOf = (a: Account): Group => (a.kind === "loan" ? "loan" : assetClassOf(a.kind));

  return (
    <div className="grid">
      <div className="search-box" role="search">
        <svg className="search-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" />
        </svg>
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Rechercher un compte ou un bien"
          aria-label="Rechercher dans mes comptes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        />
        {searching && (
          <button className="search-clear" onClick={() => setQuery("")} aria-label="Effacer la recherche">×</button>
        )}
      </div>
      {searching && (
        <p className="muted small search-count" aria-live="polite">
          {shown.length === 0
            ? "Aucun compte ne correspond."
            : `${shown.length} compte${shown.length > 1 ? "s" : ""} sur ${accounts.length}`}
        </p>
      )}
      {groups.map((g) => {
        const list = shown.filter((a) => groupOf(a) === g);
        if (!list.length) return null;
        const sum = list.reduce((s, a) => s + a.balance, 0);
        return (
          <section className="card card-list" key={g}>
            <div className="group-head">
              {g !== "loan" && <span className="swatch" style={{ background: `var(--c-${g})` }} />}
              <h3>{GROUP_LABEL(g)}</h3>
              <b><Amount value={sum} format={fmt.eur} /></b>
            </div>
            {list.map((a) => <AccountRow key={a.id} account={a} total={g === "loan" ? undefined : t.assets} />)}
          </section>
        );
      })}
      <button className="add-card" onClick={() => openAdd()}>
        <span className="add-plus" aria-hidden>+</span>
        <span>
          <b>Ajouter un actif</b>
          <span className="muted small"> Montre, or, PEA, bien immobilier, crédit…</span>
        </span>
      </button>
      <button className="btn btn-ghost export-btn" onClick={() => saveTextFile(csvFileName("comptes"), accountsCsv(accounts))}>
        Exporter mes comptes (CSV)
      </button>
    </div>
  );
}
