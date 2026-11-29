import { useState } from "react";
import { SECURITIES_KINDS, type AccountKind } from "../../shared/types.ts";
import { api } from "../api.ts";
import { KIND_EMOJI, PICKER_GROUPS, kindLabel } from "../assetKinds.ts";
import { useUi } from "../ui.tsx";
import { usePortfolio } from "../usePortfolio.tsx";
import { AssetForm } from "./AssetForm.tsx";
import { Sheet } from "./Sheet.tsx";

/** « + » : choisir un type d'actif, puis remplir le formulaire adapté. */
export function AddAssetSheet() {
  const { addKind, close, openAccount } = useUi();
  const { refresh } = usePortfolio();
  const [kind, setKind] = useState<AccountKind | undefined>(addKind);

  if (!kind) {
    return (
      <Sheet title="Ajouter un actif" onClose={close}>
        {PICKER_GROUPS.map((g) => (
          <section key={g.title} className="picker-group">
            <h3>{g.title}</h3>
            <div className="picker">
              {g.kinds.map((k) => (
                <button key={k} className="picker-tile" onClick={() => setKind(k)}>
                  <span className="picker-emoji" aria-hidden>{KIND_EMOJI[k]}</span>
                  <span>{kindLabel(k)}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
        <p className="hint" style={{ textAlign: "center" }}>
          Banques et plateformes crypto se connectent en lecture seule depuis l'onglet Connexions.
        </p>
      </Sheet>
    );
  }

  return (
    <Sheet title={`${KIND_EMOJI[kind]} ${kindLabel(kind)}`} onClose={close} onBack={() => setKind(undefined)}>
      <AssetForm
        kind={kind}
        submitLabel="Ajouter"
        onSubmit={async (input) => {
          const a = await api.addManual(input);
          await refresh(true);
          // Un PEA ou compte-titres s'ouvre directement sur ses lignes.
          if (SECURITIES_KINDS.includes(kind)) openAccount(a.id);
          else close();
        }}
      />
    </Sheet>
  );
}
