import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App.tsx";
import { AuthGate } from "./AuthGate.tsx";
import { UiProvider } from "./ui.tsx";
import { PrivacyProvider } from "./privacy.tsx";
import { PortfolioProvider } from "./usePortfolio.tsx";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <PrivacyProvider>
        <AuthGate>
          <PortfolioProvider>
            <UiProvider>
              <App />
            </UiProvider>
          </PortfolioProvider>
        </AuthGate>
      </PrivacyProvider>
    </BrowserRouter>
  </StrictMode>,
);

// Le service worker exige HTTPS (ou localhost) : ailleurs, l'app reste installable en raccourci.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}
