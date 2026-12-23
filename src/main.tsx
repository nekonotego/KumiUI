import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-stone/theme.css";
import "./theme/tokens.css";
import "./components/kumi.css";
import "./playground.css";
import "./packs";
import "./custom";
import { App } from "./App";
import { OAuthGate, oauthStep } from "./views/OAuthGate";

// an assistant asking for a person's account gets its own two pages, not the app
const asked = oauthStep();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {asked ? <OAuthGate step={asked} /> : <App />}
  </StrictMode>,
);
