import { useState } from "react";
import { NOTE_MAX, type Account } from "../../shared/types.ts";
import { api } from "../api.ts";

/** Pense-bête libre sur un compte ou un bien (bail, garantie, conseiller, échéance…). */
export function NoteCard({ account, onSaved }: { account: Account; onSaved: () => Promise<void> | void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(account.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const save = async (value: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await api.saveNote(account.id, value);
      await onSaved();
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!editing) {
    return (
      <section className="valuation note-card">
        <div className="note-head">
          <h3>Note</h3>
          <button className="chip" onClick={() => { setText(account.note ?? ""); setEditing(true); }}>
            {account.note ? "Modifier" : "+ Ajouter"}
          </button>
        </div>
        {account.note ? (
          <p className="note-text">{account.note}</p>
        ) : (
          <p className="hint">Un pense-bête rien que pour vous : fin du bail, garantie, nom du conseiller, prochaine échéance…</p>
        )}
      </section>
    );
  }

  return (
    <section className="valuation note-card">
      <label className="field">
        <h3>Note</h3>
        <textarea
          value={text}
          maxLength={NOTE_MAX}
          rows={4}
          autoFocus
          placeholder="Ex. garantie jusqu'en mars 2028, facture dans Fichiers"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="note-foot">
        <span className="muted small num">{text.length} / {NOTE_MAX}</span>
        {error && <span className="small delta down" role="alert">{error}</span>}
      </div>
      <div className="note-actions">
        {account.note && (
          <button className="btn btn-danger" disabled={busy} onClick={() => save("")}>Effacer</button>
        )}
        <button className="btn" disabled={busy} onClick={() => setEditing(false)}>Annuler</button>
        <button className="btn btn-primary" disabled={busy} onClick={() => save(text)}>
          {busy ? "…" : "Enregistrer"}
        </button>
      </div>
    </section>
  );
}
