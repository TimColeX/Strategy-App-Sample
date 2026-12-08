import { IconBible, IconCircle, IconHome, IconSongs, IconYou } from "./icons";

export type Tab = "home" | "bible" | "circle" | "you";

/** Songs is a link for now: it opens astarinus.com/songs, which has a way back to the app. */
const TABS: { key: Tab | "songs"; label: string; Icon: typeof IconHome }[] = [
  { key: "home", label: "Home", Icon: IconHome },
  { key: "bible", label: "Bible", Icon: IconBible },
  { key: "songs", label: "Songs", Icon: IconSongs },
  { key: "circle", label: "Circle", Icon: IconCircle },
  { key: "you", label: "Profile", Icon: IconYou },
];

/** Frosted tab bar floating above the bottom edge. Its height is the --tabbar CSS variable. */
export function TabBar({ tab, onChange, bibleGlow = 0 }: { tab: Tab; onChange: (t: Tab) => void; /** Reading streak, 0–1: a warm glow behind the Bible icon. */ bibleGlow?: number }) {
  return (
    <nav aria-label="Main" data-tour="tabs" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2">
      <div className="glass-soft mx-auto grid max-w-md grid-cols-5 gap-0.5 rounded-[26px] p-1.5">
        {TABS.map(({ key, label, Icon }) => {
          if (key === "songs") return (
            <a key={key} href="/songs/?from=app"
              className="flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[11px] font-medium text-slate-400 transition hover:text-slate-200">
              <span className="relative grid place-items-center" data-tab-icon={key}><Icon width={22} height={22} strokeWidth={1.6} /></span>
              {label}
            </a>
          );
          const on = tab === key;
          return (
            <button key={key} onClick={() => onChange(key as Tab)} aria-current={on ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[11px] font-medium transition ${on ? "bg-white/[0.07] text-[#E8D5A8]" : "text-slate-400 hover:text-slate-200"}`}>
              <span className="relative grid place-items-center" data-tab-icon={key}>
                {key === "bible" && bibleGlow > 0 && (
                  <span aria-hidden className="absolute h-8 w-8 rounded-full bg-[radial-gradient(closest-side,rgba(245,176,65,0.55),rgba(245,176,65,0.15)_60%,transparent)] transition-opacity duration-700"
                    style={{ opacity: bibleGlow }} />
                )}
                <Icon width={22} height={22} strokeWidth={on ? 1.9 : 1.6} className={`relative ${key === "bible" && bibleGlow >= 0.6 && !on ? "text-[#E8D5A8]" : ""}`} />
              </span>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
