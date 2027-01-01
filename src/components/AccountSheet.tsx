import { useState } from "react";
import { ACCOUNT_KIND_LABELS, METALS, PROPERTY_TYPES, SECURITIES_KINDS, VALUABLE_KINDS } from "../../shared/types.ts";
import { api } from "../api.ts";
import { KIND_EMOJI } from "../assetKinds.ts";
import { fmt, holdingDuration } from "../format.ts";
import { accountLinesGain, holdingReturn } from "../../shared/portfolio.ts";
import { Amount } from "../privacy.tsx";
import { useUi } from "../ui.tsx";
import { usePortfolio } from "../usePortfolio.tsx";
import { Delta } from "../pages/Dashboard.tsx";
import { AssetForm } from "./AssetForm.tsx";
import { NoteCard } from "./NoteCard.tsx";
import { PositionsEditor } from "./PositionsEditor.tsx";
import { Sheet } from "./Sheet.tsx";
import { ValuationHelper } from "./ValuationHelper.tsx";

type Tab = "detail" | "lines" | "edit";

/** Fiche d'un compte ou d'un bien : valeur, plus-value, détails, lignes, modification. */
export function AccountSheet() {
  const { accountId, close } = useUi();
  const { data, refresh } = usePortfolio();
  const a = data?.accounts.find((x) => x.id === accountId);
  const securities = a ? SECURITIES_KINDS.includes(a.kind) && a.source === "manual" : false;
  const [tab, setTab] = useState<Tab>(securities && !a?.positions?.length ? "lines" : "detail");
  const [confirm, setConfirm] = useState(false);
  if (!a) return null;

  const manual = a.source === "manual";
  const id = a.id.replace(/^manual:/, "");
  const gain = a.purchasePrice !== undefined && !a.positions?.length ? a.balance - a.purchasePrice : undefined;
  const held = gain !== undefined && a.kind !== "loan" ? holdingReturn(a.purchasePrice, a.balance, a.purchaseDate) : undefined;
  const lines = accountLinesGain(a);
  const facts: [string, string][] = [
    ["Type", ACCOUNT_KIND_LABELS[a.kind]],
    ...(a.institution && a.institution !== "Saisie manuelle" ? [["Établissement", a.institution] as [string, string]] : []),
    ...(a.details?.brand ? [["Marque", a.details.brand] as [string, string]] : []),
    ...(a.details?.model ? [["Modèle", a.details.model] as [string, string]] : []),
    ...(a.details?.reference ? [["Référence", a.details.reference] as [string, string]] : []),
    ...(a.details?.year ? [["Année", a.details.year] as [string, string]] : []),
    ...(a.metal ? [["Métal", `${METALS[a.metal.metal]} · ${fmt.qty(a.metal.grams)} g · ${Math.round(a.metal.purity * 1000)} ‰`] as [string, string]] : []),
    ...(a.property ? [
      ["Adresse", a.property.label ?? a.property.address] as [string, string],
      ["Bien", `${PROPERTY_TYPES[a.property.type]} · ${fmt.qty(a.property.surface)} m²`] as [string, string],
    ] : []),
    ...(a.purchaseDate ? [["Acheté le", fmt.date(a.purchaseDate)] as [string, string]] : []),
    ...(a.cash !== undefined ? [["Espèces", fmt.eurCents(a.cash)] as [string, string]] : []),
    ["Mis à jour", fmt.date(a.updatedAt)],
  ];

  return (
    <Sheet title={a.name} onClose={close}>
      <div className="account-hero">
        <span className="kind-icon lg" data-class={a.kind} aria-hidden>{KIND_EMOJI[a.kind]}</span>
        <div className="account-hero-value"><Amount value={a.balance} format={fmt.eurCents} /></div>
        {gain !== undefined && (
          <div><Delta abs={gain} pct={a.purchasePrice ? gain / a.purchasePrice : undefined} /> <span className="muted small">depuis l'achat</span></div>
        )}
        {lines && (
          <div>
            <Delta abs={lines.gain} pct={lines.gainPct} /> <span className="muted small">de plus-value latente</span>
            {lines.withoutCost > 0 && (
              <div className="muted small">{lines.withoutCost} ligne{lines.withoutCost > 1 ? "s" : ""} sans PRU non comptée{lines.withoutCost > 1 ? "s" : ""}</div>
            )}
          </div>
        )}
        {held && (
          <div className="muted small holding-return">
            Détenu depuis {holdingDuration(held.months)}
            {held.annualRate !== undefined && (
              <>, soit <span className={`num delta ${held.annualRate > 0 ? "up" : held.annualRate < 0 ? "down" : ""}`}>{fmt.pct(held.annualRate)}/an</span> en moyenne</>
            )}
          </div>
        )}
        {a.metal && <div className="muted small">Valorisé au cours du jour</div>}
        {a.property?.autoValue && a.estimate && <div className="muted small">Estimé d'après les ventes réelles du quartier</div>}
      </div>

      {(manual || a.positions?.length) ? (
        <div className="segmented full" role="tablist">
          <button aria-pressed={tab === "detail"} onClick={() => setTab("detail")}>Détails</button>
          {(securities || (a.positions?.length ?? 0) > 0) && (
            <button aria-pressed={tab === "lines"} onClick={() => setTab("lines")}>Lignes ({a.positions?.length ?? 0})</button>
          )}
          {manual && <button aria-pressed={tab === "edit"} onClick={() => setTab("edit")}>Modifier</button>}
        </div>
      ) : null}

      {tab === "detail" && (
        <>
          <dl className="facts">
            {facts.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
          </dl>
          {a.estimate && (
            <section className="valuation">
              <h3>Estimation par les ventes du quartier</h3>
              <div className="estimate-value"><Amount value={a.estimate.value} format={fmt.eur} /></div>
              <p className="muted small">{fmt.estimate(a.estimate)}. Source : DVF (ventes enregistrées par les notaires), mise à jour chaque mois. {a.property?.autoValue ? "" : "Non utilisée : la valeur saisie à la main est conservée."}</p>
              <a className="chip" href="https://app.dvf.etalab.gouv.fr/" target="_blank" rel="noopener noreferrer">Voir les ventes sur la carte ↗</a>
            </section>
          )}
          {manual && a.kind === "real_estate" && !a.property && (
            <p className="hint">Ajoutez l'adresse et la surface (onglet Modifier) pour une estimation automatique d'après les ventes du quartier.</p>
          )}
          {manual && VALUABLE_KINDS.includes(a.kind) && <ValuationHelper account={a} onSaved={() => refresh(true)} />}
          <NoteCard account={a} onSaved={() => refresh()} />
          {manual && (
            <button
              className={`btn btn-block ${confirm ? "btn-danger-solid" : "btn-danger"}`}
              onClick={async () => {
                if (!confirm) return setConfirm(true);
                await api.removeManual(id);
                await refresh(true);
                close();
              }}
            >
              {confirm ? "Confirmer la suppression" : "Supprimer"}
            </button>
          )}
          {!manual && <p className="hint">Synchronisé automatiquement en lecture seule.</p>}
        </>
      )}

      {tab === "lines" && (manual ? (
        <PositionsEditor account={a} onChange={() => refresh(true)} />
      ) : (
        <div className="positions">
          {(a.positions ?? []).map((p) => {
            const lineGain = p.unitCost !== undefined ? p.value - p.unitCost * p.quantity : undefined;
            return (
            <div className="pos-row" key={p.symbol} style={{ gridTemplateColumns: "1fr auto" }}>
              <div><div className="title">{p.name}</div><div className="sub">{fmt.qty(p.quantity)} × {fmt.eurCents(p.unitPrice)}</div></div>
              <div className="right">
                <div className="title"><Amount value={p.value} format={fmt.eur} /></div>
                {lineGain !== undefined && <div className={`sub delta ${lineGain >= 0 ? "up" : "down"}`}><Amount value={lineGain} format={fmt.signedEur} /></div>}
              </div>
            </div>
            );
          })}
        </div>
      ))}

      {tab === "edit" && manual && (
        <AssetForm
          kind={a.kind}
          initial={a}
          submitLabel="Enregistrer"
          onSubmit={async (input) => {
            await api.updateManual(id, input);
            await refresh(true);
            setTab("detail");
          }}
        />
      )}
    </Sheet>
  );
}
