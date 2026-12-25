import type { InstitutionShare } from "../../shared/portfolio.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";

/** Répartition par banque, courtier, assureur ou plateforme : montant, part et barre. */
export function InstitutionBreakdown({ items }: { items: InstitutionShare[] }) {
  return (
    <>
      <p className="small muted institution-hint">Comptes et placements, hors immobilier, objets, métaux et dettes.</p>
      <ul className="breakdown">
        {items.map((i) => (
          <li key={i.name ?? ""}>
            <span className="institution-name">
              <span>{i.name ?? "Non précisé"}</span>
              <span className="small muted">{i.accounts} compte{i.accounts > 1 ? "s" : ""}</span>
            </span>
            <span className="institution-value">
              <Amount value={i.value} format={fmt.eur} />
              <span className="small muted num">{fmt.share(i.share)}</span>
            </span>
            <span className="breakdown-track" aria-hidden>
              <span className="breakdown-bar neutral" style={{ width: `${i.share * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
