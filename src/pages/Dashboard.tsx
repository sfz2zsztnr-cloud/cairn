import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { allocationByClass, allocationByInstitution, change, changeByClass, filterHistory, monthlyChanges, rangeExtremes, totals, unrealizedGain, yearlyChanges, type Range } from "../../shared/portfolio.ts";
import { AllocationDonut } from "../components/AllocationDonut.tsx";
import { NetWorthChart } from "../components/NetWorthChart.tsx";
import { AccountRow } from "../components/AccountRow.tsx";
import { ChangeBreakdown } from "../components/ChangeBreakdown.tsx";
import { GoalCard } from "../components/GoalCard.tsx";
import { InstitutionBreakdown } from "../components/InstitutionBreakdown.tsx";
import { MonthlyChanges, YearlyChanges } from "../components/PeriodChanges.tsx";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";
import { usePortfolio } from "../usePortfolio.tsx";

const RANGES: Range[] = ["1M", "6M", "AN", "1A", "TOUT"];
/** Texte qui suit une variation : « +1 200 € (+2 %) sur 1 mois ». */
const RANGE_TEXT: Record<Range, string> = {
  "1M": "sur 1 mois",
  "6M": "sur 6 mois",
  AN: "depuis le 1er janvier",
  "1A": "sur 1 an",
  TOUT: "sur toute la période",
};
const rangeButton = (r: Range) => (r === "TOUT" ? "Tout" : r === "AN" ? String(new Date().getFullYear()) : r);

export function Delta({ abs, pct }: { abs: number; pct?: number }) {
  const dir = abs > 0 ? "up" : abs < 0 ? "down" : "";
  return (
    <span className={`delta ${dir}`}>
      {abs !== 0 && <span className="delta-arrow" aria-hidden="true">{abs > 0 ? "▲ " : "▼ "}</span>}
      <Amount value={abs} format={fmt.signedEur} />
      {pct !== undefined && <span className="num"> ({fmt.pct(pct)})</span>}
    </span>
  );
}

export function Dashboard() {
  const { data, refresh } = usePortfolio();
  const [range, setRange] = useState<Range>("1A");
  const accounts = data!.accounts;
  const t = totals(accounts);
  const byClass = useMemo(() => allocationByClass(accounts), [accounts]);
  const byInstitution = useMemo(() => allocationByInstitution(accounts), [accounts]);
  const [split, setSplit] = useState<"class" | "institution">("class");
  const series = useMemo(() => filterHistory(data!.history, range), [data, range]);
  const ch = change(series);
  const ext = useMemo(() => rangeExtremes(series), [series]);
  const breakdown = useMemo(() => changeByClass(series), [series]);
  const months = useMemo(() => monthlyChanges(data!.history, 6), [data]);
  const years = useMemo(() => yearlyChanges(data!.history), [data]);
  const [step, setStep] = useState<"month" | "year">("month");
  const byYear = step === "year" && years.length > 1;
  const gain = unrealizedGain(accounts);
  const top = accounts.filter((a) => a.kind !== "loan").slice(0, 6);

  return (
    <div className="grid">
      <section className="card hero-card">
        <div className="card-head">
          <div>
            <div className="hero-label">Patrimoine net</div>
            <div className="hero-value"><Amount value={t.net} format={fmt.eur} /></div>
            <Delta abs={ch.abs} pct={ch.pct} />
            <span className="muted small"> {RANGE_TEXT[range]}</span>
          </div>
          <div className="segmented" role="group" aria-label="Période">
            {RANGES.map((r) => (
              <button key={r} aria-pressed={r === range} aria-label={r === "AN" ? "Depuis le 1er janvier" : undefined} onClick={() => setRange(r)}>
                {rangeButton(r)}
              </button>
            ))}
          </div>
        </div>
        {series.length > 1 ? (
          <NetWorthChart history={series} />
        ) : (
          <div className="empty">La courbe apparaîtra après quelques jours de synchronisation.</div>
        )}
        {ext && (
          <div className="range-stats" aria-label={`Extrêmes ${RANGE_TEXT[range]}`}>
            <div className="range-stat">
              <span className="range-stat-label">Plus haut</span>
              <b className="num"><Amount value={ext.high.value} format={fmt.eur} /></b>
              <span className="range-stat-sub">{fmt.date(ext.high.date)}</span>
              <span className="range-stat-sub">
                {ext.atHigh ? <span className="range-record">Record actuel</span> : <><span className="num">{fmt.pct(ext.fromHigh)}</span> depuis</>}
              </span>
            </div>
            <div className="range-stat">
              <span className="range-stat-label">Plus bas</span>
              <b className="num"><Amount value={ext.low.value} format={fmt.eur} /></b>
              <span className="range-stat-sub">{fmt.date(ext.low.date)}</span>
              {ext.fromLow > 0 && <span className="range-stat-sub"><span className="num">{fmt.pct(ext.fromLow)}</span> depuis</span>}
            </div>
          </div>
        )}
        <div className="hero-sub">
          <span>Actifs bruts <b><Amount value={t.assets} format={fmt.eur} /></b></span>
          <span>Dettes <b><Amount value={t.liabilities} format={fmt.eur} /></b></span>
          {gain.cost > 0 && (
            <span>
              Plus-values latentes <Delta abs={gain.gain} pct={gain.gain / gain.cost} />
            </span>
          )}
        </div>
      </section>

      <GoalCard net={t.net} history={data!.history} goal={data!.goal} onSaved={() => refresh()} />

      {series.length > 1 && (
        <section className="card">
          <div className="card-head">
            <h2>D'où vient la variation</h2>
            <span className="small muted">{RANGE_TEXT[range]}</span>
          </div>
          <ChangeBreakdown items={breakdown} />
        </section>
      )}

      {months.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{byYear ? "Année par année" : "Mois par mois"}</h2>
            {years.length > 1 ? (
              <div className="segmented split-toggle" role="group" aria-label="Variation du patrimoine net par">
                <button aria-pressed={!byYear} onClick={() => setStep("month")}>Mois</button>
                <button aria-pressed={byYear} onClick={() => setStep("year")}>Année</button>
              </div>
            ) : (
              <span className="small muted">patrimoine net</span>
            )}
          </div>
          {byYear ? <YearlyChanges items={years} /> : <MonthlyChanges items={months} />}
        </section>
      )}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-head">
            <h2>Principaux comptes</h2>
            <Link to="/comptes" className="small muted">Tout voir</Link>
          </div>
          {top.map((a) => <AccountRow key={a.id} account={a} total={t.assets} />)}
        </section>
        <section className="card">
          <div className="card-head">
            <h2>Répartition</h2>
            {byInstitution.length > 0 && (
              <div className="segmented split-toggle" role="group" aria-label="Répartition par">
                <button aria-pressed={split === "class"} onClick={() => setSplit("class")}>Type</button>
                <button aria-pressed={split === "institution"} onClick={() => setSplit("institution")}>Établissement</button>
              </div>
            )}
          </div>
          {split === "institution" && byInstitution.length > 0
            ? <InstitutionBreakdown items={byInstitution} />
            : <AllocationDonut byClass={byClass} />}
        </section>
      </div>
    </div>
  );
}
