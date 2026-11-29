import { ACCOUNT_KIND_LABELS, type Account } from "../../shared/types.ts";
import { assetClassOf } from "../../shared/portfolio.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";
import type { ReactNode } from "react";

export function AccountRow({ account, total, actions }: { account: Account; total?: number; actions?: ReactNode }) {
  const initials = account.institution.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="row">
      <div className="avatar" style={{ background: `color-mix(in srgb, var(--c-${assetClassOf(account.kind)}) 28%, transparent)`, boxShadow: `inset 3px 0 0 var(--c-${assetClassOf(account.kind)})` }} aria-hidden>
        {initials}
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="title">
          {account.name}
          <span className="tag">{ACCOUNT_KIND_LABELS[account.kind]}</span>
        </div>
        <div className="sub">
          {account.institution}
          {account.source === "manual" && account.institution !== "Saisie manuelle" ? " · saisi manuellement" : ""}
        </div>
      </div>
      <div className="right">
        <div className="title"><Amount value={account.balance} format={fmt.eurCents} /></div>
        {total ? <div className="sub num">{fmt.share(Math.abs(account.balance) / total)}</div> : null}
      </div>
      {actions && <div style={{ gridColumn: "2 / -1" }}>{actions}</div>}
    </div>
  );
}
