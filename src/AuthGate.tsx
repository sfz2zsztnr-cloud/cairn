import { useEffect, useState, type ReactNode } from "react";
import { api } from "./api.ts";
import { Logo } from "./components/icons.tsx";

/** Affiche l'écran de code d'accès tant que la session n'est pas ouverte. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"loading" | "locked" | "open">("loading");

  useEffect(() => {
    api.authStatus()
      .then((s) => setState(!s.required || s.authenticated ? "open" : "locked"))
      .catch(() => setState("open")); // le reste de l'app affichera l'erreur serveur
    const lock = () => setState("locked");
    window.addEventListener("cairn:unauthorized", lock);
    return () => window.removeEventListener("cairn:unauthorized", lock);
  }, []);

  if (state === "loading") return null;
  if (state === "locked") return <Login onOk={() => setState("open")} />;
  return <>{children}</>;
}

function Login({ onOk }: { onOk: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  return (
    <div className="login">
      <form
        className="card login-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api.login(code);
            onOk();
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
            setCode("");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Logo size={44} />
        <h1>Cairn</h1>
        <p className="muted">Entrez le code d'accès affiché sur votre ordinateur.</p>
        <input
          className="code-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.trim())}
          aria-label="Code d'accès"
          placeholder="••••••"
        />
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy || !code} style={{ width: "100%", justifyContent: "center" }}>
          Ouvrir
        </button>
      </form>
    </div>
  );
}
