import { NavLink, Route, Routes, Link } from "react-router-dom";
import { Icon, Logo } from "./components/icons.tsx";
import { usePrivacy } from "./privacy.tsx";
import { usePortfolio } from "./usePortfolio.tsx";
import { Dashboard } from "./pages/Dashboard.tsx";
import { Accounts } from "./pages/Accounts.tsx";
import { Investments } from "./pages/Investments.tsx";
import { Connections } from "./pages/Connections.tsx";
import { Freshness } from "./components/Freshness.tsx";
import { fmt } from "./format.ts";
import type { ReactNode } from "react";
import { useUi } from "./ui.tsx";
import { AddAssetSheet } from "./components/AddAssetSheet.tsx";
import { AccountSheet } from "./components/AccountSheet.tsx";

const NAV = [
  { to: "/", label: "Synthèse", short: "Synthèse", icon: Icon.home, end: true },
  { to: "/comptes", label: "Comptes", short: "Comptes", icon: Icon.wallet },
  { to: "/investissements", label: "Investissements", short: "Placements", icon: Icon.chart },
  { to: "/connexions", label: "Connexions", short: "Connexions", icon: Icon.link },
];

export function App() {
  const ui = useUi();
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Logo /><span>Cairn</span></div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="nav-link" title={n.label}>
            <n.icon />
            <span>{n.label}</span>
          </NavLink>
        ))}
        <button className="btn btn-primary sidebar-add" onClick={() => ui.openAdd()}>+ Ajouter un actif</button>
        <div className="sidebar-foot">
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span style={{ width: 14, height: 14, display: "inline-flex" }}><Icon.lock /></span>
            Lecture seule
          </div>
          Aucune connexion ne peut déplacer d'argent.
        </div>
      </aside>
      <main className="main">
        <Routes>
          <Route path="/" element={<Page title="Synthèse"><Dashboard /></Page>} />
          <Route path="/comptes" element={<Page title="Comptes"><Accounts /></Page>} />
          <Route path="/investissements" element={<Page title="Investissements"><Investments /></Page>} />
          <Route path="/connexions" element={<Page title="Connexions"><Connections /></Page>} />
        </Routes>
      </main>

      {/* Téléphone : barre d'onglets en bas avec le bouton « + » au centre. */}
      <nav className="tabbar" aria-label="Navigation">
        {NAV.slice(0, 2).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="tab"><n.icon /><span>{n.short}</span></NavLink>
        ))}
        <button className="tab-add" onClick={() => ui.openAdd()} aria-label="Ajouter un actif">+</button>
        {NAV.slice(2).map((n) => (
          <NavLink key={n.to} to={n.to} className="tab"><n.icon /><span>{n.short}</span></NavLink>
        ))}
      </nav>

      {ui.addOpen && <AddAssetSheet key={ui.addKind ?? "picker"} />}
      {ui.accountId && <AccountSheet key={ui.accountId} />}
    </div>
  );
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  const { data, loading, error, syncing, refresh } = usePortfolio();
  const { hidden, toggle } = usePrivacy();
  return (
    <>
      <div className="topbar">
        <div className="mobile-brand"><Logo size={22} /></div>
        <div className="page-title">
          <h1>{title}</h1>
          {data && <Freshness syncedAt={data.syncedAt} syncing={syncing} />}
        </div>
        {data && <span className="muted small hide-sm">Mis à jour {fmt.date(data.syncedAt)} à {new Date(data.syncedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>}
        <button className="btn icon-btn" onClick={toggle} title={hidden ? "Afficher les montants" : "Masquer les montants"} aria-label={hidden ? "Afficher les montants" : "Masquer les montants"}>
          {hidden ? <Icon.eyeOff /> : <Icon.eye />}
        </button>
        <button className="btn" onClick={() => refresh(true)} disabled={syncing} aria-label="Synchroniser" title="Synchroniser">
          <span style={{ width: 16, height: 16, display: "inline-flex" }}><Icon.refresh /></span>
          <span className="sync-label">{syncing ? "Synchronisation…" : "Synchroniser"}</span>
        </button>
      </div>
      {data?.demo && (
        <div className="banner">
          Mode démo : ces comptes sont fictifs. <Link to="/connexions">Connectez vos comptes</Link> en lecture seule, ou <Link to="/comptes">saisissez un premier bien</Link>, pour voir votre vrai patrimoine.
        </div>
      )}
      {data?.connections.filter((c) => c.lastError).map((c) => (
        <div key={c.source} className="banner">{c.label} : {c.lastError}</div>
      ))}
      {error && <div className="banner">Impossible de joindre le serveur : {error}</div>}
      {loading ? <div className="card empty">Chargement…</div> : data ? children : null}
    </>
  );
}
