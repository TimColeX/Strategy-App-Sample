import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Panel } from "./Panel";
import { device, deviceName, installRoute, onInstallChange, platform, type InstallRoute } from "../lib/install";

/**
 * Add to Home Screen: the Home invitation card and the step-by-step sheet.
 * App name, icon and the optional first step come in as props, so the same
 * screens can serve other RADARLADE apps.
 */

/** The current install route, kept up to date as the browser's install box becomes ready. */
export function useInstallRoute(): InstallRoute {
  const [route, setRoute] = useState(installRoute);
  useEffect(() => onInstallChange(() => setRoute(installRoute())), []);
  return route;
}

const Key = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex items-center rounded-lg border border-white/15 bg-white/[0.08] px-2 py-px text-[13px] text-slate-100">{children}</span>
);

function Step({ n, icon, children }: { n: number; icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3.5 border-b border-white/[0.06] py-3 last:border-0">
      <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-full border border-gold/50 text-[13px] text-gold">{n}</span>
      <span aria-hidden className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-white/[0.05]">{icon}</span>
      <span className="text-[14px] leading-relaxed text-slate-200">{children}</span>
    </li>
  );
}

const ShareIcon = () => (
  <svg width="22" height="26" viewBox="0 0 22 26" fill="none" stroke="#5aa2ff" strokeWidth="2" strokeLinecap="round"><path d="M11 2v14M6 7l5-5 5 5" /><path d="M7 11H4v13h14V11h-3" /></svg>
);
const AddIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#e2e8f0" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M12 8v8M8 12h8" strokeLinecap="round" /></svg>
);
const InstallIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#e2e8f0" strokeWidth="1.8"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M12 7v7M9 11l3 3 3-3" strokeLinecap="round" /></svg>
);

/** The Home invitation: shown once at a good moment, never over reading or listening. */
export function InstallInvite({ appName, icon, route, onInstall, onLater }: {
  appName: string; icon: string; route: InstallRoute; onInstall: () => void; onLater: () => void;
}) {
  const ios = platform() === "ios";
  return (
    <>
      <motion.button aria-label="Not now" onClick={onLater} className="fixed inset-0 z-[60] cursor-default bg-[#04060c]/55 backdrop-blur-[6px]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div role="dialog" aria-modal="true" aria-labelledby="install-title"
        className="fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-[61] mx-auto max-w-md rounded-[28px] border border-gold/20 bg-[rgba(14,18,32,0.97)] px-5 pb-3 pt-5 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}>
        <div className="flex items-center gap-3.5">
          <img src={icon} alt="" className={`h-14 w-14 flex-none shadow-[0_0_24px_rgba(245,196,106,0.25)] ${ios ? "rounded-[14px]" : "rounded-full"}`} />
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.2em] text-gold/90">For your Home Screen</p>
            <h2 id="install-title" className="font-serif text-[23px] leading-[1.15] text-star">Keep your sky one tap away</h2>
          </div>
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-slate-300">
          {ios
            ? `Add ${appName} to your Home Screen. It opens like an app, full screen, and on ${deviceName()} it's how your morning verse can reach you.`
            : `Install ${appName} on your ${deviceName()}. It opens like an app, full screen, straight from your Home Screen. It takes a second and uses almost no space.`}
        </p>
        <button onClick={onInstall} className="btn-primary mt-4 w-full">{route === "native" ? `Install ${appName}` : "Add to Home Screen"}</button>
        <button onClick={onLater} className="w-full py-3 text-[14px] text-slate-400">Not now</button>
      </motion.div>
    </>
  );
}

/**
 * The steps for this phone and browser. `first` is an optional step shown
 * before the iPhone steps (aSTARinUS uses it to keep the person's stars safe,
 * because on iPhone the Home Screen app starts with its own, empty storage).
 */
