import { useEffect, useState, type FormEvent } from "react";
import { goalProgress, parseGoalInput } from "../../shared/goal.ts";
import type { Snapshot } from "../../shared/types.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";

const KEY = "cairn.goal";

function readGoal(): number | undefined {
  try {
    const n = Number(localStorage.getItem(KEY));
    return n > 0 ? n : undefined;
  } catch {
    return undefined;
  }
}

function monthYearLong(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}

/** Objectif de patrimoine net : barre d'avancement, reste à gagner et date estimée. Gardé sur l'appareil. */
export function GoalCard({ net, history }: { net: number; history: Snapshot[] }) {
  const [goal, setGoal] = useState<number | undefined>(readGoal);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    try {
      if (goal) localStorage.setItem(KEY, String(goal));
      else localStorage.removeItem(KEY);
    } catch {
      /* stockage indisponible : l'objectif reste en mémoire */
    }
  }, [goal]);

  const startEdit = () => {
    setText(goal ? String(goal) : "");
    setInvalid(false);
    setEditing(true);
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const n = parseGoalInput(text);
    if (!n) return setInvalid(true);
    setGoal(n);
    setEditing(false);
  };

  if (editing) {
    return (
      <section className="card">
        <h2>Mon objectif</h2>
        <form className="goal-form" onSubmit={save}>
          <label className="field">
            Patrimoine net visé (en €)
            <input
              autoFocus
              inputMode="decimal"
              enterKeyHint="done"
              placeholder="ex. 250 000"
              value={text}
              aria-invalid={invalid || undefined}
              onChange={(e) => { setText(e.target.value); setInvalid(false); }}
            />
          </label>
          {invalid && <div className="error">Saisis un montant, par exemple 250 000 ou 1,5 M.</div>}
          <div className="goal-actions">
            {goal && (
              <button type="button" className="btn btn-ghost btn-danger" onClick={() => { setGoal(undefined); setEditing(false); }}>
                Supprimer
              </button>
            )}
            <button type="button" className="btn" onClick={() => setEditing(false)}>Annuler</button>
            <button type="submit" className="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </section>
    );
  }

  if (!goal) {
    return (
      <section className="card goal-empty">
        <div>
          <h2>Mon objectif</h2>
          <div className="small muted">Fixe un montant à atteindre et suis ta progression.</div>
        </div>
        <button className="btn" onClick={startEdit}>Fixer un objectif</button>
      </section>
    );
  }

  const g = goalProgress(net, goal, history);
  return (
    <section className="card">
      <div className="card-head">
        <h2>Mon objectif</h2>
        <button className="link-btn" onClick={startEdit}>Modifier</button>
      </div>
      <div className="goal-line">
        <span className="goal-pct num">{fmt.share(g.ratio)}</span>
        <span className="muted small">de <Amount value={goal} format={fmt.eur} /></span>
      </div>
      <div
        className="goal-track"
        role="progressbar"
        aria-label="Avancement de l'objectif"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(g.ratio * 100)}
      >
        <span className={`goal-bar${g.reached ? " done" : ""}`} style={{ width: `${Math.max(2, g.ratio * 100)}%` }} />
      </div>
      <p className="goal-note small">
        {g.reached ? (
          <>Objectif atteint, bravo ! Tu peux en fixer un nouveau.</>
        ) : (
          <>
            Encore <b><Amount value={g.remaining} format={fmt.eur} /></b>.{" "}
            {g.eta ? (
              <>Au rythme de la dernière année (<Amount value={g.monthlyPace!} format={fmt.signedEur} />/mois), tu l'atteindrais vers <b>{monthYearLong(g.eta)}</b>.</>
            ) : g.monthlyPace !== undefined ? (
              <span className="muted">Ton patrimoine n'a pas progressé sur la dernière année : pas de date estimée pour l'instant.</span>
            ) : (
              <span className="muted">La date estimée apparaîtra après un mois de suivi.</span>
            )}
          </>
        )}
      </p>
    </section>
  );
}
