import { ACCOUNT_KIND_LABELS, type Account } from "../../shared/types.ts";
import { assetClassOf } from "../../shared/portfolio.ts";
import { KIND_EMOJI } from "../assetKinds.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";
import { useUi } from "../ui.tsx";

/** Ligne de compte cliquable : ouvre sa fiche. */
export function AccountRow({ account, total }: { account: Account; total?: number }) {
  const { openAccount } = useUi();
  const cls = assetClassOf(account.kind);
  const gain = account.purchasePrice !== undefined && !account.positions?.length ? account.balance - account.purchasePrice : undefined;
  const subtitle = [
    account.details?.brand && account.details.brand !== account.name ? account.details.brand : undefined,
    account.institution !== "Saisie manuelle" ? account.institution : undefined,
    ACCOUNT_KIND_LABELS[account.kind],
  ].filter(Boolean).slice(0, 2).join(" · ");

  return (
    <button className="row row-btn" onClick={() => openAccount(account.id)}>
      <span
        className="kind-icon"
        style={{ background: `color-mix(in srgb, var(--c-${cls}) 18%, var(--surface))` }}
        aria-hidden
      >
        {KIND_EMOJI[account.kind]}
      </span>
      <span className="row-main">
        <span className="title">{account.name}{account.note && <span className="note-mark" title="Une note est enregistrée" aria-label="(avec une note)">📝</span>}</span>
        <span className="sub">{subtitle}</span>
      </span>
      <span className="right">
        <span className="title"><Amount value={account.balance} format={fmt.eur} /></span>
        {gain !== undefined ? (
          <span className={`sub delta ${gain >= 0 ? "up" : "down"}`}><Amount value={gain} format={fmt.signedEur} /></span>
        ) : total ? (
          <span className="sub num">{fmt.share(Math.abs(account.balance) / total)}</span>
        ) : null}
      </span>
      <span className="chevron" aria-hidden>›</span>
    </button>
  );
}
