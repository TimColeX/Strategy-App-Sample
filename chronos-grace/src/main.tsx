import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { GuestBless } from "./components/GuestBless";
import { GuestCircleInvite, GuestCircleRemove } from "./components/GuestCircleInvite";
import { GuestGift } from "./components/GuestGift";
import { GuestUnsubscribe } from "./components/GuestUnsubscribe";
// The admin (and its own sign-in client) loads only at ?admin.
const AdminApp = lazy(() => import("./components/admin/AdminApp").then((m) => ({ default: m.AdminApp })));
import "./index.css";

registerSW({ immediate: true });

// Guests arrive on #/bless/<id> and never see the onboarding or 3D app.
const bless = /^#\/bless\/([0-9a-f-]{36})$/i.exec(location.hash);
const circleInvite = /^#\/circle-invite\/([0-9a-f-]{36})$/i.exec(location.hash);
const circleRemove = /^#\/circle-remove\/([0-9a-f-]{36})$/i.exec(location.hash);
const gift = /^#\/gift\/([0-9a-f-]{36})$/i.exec(location.hash);
const unsub = /^#\/unsubscribe\/([0-9a-f-]{36})(?:\/([a-z]+))?$/i.exec(location.hash);
// The admin lives at ?admin (or #/admin); Supabase adds its sign-in tokens to the hash.
const admin = new URLSearchParams(location.search).has("admin") || /^#\/admin\b/.test(location.hash);
window.addEventListener("hashchange", () => location.reload());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {bless ? <GuestBless id={bless[1]} />
      : circleInvite ? <GuestCircleInvite id={circleInvite[1]} />
      : circleRemove ? <GuestCircleRemove token={circleRemove[1]} />
      : gift ? <GuestGift token={gift[1]} />
      : unsub ? <GuestUnsubscribe token={unsub[1]} kind={unsub[2] ?? "all"} />
      : admin ? <Suspense fallback={null}><AdminApp /></Suspense>
      : <App />}
  </StrictMode>,
);
