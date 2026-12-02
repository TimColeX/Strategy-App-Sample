import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { GuestCircleInvite, GuestCircleRemove } from "./components/GuestCircleInvite";
import { GuestCard, GuestSign, RetiredLink } from "./components/GuestCards";
import { GuestUnsubscribe } from "./components/GuestUnsubscribe";
// The admin (and its own sign-in client) loads only at ?admin.
const AdminApp = lazy(() => import("./components/admin/AdminApp").then((m) => ({ default: m.AdminApp })));
import "./index.css";
import { importFromLink, redirectFromOldAddress } from "./lib/move";

registerSW({ immediate: true });

// Guests arrive on #/bless/<id> and never see the onboarding or 3D app.
const bless = /^#\/bless\/([0-9a-f-]{36})$/i.exec(location.hash);
const circleInvite = /^#\/circle-invite\/([0-9a-f-]{36})$/i.exec(location.hash);
const circleRemove = /^#\/circle-remove\/([0-9a-f-]{36})$/i.exec(location.hash);
const gift = /^#\/gift\/([0-9a-f-]{36})$/i.exec(location.hash);
const sign = /^#\/sign\/([0-9a-f-]{36})$/i.exec(location.hash);
const card = /^#\/card\/([0-9a-f-]{36})$/i.exec(location.hash);
const unsub = /^#\/unsubscribe\/([0-9a-f-]{36})(?:\/([a-z]+))?$/i.exec(location.hash);
// The admin lives at ?admin (or #/admin); Supabase adds its sign-in tokens to the hash.
const admin = new URLSearchParams(location.search).has("admin") || /^#\/admin\b/.test(location.hash);
// The admin is its own Home Screen app: its own name, icon and start address (/?admin).
// Safari and Chrome read these when "Add to Home Screen" is tapped.
if (admin) {
  const set = (sel: string, make: () => HTMLElement, attr: string, value: string) => {
    const el = document.head.querySelector(sel) ?? document.head.appendChild(make());
    el.setAttribute(attr, value);
  };
  set('link[rel="manifest"]', () => Object.assign(document.createElement("link"), { rel: "manifest" }), "href", "/admin.webmanifest");
  set('link[rel="apple-touch-icon"]', () => Object.assign(document.createElement("link"), { rel: "apple-touch-icon" }), "href", "/admin-apple-touch-icon.png");
  set('meta[name="apple-mobile-web-app-title"]', () => Object.assign(document.createElement("meta"), { name: "apple-mobile-web-app-title" }), "content", "Admin");
  document.title = "ASTARiNUS Admin";
}
window.addEventListener("hashchange", () => location.reload());

// astarinus.com: save days carried from the old address. The old address: send people on.
const leaving = importFromLink() || redirectFromOldAddress();

if (!leaving) createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {sign ? <GuestSign id={sign[1]} />
      : card ? <GuestCard token={card[1]} />
      : bless || gift ? <RetiredLink />
      : circleInvite ? <GuestCircleInvite id={circleInvite[1]} />
      : circleRemove ? <GuestCircleRemove token={circleRemove[1]} />
      : unsub ? <GuestUnsubscribe token={unsub[1]} kind={unsub[2] ?? "all"} />
      : admin ? <Suspense fallback={null}><AdminApp /></Suspense>
      : <App />}
  </StrictMode>,
);
