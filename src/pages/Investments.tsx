import { useMemo, useState } from "react";
import { ASSET_CLASSES, ASSET_CLASS_LABELS, type AssetClass } from "../../shared/types.ts";
import { csvFileName, positionsCsv } from "../../shared/csv.ts";
import { unrealizedGain } from "../../shared/portfolio.ts";
import { saveTextFile } from "../download.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";
import { usePortfolio } from "../usePortfolio.tsx";
import { Delta } from "./Dashboard.tsx";

type SortKey = "name" | "value" | "gain" | "gainPct";

export function Investments() {
  const { data } = usePortfolio();
  const [sort, setSort] = useState<SortKey>("value");
  const [filter, setFilter] = useState<AssetClass | "all">("all");

  const rows = useMemo(() => {
    const all = data!.accounts.flatMap((a) =>
      (a.positions ?? []).map((p) => {
        const cost = p.unitCost !== undefined ? p.unitCost * p.quantity : undefined;
        const gain = cost !== undefined ? p.value - cost : undefined;
        return { ...p, account: a.name, institution: a.institution, cost, gain, gainPct: cost ? gain! / cost : undefined, key: `${a.id}:${p.symbol}` };
      }),
    ).filter((r) => r.assetClass !== "cash" && (filter === "all" || r.assetClass === filter));
    const dir = sort === "name" ? 1 : -1;
    return all.sort((a, b) => {
      const va = a[sort] ?? -Infinity;
      const vb = b[sort] ?? -Infinity;
      return (typeof va === "string" ? va.localeCompare(String(vb)) : (va as number) - (vb as number)) * dir;
    });
  }, [data, sort, filter]);

  const invested = rows.reduce((s, r) => s + r.value, 0);
  const g = unrealizedGain(data!.accounts);
  const held = new Set(data!.accounts.flatMap((a) => a.positions ?? []).map((p) => p.assetClass));
  const classes = ASSET_CLASSES.filter((c) => c !== "cash" && held.has(c));

  const Th = ({ k, children }: { k: SortKey; children: string }) => (
    <th aria-sort={sort === k ? (k === "name" ? "ascending" : "descending") : undefined} onClick={() => setSort(k)}>
      {children}{sort === k ? (k === "name" ? " ↑" : " ↓") : ""}
    </th>
  );

  return (
    <>
      <div className="tiles">
        <div className="card tile"><div className="label">Valeur des lignes</div><div className="value"><Amount value={invested} format={fmt.eur} /></div></div>
        <div className="card tile"><div className="label">Prix de revient total</div><div className="value"><Amount value={g.cost} format={fmt.eur} /></div></div>
        <div className="card tile"><div className="label">Plus-values latentes</div><div className="value"><Delta abs={g.gain} /></div>{g.cost ? <div className={`small num delta ${g.gain >= 0 ? "up" : "down"}`}>{fmt.pct(g.gain / g.cost)} sur le prix de revient</div> : null}</div>
      </div>
      <section className="card">
        <div className="card-head">
          <h2>Lignes détenues</h2>
          <div className="segmented" role="group" aria-label="Classe d'actifs">
            <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Toutes</button>
            {classes.map((c) => (
              <button key={c} aria-pressed={filter === c} onClick={() => setFilter(c)}>{ASSET_CLASS_LABELS[c]}</button>
            ))}
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="empty">Aucune ligne détaillée. Les comptes bancaires DSP2 ne remontent que des soldes ; les lignes viennent des plateformes crypto ou de la démo.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <Th k="name">Actif</Th>
                  <th className="hide-sm">Quantité</th>
                  <th className="hide-sm">PRU</th>
                  <th className="hide-sm">Cours</th>
                  <Th k="value">Valeur</Th>
                  <Th k="gain">+/- value</Th>
                  <Th k="gainPct">%</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <div style={{ fontWeight: 500, display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="swatch" style={{ background: `var(--c-${r.assetClass})` }} />
                        {r.name}
                      </div>
                      <div className="small muted">{r.symbol} · {r.account}</div>
                    </td>
                    <td className="num hide-sm">{fmt.qty(r.quantity)}</td>
                    <td className="hide-sm">{r.unitCost !== undefined ? <Amount value={r.unitCost} format={fmt.eurCents} /> : "–"}</td>
                    <td className="num hide-sm">{fmt.eurCents(r.unitPrice)}</td>
                    <td><Amount value={r.value} format={fmt.eur} /></td>
                    <td>{r.gain !== undefined ? <Delta abs={r.gain} /> : "–"}</td>
                    <td className={`num delta ${r.gainPct === undefined ? "" : r.gainPct >= 0 ? "up" : "down"}`}>{r.gainPct !== undefined ? fmt.pct(r.gainPct) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && (
          <button className="btn btn-ghost export-btn" onClick={() => saveTextFile(csvFileName("lignes"), positionsCsv(data!.accounts))}>
            Exporter toutes les lignes (CSV)
          </button>
        )}
      </section>
    </>
  );
}
