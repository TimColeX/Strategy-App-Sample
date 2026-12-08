import { AnimatePresence, motion } from "framer-motion";
import { createPortal } from "react-dom";
import { IconBible, IconChevronDown, IconChevronRight, IconClose, IconNext, IconPause, IconPlay, IconPrev, IconShare, IconShuffle } from "./icons";
import { SongCover } from "./SongsView";
import { clock, closePlayer, next, prev, seek, shuffleAll, toggle, useSongs, type Song } from "../lib/songs";

const indexOf = (songs: Song[] | null, s: Song) => Math.max(0, songs?.findIndex((x) => x.id === s.id) ?? 0);

/** The slim player above the tab bar, on every tab, while a song is loaded. */
export function MiniPlayer({ onOpen }: { onOpen: () => void }) {
  const st = useSongs();
  const s = st.current;
  if (!s) return null;
  const p = st.duration ? Math.min(1, st.time / st.duration) : 0;
  return (
    <div className="fixed inset-x-0 bottom-[var(--tabbar-base)] z-30 px-3">
      <div className="relative mx-auto flex h-14 max-w-md items-center gap-2.5 overflow-hidden rounded-[20px] border border-white/[0.09] bg-[rgba(30,36,48,0.92)] pl-2 pr-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.35)] backdrop-blur-xl">
        <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2.5 text-left" aria-label={`Open the player: ${s.title}`}>
          <SongCover song={s} index={indexOf(st.songs, s)} className="h-10 w-10 !rounded-xl" />
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] text-slate-100">{s.title}</span>
            <span className="block text-[11.5px] tabular-nums text-slate-400">{clock(st.time)} / {clock(st.duration)}</span>
          </span>
        </button>
        <button onClick={toggle} aria-label={st.playing ? "Pause" : "Play"}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] text-[#1a1206] active:scale-95">
          {st.playing ? <IconPause width={18} height={18} /> : <IconPlay width={18} height={18} />}
        </button>
        {st.playing
          ? <button onClick={next} aria-label="Next song" className="grid h-10 w-9 shrink-0 place-items-center text-slate-300"><IconNext width={18} height={18} /></button>
          : <button onClick={closePlayer} aria-label="Close the player" className="grid h-10 w-9 shrink-0 place-items-center text-slate-400"><IconClose width={17} height={17} /></button>}
        <span aria-hidden className="absolute inset-x-3.5 bottom-0 h-[2px] bg-white/[0.08]"><span className="block h-full bg-gold/90" style={{ width: `${p * 100}%` }} /></span>
      </div>
    </div>
  );
}

/** Full-screen player: controls, the Bible passages the song draws on, and the words. */
export function SongSheet({ open, onClose, onRead, flash }: { open: boolean; onClose: () => void; onRead: (ref: string) => void; flash: (m: string) => void }) {
  const st = useSongs();
  const s = st.current;

  const share = async () => {
    if (!s) return;
    const url = `https://astarinus.com/songs/#${s.id}`;
    if (navigator.share) { try { await navigator.share({ title: `${s.title} · aSTARinUS`, text: `“${s.title}”, a song from aSTARinUS`, url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); flash("Link copied"); } catch { flash(url); }
  };

  return createPortal(
    <AnimatePresence>
      {open && s && (
        <motion.div key="songsheet" className="fixed inset-0 z-40 flex flex-col justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-obsidian/40" onClick={onClose} />
          <motion.section role="dialog" aria-label={`Now playing: ${s.title}`}
            className="glass glass-solid relative mx-auto flex h-[calc(100dvh-max(0.75rem,var(--sat))-2.5rem)] w-full max-w-xl flex-col rounded-t-[28px] pb-[env(safe-area-inset-bottom)]"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 260 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }} onDragEnd={(_, info) => { if (info.offset.y > 120) onClose(); }}>
            <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-white/20" />
            <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 rounded-full p-2 text-slate-400 hover:bg-white/5"><IconChevronDown width={20} height={20} /></button>

            <div className="shrink-0 px-6 pt-4">
              <div className="flex items-center gap-3.5">
                <SongCover song={s} index={indexOf(st.songs, s)} className="h-16 w-16 !rounded-[14px]" />
                <div className="min-w-0">
                  <h2 className="truncate font-serif text-[22px] leading-tight text-star">{s.title}</h2>
                  <p className="mt-0.5 truncate text-[12.5px] text-slate-400">aSTARinUS{s.verses.length ? ` · ${s.verses.join(" · ")}` : ""}</p>
                </div>
              </div>

              <input type="range" min={0} max={1000} step={1} aria-label="Seek"
                value={st.duration ? Math.round((st.time / st.duration) * 1000) : 0}
                onChange={(e) => seek(Number(e.target.value) / 1000)}
                className="song-seek mt-5 w-full" style={{ ["--p" as string]: `${st.duration ? (st.time / st.duration) * 100 : 0}%` }} />
              <div className="flex justify-between text-[11px] tabular-nums text-slate-500"><span>{clock(st.time)}</span><span>{clock(st.duration)}</span></div>

              <div className="mt-2 flex items-center justify-center gap-7">
                <button onClick={shuffleAll} aria-pressed={st.shuffled} aria-label="Shuffle" className={st.shuffled ? "text-gold" : "text-slate-400"}><IconShuffle width={20} height={20} /></button>
                <button onClick={prev} aria-label="Previous song" className="text-slate-200"><IconPrev width={22} height={22} /></button>
                <button onClick={toggle} aria-label={st.playing ? "Pause" : "Play"}
                  className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] text-[#1a1206] shadow-[0_8px_24px_rgba(245,176,65,0.3)] active:scale-95">
                  {st.playing ? <IconPause width={24} height={24} /> : <IconPlay width={24} height={24} />}
                </button>
                <button onClick={next} aria-label="Next song" className="text-slate-200"><IconNext width={22} height={22} /></button>
                <button onClick={() => void share()} aria-label="Share this song" className="text-slate-400"><IconShare width={20} height={20} /></button>
              </div>
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-8">
              {s.verses.map((v) => (
                <button key={v} onClick={() => { onClose(); onRead(v); }}
                  className="mb-2 flex w-full items-center gap-3 rounded-2xl border border-gold/25 bg-gold/[0.08] px-3.5 py-3 text-left">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-gold/15 text-[#E8D5A8]"><IconBible width={18} height={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium text-[#F1E3C0]">Read {v}</span>
                    <span className="block text-[12px] text-slate-400">Opens in Bible · the song keeps playing</span>
                  </span>
                  <IconChevronRight width={16} height={16} className="text-[#E8D5A8]" />
                </button>
              ))}
              <Words text={s.lyrics} />
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** The words, with [Verse 1]-style lines as small gold labels and the chorus warmer. */
function Words({ text }: { text: string }) {
  let chorus = false;
  return (
    <div className="mt-3 font-reading text-[16.5px] leading-[1.65] text-slate-200">
      {text.split("\n").map((line, i) => {
        const m = /^\[(.+)\]$/.exec(line.trim());
        if (m) {
          chorus = /chorus|refrain/i.test(m[1]);
          return <p key={i} className="mb-1 mt-5 font-sans text-[10.5px] font-medium uppercase tracking-[0.22em] text-gold/90 first:mt-1">{m[1]}</p>;
        }
        return <p key={i} className={chorus ? "text-[#F5D99A]" : ""}>{line || " "}</p>;
      })}
    </div>
  );
}
