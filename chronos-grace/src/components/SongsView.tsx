import { useEffect } from "react";
import { Page } from "./Page";
import { DayBadge } from "./DayBadge";
import { IconBible, IconPlay, IconShuffle } from "./icons";
import { clock, coverUrl, loadSongs, markSongsSeen, playAll, playSong, shuffleAll, songSeconds, useSongs, type Song } from "../lib/songs";

/** A song's cover, or a soft coloured star when it has none. */
export function SongCover({ song, index, className = "" }: { song: Song; index: number; className?: string }) {
  const url = coverUrl(song);
  const tints = [["#ffe7b0", "#c86a3c"], ["#cfe3ff", "#3b4fa8"], ["#ffd2c2", "#7a3fa0"], ["#fff1c8", "#2f6f6a"], ["#f6d9ff", "#5a2f8a"], ["#ffe0b3", "#8a4a1f"]][index % 6];
  return url
    ? <img src={url} alt="" loading="lazy" className={`shrink-0 rounded-[10px] bg-[#0b0f22] object-cover ${className}`} />
    : <span aria-hidden className={`block shrink-0 rounded-[10px] ${className}`} style={{ background: `radial-gradient(circle at 45% 42%, ${tints[0]} 0 6%, ${tints[1]} 30%, #0b0f22 78%)` }} />;
}

/** Three small bars that move while a song plays. */
export function PlayingBars({ moving }: { moving: boolean }) {
  return (
    <span aria-hidden className="mr-1.5 inline-flex h-3 items-end gap-[2px] align-[-1px]">
      {[0, 1, 2].map((i) => (
        <i key={i} className={`w-[3px] rounded-[1px] bg-gold ${moving ? "animate-[songbars_1s_ease-in-out_infinite] motion-reduce:animate-none" : ""}`}
          style={{ height: [6, 11, 8][i], animationDelay: `${-0.35 * i}s` }} />
      ))}
    </span>
  );
}

export function SongsView({ dayNumber, onRead, flash }: { dayNumber: number; onRead: (ref: string) => void; flash: (m: string) => void }) {
  const st = useSongs();
  useEffect(() => { void loadSongs(); }, []);
  useEffect(() => { if (st.songs) markSongsSeen(); }, [st.songs]);

  const songs = st.songs;
  const total = songs?.reduce((t, s) => t + songSeconds(s.dur), 0) ?? 0;
  const length = total >= 3600 ? `${Math.floor(total / 3600)} hr ${Math.round((total % 3600) / 60)} min` : `${Math.round(total / 60)} min`;

  const shareAll = async () => {
    const url = "https://astarinus.com/songs";
    if (navigator.share) { try { await navigator.share({ title: "Songs · aSTARinUS", text: "Scripture and worship songs from aSTARinUS", url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); flash("Link copied"); } catch { flash(url); }
  };

  return (
    <Page eyebrow="Songs" title="Songs for your days" badge={<DayBadge day={dayNumber} />}
      subtitle={<p className="mt-1.5 text-[14px] text-slate-400">Scripture and worship songs to carry through the day.</p>}>
      {!songs && !st.loadError && <p className="text-sm text-slate-400">Loading the songs…</p>}
      {!songs && st.loadError && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-slate-300">
          The songs need a connection the first time. <button onClick={() => void loadSongs()} className="font-medium text-gold">Try again</button>
        </div>
      )}
      {songs && (
        <>
          <div className="-mt-2 mb-4 flex items-center gap-2">
            <button onClick={playAll} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] px-4 text-[13.5px] font-semibold text-[#1a1206] active:scale-[0.97]">
              <IconPlay width={15} height={15} />Play all
            </button>
            <button onClick={shuffleAll} aria-pressed={st.shuffled}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] ${st.shuffled ? "border-gold/60 text-gold" : "border-white/15 text-slate-200"}`}>
              <IconShuffle width={15} height={15} />Shuffle
            </button>
            <span className="ml-auto text-[12.5px] text-slate-500">{songs.length} {songs.length === 1 ? "song" : "songs"} · {length}</span>
          </div>

          <ol className="overflow-hidden rounded-[22px] border border-white/[0.07] bg-[rgba(34,40,52,0.55)] px-3.5">
            {songs.map((s, i) => {
              const on = st.current?.id === s.id;
              const dur = st.duration || songSeconds(s.dur);
              const left = Math.max(0, dur - st.time);
              const progress = dur ? Math.min(1, st.time / dur) : 0;
              // The whole row plays the song; the verse label sits above it and opens the Bible.
              return (
                <li key={s.id} className="relative -mx-3.5 border-b border-white/[0.07] px-3.5 last:border-b-0">
                  <button onClick={() => playSong(i)} aria-label={`${on && st.playing ? "Pause" : "Play"} ${s.title}`}
                    className="absolute inset-0 rounded-[18px] transition-colors active:bg-white/[0.06]" />
                  <div className="pointer-events-none relative flex items-center gap-3 py-2.5">
                    <SongCover song={s} index={i} className="h-11 w-11" />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[15.5px] ${on ? "text-gold" : "text-slate-100"}`}>{on && <PlayingBars moving={st.playing} />}{s.title}</p>
                      {s.verses[0] && (
                        <button onClick={() => onRead(s.verses[0])} aria-label={`Read ${s.verses[0]}`}
                          className="pointer-events-auto mt-1 inline-flex items-center gap-1 rounded-[10px] border border-gold/25 bg-gold/10 px-2 py-[1px] text-[11.5px] text-[#E8D5A8]">
                          <IconBible width={11} height={11} strokeWidth={2} />{s.verses[0]}
                        </button>
                      )}
                    </div>
                    {on
                      ? <span className={`shrink-0 text-[12.5px] font-medium tabular-nums transition-colors ${st.playing ? "text-gold" : "text-gold/55"}`}
                          aria-label={`${clock(left)} left${st.playing ? "" : ", paused"}`}>−{clock(left)}</span>
                      : <span className="shrink-0 text-[12px] tabular-nums text-slate-500">{s.dur}</span>}
                  </div>
                  {on && (
                    <span aria-hidden className="pointer-events-none absolute inset-x-3.5 bottom-0 h-[2px] bg-white/[0.06]">
                      <span className={`block h-full transition-[width] duration-300 ease-linear ${st.playing ? "bg-gold/90" : "bg-gold/50"}`} style={{ width: `${progress * 100}%` }} />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          <p className="mt-4 text-center text-[12.5px] text-slate-500">
            Share the songs: <button onClick={() => void shareAll()} className="text-[#E8D5A8]">astarinus.com/songs</button>
          </p>
        </>
      )}
    </Page>
  );
}
