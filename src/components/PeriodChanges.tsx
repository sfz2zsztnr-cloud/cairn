import type { MonthChange, YearChange } from "../../shared/portfolio.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";

const monthName = (m: string) => {
  const s = new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

interface Bar {
  label: string;
  /** Précision discrète après le nom : « en cours », « depuis le… ». */
  hint?: string;
  abs: number;
  pct: number;
}

/** Variation du patrimoine net de chaque période, en barres vertes ou rouges. */
function ChangeBars({ summary, bars }: { summary: string; bars: Bar[] }) {
  const max = Math.max(...bars.map((b) => Math.abs(b.abs)), 1);
  return (
    <>
      <p className="small muted monthly-summary">{summary}</p>
      <ul className="breakdown">
        {bars.map((b) => {
          const dir = b.abs >= 0 ? "up" : "down";
          return (
            <li key={b.label}>
              <span className="breakdown-label">
                {b.label}
                {b.hint && <span className="small muted">· {b.hint}</span>}
              </span>
              <span className={`delta ${dir} num`}>
                <Amount value={b.abs} format={fmt.signedEur} />
                <span className="small"> ({fmt.pct(b.pct)})</span>
              </span>
              <span className="breakdown-track" aria-hidden>
                <span className={`breakdown-bar ${dir}`} style={{ width: `${Math.max(2, (Math.abs(b.abs) / max) * 100)}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const ups = (items: { abs: number }[]) => items.filter((i) => i.abs > 0).length;

/** « Mois par mois » : les derniers mois civils. */
export function MonthlyChanges({ items }: { items: MonthChange[] }) {
  return (
    <ChangeBars
      summary={`${ups(items)} mois sur ${items.length} en hausse`}
      bars={items.map((i) => ({ label: monthName(i.month), hint: i.current ? "en cours" : undefined, abs: i.abs, pct: i.pct }))}
    />
  );
}

/** « Année par année » : toutes les années suivies. */
export function YearlyChanges({ items }: { items: YearChange[] }) {
  const up = ups(items);
  return (
    <ChangeBars
      summary={`${up} année${up > 1 ? "s" : ""} sur ${items.length} en hausse`}
      bars={items.map((i) => ({
        label: i.year,
        hint: i.since ? `depuis le ${fmt.dayMonth(i.since)}` : i.current ? "en cours" : undefined,
        abs: i.abs,
        pct: i.pct,
      }))}
    />
  );
}
