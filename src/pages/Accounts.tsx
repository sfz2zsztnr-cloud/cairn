import { ASSET_CLASSES, ASSET_CLASS_LABELS, type Account, type AssetClass } from "../../shared/types.ts";
import { assetClassOf, totals } from "../../shared/portfolio.ts";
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
  const t = totals(accounts);
  const groups: Group[] = [...ASSET_CLASSES, "loan"];
  const groupOf = (a: Account): Group => (a.kind === "loan" ? "loan" : assetClassOf(a.kind));

  return (
    <div className="grid">
      {groups.map((g) => {
        const list = accounts.filter((a) => groupOf(a) === g);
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
