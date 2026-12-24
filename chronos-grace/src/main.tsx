import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { GuestCircleInvite, GuestCircleRemove } from "./components/GuestCircleInvite";
import { GuestCard, GuestSign, RetiredLink } from "./components/GuestCards";
import { GuestUnsubscribe } from "./components/GuestUnsubscribe";
import { SupportView } from "./components/SupportView";
// The admin (and its own sign-in client) loads only at ?admin.
const AdminApp = lazy(() => import("./components/admin/AdminApp").then((m) => ({ default: m.AdminApp })));
import "./index.css";
import { importFromLink, redirectFromOldAddress } from "./lib/move";
import { initInstall } from "./lib/install";
import { track, type EventName } from "./lib/events";
import { readFollowingSwitch } from "./lib/churchFollow";
import { readChristmasSwitch } from "./lib/christmas";
import { ChurchLanding } from "./components/ChurchFollow";

registerSW({ immediate: true });
// ?churches=on / off: following churches, switched on for this phone only while it is tested.
readFollowingSwitch();
readChristmasSwitch();
// Catch the browser's install box early: it can be offered before the app has drawn anything.
initInstall({ storagePrefix: "astarinus:install", track: (name, props) => track(name as EventName, props) });

// Guests arrive on #/bless/<id> and never see the onboarding or 3D app.
const bless = /^#\/bless\/([0-9a-f-]{36})$/i.exec(location.hash);
const circleInvite = /^#\/circle-invite\/([0-9a-f-]{36})$/i.exec(location.hash);
const circleRemove = /^#\/circle-remove\/([0-9a-f-]{36})$/i.exec(location.hash);
const gift = /^#\/gift\/([0-9a-f-]{36})$/i.exec(location.hash);
const sign = /^#\/sign\/([0-9a-f-]{36})$/i.exec(location.hash);
const card = /^#\/card\/([0-9a-f-]{36})$/i.exec(location.hash);
// astarinus.com/songs and other pages link here to give, with no sign-in or setup first.
const support = /^#\/support\b/.test(location.hash);
// A church's follow link (astarinus.com/c/<church> forwards here).
const churchLink = /^#\/c\/([a-z0-9-]{3,60})$/i.exec(location.hash);
const unsub = /^#\/unsubscribe\/([0-9a-f-]{36})(?:\/([a-z]+))?$/i.exec(location.hash);
// The admin lives at ?admin (or #/admin); Supabase adds its sign-in tokens to the hash.
const admin = new URLSearchParams(location.search).has("admin") || /^#\/admin\b/.test(location.hash);
window.addEventListener("hashchange", () => location.reload());

// The admin has its own page now (/admin/, its own Home Screen app); old ?admin links go there,
// keeping any sign-in tokens Supabase added after "#".
const toAdmin = admin && !location.pathname.includes("/admin/");
if (toAdmin) location.replace(`${location.origin}/admin/${location.hash}`);

// astarinus.com: save days carried from the old address. The old address: send people on.
const leaving = toAdmin || importFromLink() || redirectFromOldAddress();

if (!leaving) createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {sign ? <GuestSign id={sign[1]} />
      : card ? <GuestCard token={card[1]} />
      : bless || gift ? <RetiredLink />
      : circleInvite ? <GuestCircleInvite id={circleInvite[1]} />
      : circleRemove ? <GuestCircleRemove token={circleRemove[1]} />
      : support ? <div className="min-h-dvh bg-[#05070F]"><SupportView source={new URLSearchParams(location.hash.split("?")[1] ?? "").get("from") ?? "link"} onClose={() => { location.href = document.referrer.includes("/songs") ? "/songs/" : "/"; }} /></div>
      : churchLink ? <ChurchLanding slug={churchLink[1].toLowerCase()} />
      : unsub ? <GuestUnsubscribe token={unsub[1]} kind={unsub[2] ?? "all"} />
      : admin ? <Suspense fallback={null}><AdminApp /></Suspense>
      : <App />}
  </StrictMode>,
);
