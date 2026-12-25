import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-stone/theme.css";
import "./theme/tokens.css";
import "./components/kumi.css";
import "./playground.css";
import "./packs";
import "./custom";
import { UI_CODE, UI_LANG } from "./i18n/ui";
import { App } from "./App";
import { OAuthGate, oauthStep } from "./views/OAuthGate";

// before the first page is drawn: the size a shop's name is set in depends on the language (theme/type.ts), and a page
// restored after a reload is drawn at once
document.documentElement.lang = UI_CODE[UI_LANG];

// an assistant asking for a person's account gets its own two pages, not the app
const asked = oauthStep();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {asked ? <OAuthGate step={asked} /> : <App />}
  </StrictMode>,
);