export function InstallSheet({ appName, icon, route, first, onClose }: {
  appName: string; icon: string; route: InstallRoute; first?: ReactNode; onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const ios = platform() === "ios";
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/"); setCopied(true); } catch { setCopied(false); }
  };
  const iconImg = <img src={icon} alt="" className={`h-[34px] w-[34px] ${ios ? "rounded-[9px]" : "rounded-full"}`} />;

  if (route === "inapp") {
    return (
      <Panel title="One step first" onClose={onClose}>
        <div className="space-y-3 pb-2">
          <h3 className="font-serif text-[24px] leading-tight text-star">Open {appName} in your browser</h3>
          <p className="text-[14px] leading-relaxed text-slate-300">
            You're inside another app's browser, which can't add apps to your Home Screen. Tap <Key>{ios ? "•••" : "⋮"}</Key> at the top or bottom of the screen, then <Key>Open in browser</Key>.
          </p>
          <button onClick={() => void copy()} className="btn-ghost w-full">{copied ? "Link copied ✓" : "Copy link"}</button>
          <p className="text-center text-[12.5px] text-slate-500">{copied ? "Now paste it into" : "Then paste it into"} your {deviceName()}'s browser.</p>
        </div>
      </Panel>
    );
  }

  if (route === "ios") {
    return (
      <Panel title={`On your ${deviceName()}`} onClose={onClose}>
        {first}
        <ol className="pb-2">
          <Step n={1} icon={<ShareIcon />}>Tap <Key>Share</Key><span className="block text-[12px] text-slate-500">At the bottom of the screen, near the address bar, or inside the ••• menu</span></Step>
          <Step n={2} icon={<AddIcon />}>Scroll down and choose <Key>Add to Home Screen</Key></Step>
          <Step n={3} icon={<span className="text-[14px] font-semibold text-[#5aa2ff]">Add</span>}>Keep the name <span className="text-white">{appName}</span>, tap <Key>Add</Key></Step>
          <Step n={4} icon={iconImg}>Open {appName} from the new icon<span className="block text-[12px] text-slate-500">You can close this browser tab.</span></Step>
        </ol>
      </Panel>
    );
  }

  // The Mac's built-in browser: installed from the menu bar.
  if (route === "dock") {
    return (
      <Panel title="On your computer" onClose={onClose}>
        {first}
        <ol className="pb-2">
          <Step n={1} icon={<span className="text-[13px] font-semibold text-slate-200">File</span>}>In the menu bar at the top of the screen, click <Key>File</Key></Step>
          <Step n={2} icon={<AddIcon />}>Choose <Key>Add to Dock</Key></Step>
          <Step n={3} icon={<span className="text-[14px] font-semibold text-[#5aa2ff]">Add</span>}>Keep the name <span className="text-white">{appName}</span>, click <Key>Add</Key></Step>
          <Step n={4} icon={iconImg}>Open {appName} from the Dock<span className="block text-[12px] text-slate-500">It opens in its own window.</span></Step>
        </ol>
      </Panel>
    );
  }

  // A computer browser that can't install apps.
  if (route === "none") {
    return (
      <Panel title="On your computer" onClose={onClose}>
        <div className="space-y-3 pb-2">
          <h3 className="font-serif text-[24px] leading-tight text-star">This browser can't install apps</h3>
          <p className="text-[14px] leading-relaxed text-slate-300">You can bookmark {appName} to come back in one click, or open it in another browser on this computer to install it.</p>
          <button onClick={() => void copy()} className="btn-ghost w-full">{copied ? "Link copied ✓" : "Copy link"}</button>
        </div>
      </Panel>
    );
  }

  // Android or computer, when the browser has no install box of its own.
  const desktop = platform() === "desktop";
  return (
    <Panel title="Quick steps" onClose={onClose}>
      <ol className="pb-2">
        <Step n={1} icon={<span className="text-[22px] text-slate-200">⋮</span>}>
          {desktop ? <>Click the install icon at the right of the address bar, or open the browser's menu <Key>⋮</Key></> : <>Tap the <Key>⋮</Key> menu at the top right</>}
        </Step>
        <Step n={2} icon={<InstallIcon />}>Choose <Key>Install {appName}</Key> or <Key>{desktop ? "Install app" : "Add to Home screen"}</Key></Step>
        <Step n={3} icon={iconImg}>{desktop ? <>Open {appName} from your desktop, Dock or Start menu<span className="block text-[12px] text-slate-500">It opens in its own window.</span></> : <>Open {appName} from the new icon</>}</Step>
      </ol>
    </Panel>
  );
}
