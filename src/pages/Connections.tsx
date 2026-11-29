import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ConnectionStatus } from "../../shared/types.ts";
import { api, type BankSessionSummary } from "../api.ts";
import { fmt } from "../format.ts";
import { usePortfolio } from "../usePortfolio.tsx";

const HOW_TO: Record<string, { title: string; steps: string[] }> = {
  enablebanking: {
    title: "Comptes bancaires, livrets et crédits",
    steps: [
      "Créez un compte gratuit sur enablebanking.com, puis une application en mode « restricted » (réservé à vos propres comptes).",
      "Déclarez l'URL de retour : APP_URL/api/banks/callback.",
      "Renseignez ENABLEBANKING_APP_ID et ENABLEBANKING_PRIVATE_KEY (contenu du fichier .pem) dans les variables de l'app.",
      "Puis choisissez votre banque ci-dessous : vous vous authentifiez sur le site de la banque, jamais ici.",
    ],
  },
  kraken: {
    title: "Kraken",
    steps: [
      "Kraken → Settings → API → Create API key.",
      "Cochez uniquement « Query Funds ». Laissez décochés Deposit, Withdraw, Trade, Staking.",
      "Renseignez KRAKEN_API_KEY et KRAKEN_API_SECRET dans les variables de l'app.",
    ],
  },
  binance: {
    title: "Binance",
    steps: [
      "Binance → Gestion des API → Créer une clé « générée par le système ».",
      "Gardez uniquement « Enable Reading ». L'application refuse toute clé qui autorise le trading ou les retraits.",
      "Renseignez BINANCE_API_KEY et BINANCE_API_SECRET dans les variables de l'app.",
    ],
  },
};

function Status({ c }: { c: ConnectionStatus }) {
  if (c.lastError) return <span className="status err"><span className="dot" />Erreur</span>;
  if (c.configured) return <span className="status on"><span className="dot" />Connecté · lecture seule</span>;
  return <span className="status off"><span className="dot" />Non configuré</span>;
}

export function Connections() {
  const { data, refresh } = usePortfolio();
  const [params] = useSearchParams();
  const [sessions, setSessions] = useState<BankSessionSummary[]>([]);
  const bank = data!.connections.find((c) => c.source === "enablebanking");

  useEffect(() => {
    api.bankSessions().then(setSessions).catch(() => setSessions([]));
  }, [data]);

  return (
    <div className="grid">
      {params.get("ok") && <div className="banner">Banque connectée. Vos soldes apparaîtront à la prochaine synchronisation.</div>}
      {params.get("erreur") && <div className="banner">La connexion bancaire n'a pas abouti ({params.get("erreur")}).</div>}

      <section className="card">
        <h2>Comment fonctionne la lecture seule</h2>
        <ul className="steps">
          <li>Les banques passent par un prestataire agréé DSP2 (service d'information sur les comptes). Vous donnez votre consentement sur le site de votre banque ; Cairn ne voit ni ne stocke jamais vos identifiants. Ce type d'accès ne permet techniquement aucun virement.</li>
          <li>Les plateformes crypto utilisent des clés API limitées à la lecture, que vous créez et pouvez révoquer à tout moment.</li>
          <li>Les variables se règlent dans <code>.env</code> sur l'ordinateur, ou dans Cloudflare → votre Worker → Settings → Variables and Secrets pour la version en ligne.</li>
        </ul>
      </section>

      <section className="card">
        <h2>Sources</h2>
        {data!.connections.filter((c) => c.source !== "demo" && c.source !== "manual").map((c) => (
          <div className="conn" key={c.source}>
            <div>
              <div style={{ fontWeight: 600 }}>{c.label}</div>
              <div className="muted small">{c.detail}</div>
              {c.lastError && <div className="error">{c.lastError}</div>}
              {!c.configured && HOW_TO[c.source] && (
                <ol className="steps">{HOW_TO[c.source].steps.map((s) => <li key={s}>{s}</li>)}</ol>
              )}
            </div>
            <Status c={c} />
          </div>
        ))}
      </section>

      {bank?.configured && (
        <BankConnect
          sessions={sessions}
          onRevoke={async (id) => {
            await api.revokeBank(id);
            await refresh(true);
          }}
        />
      )}
    </div>
  );
}

function BankConnect({ sessions, onRevoke }: { sessions: BankSessionSummary[]; onRevoke: (id: string) => void }) {
  const [country, setCountry] = useState("FR");
  const [banks, setBanks] = useState<{ name: string }[]>([]);
  const [choice, setChoice] = useState("");
  const [error, setError] = useState<string>();

  useEffect(() => {
    api.banks(country).then((b) => { setBanks(b); setChoice(b[0]?.name ?? ""); }).catch((e) => setError(String(e.message ?? e)));
  }, [country]);

  return (
    <section className="card">
      <h2>Banques connectées</h2>
      {sessions.length === 0 && <p className="muted">Aucune banque connectée pour l'instant.</p>}
      {sessions.map((s) => (
        <div className="row" key={s.sessionId} style={{ gridTemplateColumns: "1fr auto" }}>
          <div>
            <div className="title">{s.bank}</div>
            <div className="sub">{s.accounts} compte{s.accounts > 1 ? "s" : ""} · consentement valable jusqu'au {fmt.date(s.validUntil)}</div>
          </div>
          <button className="btn btn-danger" onClick={() => onRevoke(s.sessionId)}>Révoquer</button>
        </div>
      ))}
      <form
        className="form"
        style={{ marginTop: 16 }}
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const { url } = await api.connectBank(choice, country);
            window.location.href = url;
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          }
        }}
      >
        <label className="field">Pays
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            {["FR", "BE", "LU", "DE", "ES", "IT", "NL", "PT"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field">Banque
          <select value={choice} onChange={(e) => setChoice(e.target.value)}>
            {banks.map((b) => <option key={b.name}>{b.name}</option>)}
          </select>
        </label>
        <button className="btn btn-primary" disabled={!choice}>Connecter en lecture seule</button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
