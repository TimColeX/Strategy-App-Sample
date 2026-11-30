import { IconBible, IconCircle, IconHome, IconYou } from "./icons";

export type Tab = "home" | "bible" | "circle" | "you";

const TABS: { key: Tab; label: string; Icon: typeof IconHome }[] = [
  { key: "home", label: "Home", Icon: IconHome },
  { key: "bible", label: "Bible", Icon: IconBible },
  { key: "circle", label: "Circle", Icon: IconCircle },
  { key: "you", label: "You", Icon: IconYou },
];

/** Frosted tab bar floating above the bottom edge. Its height is the --tabbar CSS variable. */
export function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav aria-label="Main" data-tour="tabs" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2">
      <div className="glass-soft mx-auto grid max-w-md grid-cols-4 gap-1 rounded-[26px] p-1.5">
        {TABS.map(({ key, label, Icon }) => {
          const on = tab === key;
          return (
            <button key={key} onClick={() => onChange(key)} aria-current={on ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[11px] font-medium transition ${on ? "bg-white/[0.07] text-[#E8D5A8]" : "text-slate-400 hover:text-slate-200"}`}>
              <Icon width={22} height={22} strokeWidth={on ? 1.9 : 1.6} />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
