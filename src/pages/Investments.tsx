import { Fragment, useMemo, useState } from "react";
import { ASSET_CLASSES, ASSET_CLASS_LABELS, type AssetClass } from "../../shared/types.ts";
import { csvFileName, positionsCsv } from "../../shared/csv.ts";
import { positionRows, searchRows, summarizeRows } from "../../shared/portfolio.ts";
import { SearchBox } from "../components/SearchBox.tsx";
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
  const [query, setQuery] = useState("");

  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => {
    const all = searchRows(positionRows(data!.accounts), query).filter((r) => filter === "all" || r.assetClass === filter);
    const dir = sort === "name" ? 1 : -1;
    return all.sort((a, b) => {
      const va = a[sort] ?? -Infinity;
      const vb = b[sort] ?? -Infinity;
      return (typeof va === "string" ? va.localeCompare(String(vb)) : (va as number) - (vb as number)) * dir;
    });
  }, [data, sort, filter, query]);

  const sum = summarizeRows(rows);
  const searching = query.trim() !== "";
  const scope = (filter === "all" ? "" : ` · ${ASSET_CLASS_LABELS[filter]}`) + (searching ? " · recherche" : "");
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
        <div className="card tile">
          <div className="label">Valeur{scope || " des lignes"}</div>
          <div className="value"><Amount value={sum.value} format={fmt.eur} /></div>
          {(filter !== "all" || searching) && <div className="small muted num">{fmt.share(sum.weight)} des placements</div>}
        </div>
        <div className="card tile">
          <div className="label">Prix de revient</div>
          <div className="value">{sum.gainPct !== undefined ? <Amount value={sum.cost} format={fmt.eur} /> : "–"}</div>
          {sum.withoutCost > 0 && <div className="small muted">{sum.withoutCost} ligne{sum.withoutCost > 1 ? "s" : ""} sans PRU</div>}
        </div>
        <div className="card tile">
          <div className="label">Plus-values latentes{scope}</div>
          <div className="value">{sum.gainPct !== undefined ? <Delta abs={sum.gain} /> : "–"}</div>
          {sum.gainPct !== undefined && <div className={`small num delta ${sum.gain >= 0 ? "up" : "down"}`}>{fmt.pct(sum.gainPct)} sur le prix de revient</div>}
        </div>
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
        {classes.length > 0 && (
          <SearchBox value={query} onChange={setQuery} placeholder="Nom, ticker, ISIN ou compte" label="Rechercher dans mes placements" />
        )}
        {searching && (
          <p className="muted small holding-count" aria-live="polite">
            {rows.length === 0 ? "Aucune ligne ne correspond." : `${rows.length} ligne${rows.length > 1 ? "s" : ""} trouvée${rows.length > 1 ? "s" : ""}`}
          </p>
        )}
        {rows.length === 0 && searching ? null : rows.length === 0 ? (
          <div className="empty">Aucune ligne détaillée. Les comptes bancaires DSP2 ne remontent que des soldes ; les lignes viennent des plateformes crypto ou de la démo.</div>
        ) : (
          <div className="table-wrap">
            {!searching && <p className="small muted tap-hint">Touche une ligne pour voir son détail.</p>}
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
                {rows.map((r) => {
                  const isOpen = open === r.key;
                  return (
                  <Fragment key={r.key}>
                  <tr
                    className={`holding-row${isOpen ? " open" : ""}`}
                    tabIndex={0}
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : r.key)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(isOpen ? null : r.key); } }}
                  >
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
                  {isOpen && (
                    <tr className="holding-detail">
                      <td colSpan={7}>
                        <dl className="holding-facts">
                          <div><dt>Quantité</dt><dd className="num">{fmt.qty(r.quantity)}</dd></div>
                          <div><dt>Cours</dt><dd className="num">{fmt.eurCents(r.unitPrice)}</dd></div>
                          <div><dt>PRU</dt><dd>{r.unitCost !== undefined ? <Amount value={r.unitCost} format={fmt.eurCents} /> : "Non renseigné"}</dd></div>
                          <div><dt>Prix de revient</dt><dd>{r.cost !== undefined ? <Amount value={r.cost} format={fmt.eur} /> : "–"}</dd></div>
                          <div><dt>Poids</dt><dd className="num">{fmt.share(r.weight)} des placements</dd></div>
                          <div><dt>Compte</dt><dd>{r.account}{r.institution && r.institution !== r.account ? ` · ${r.institution}` : ""}</dd></div>
                          {r.isin && <div><dt>ISIN</dt><dd className="num">{r.isin}</dd></div>}
                        </dl>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                  );
                })}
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
