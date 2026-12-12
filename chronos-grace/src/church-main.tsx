import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { ChurchApp } from "./components/church/ChurchApp";
import "./index.css";

// The church site's own page (astarinus.com/church/), so it can be its own Home Screen app.
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ChurchApp />
  </StrictMode>,
);
