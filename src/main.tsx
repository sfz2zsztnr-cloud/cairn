import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App.tsx";
import { PrivacyProvider } from "./privacy.tsx";
import { PortfolioProvider } from "./usePortfolio.tsx";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <PrivacyProvider>
        <PortfolioProvider>
          <App />
        </PortfolioProvider>
      </PrivacyProvider>
    </BrowserRouter>
  </StrictMode>,
);
