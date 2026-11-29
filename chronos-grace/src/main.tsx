import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { GuestBless } from "./components/GuestBless";
import { GuestCircleInvite, GuestCircleRemove } from "./components/GuestCircleInvite";
import "./index.css";

registerSW({ immediate: true });

// Guests arrive on #/bless/<id> and never see the onboarding or 3D app.
const bless = /^#\/bless\/([0-9a-f-]{36})$/i.exec(location.hash);
const circleInvite = /^#\/circle-invite\/([0-9a-f-]{36})$/i.exec(location.hash);
const circleRemove = /^#\/circle-remove\/([0-9a-f-]{36})$/i.exec(location.hash);
window.addEventListener("hashchange", () => location.reload());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {bless ? <GuestBless id={bless[1]} />
      : circleInvite ? <GuestCircleInvite id={circleInvite[1]} />
      : circleRemove ? <GuestCircleRemove token={circleRemove[1]} />
      : <App />}
  </StrictMode>,
);
