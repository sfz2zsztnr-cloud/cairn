import type { ClassChange } from "../../shared/portfolio.ts";
import { ASSET_CLASS_LABELS } from "../../shared/types.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";

/** « D'où vient la variation » : effet de chaque classe sur le patrimoine net, en barres. */
export function ChangeBreakdown({ items }: { items: ClassChange[] }) {
  if (!items.length) return <div className="empty">Pas encore de variation sur cette période.</div>;
  const max = Math.max(...items.map((i) => Math.abs(i.abs)));
  return (
    <ul className="breakdown">
      {items.map((i) => {
        const dir = i.abs >= 0 ? "up" : "down";
        const color = i.key === "liabilities" ? "var(--text-3)" : `var(--c-${i.key})`;
        return (
          <li key={i.key}>
            <span className="breakdown-label">
              <span className="swatch" style={{ background: color }} />
              {i.key === "liabilities" ? (i.abs >= 0 ? "Dettes remboursées" : "Nouvelles dettes") : ASSET_CLASS_LABELS[i.key]}
            </span>
            <span className={`delta ${dir} num`}><Amount value={i.abs} format={fmt.signedEur} /></span>
            <span className="breakdown-track" aria-hidden>
              <span className={`breakdown-bar ${dir}`} style={{ width: `${Math.max(2, (Math.abs(i.abs) / max) * 100)}%` }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
