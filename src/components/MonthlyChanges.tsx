import type { MonthChange } from "../../shared/portfolio.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";

const monthName = (m: string) => {
  const s = new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** « Mois par mois » : variation du patrimoine net de chaque mois récent, en barres. */
export function MonthlyChanges({ items }: { items: MonthChange[] }) {
  const max = Math.max(...items.map((i) => Math.abs(i.abs)), 1);
  const ups = items.filter((i) => i.abs > 0).length;
  return (
    <>
      <p className="small muted monthly-summary">
        {ups} mois sur {items.length} en hausse
      </p>
      <ul className="breakdown">
        {items.map((i) => {
          const dir = i.abs >= 0 ? "up" : "down";
          return (
            <li key={i.month}>
              <span className="breakdown-label">
                {monthName(i.month)}
                {i.current && <span className="small muted">· en cours</span>}
              </span>
              <span className={`delta ${dir} num`}>
                <Amount value={i.abs} format={fmt.signedEur} />
                <span className="small"> ({fmt.pct(i.pct)})</span>
              </span>
              <span className="breakdown-track" aria-hidden>
                <span className={`breakdown-bar ${dir}`} style={{ width: `${Math.max(2, (Math.abs(i.abs) / max) * 100)}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
