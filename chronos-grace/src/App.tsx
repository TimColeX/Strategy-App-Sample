import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Scene, SceneHandle } from "./three/Scene";
import { Onboarding } from "./components/Onboarding";
import { MilestoneCard, MilestoneList } from "./components/MilestoneViews";
import { CircleView } from "./components/CircleView";
import { SettingsView } from "./components/SettingsView";
import { VerseBlock } from "./components/Panel";
import { IconArmillary, IconGalaxy, IconCircle, IconHelix, IconList, IconPlay, IconSettings, IconShare, IconSphere, IconStop, Mark } from "./components/icons";
import { ageOn, daysLived, diffDays, fmt, formatAge, formatDate, localToday, parseISODate, toISO, YMD } from "./lib/dates";
import { MilestoneDetail, allMilestones, detail, nextMilestone } from "./lib/milestones";
import { scriptureForDay, scriptureForMilestone } from "./lib/scripture";
import { CircleMember, Geometry, UserProfile, clearProfile, loadCircle, loadProfile, saveCircle, saveProfile } from "./lib/storage";
import { dailyBlessing, shareMessage } from "./lib/blessing";
import { speak, speechSupported } from "./lib/speech";
import { renderShareCard, shareOrDownload } from "./lib/shareCard";

const GEOMETRIES: { key: Geometry; label: string; Icon: typeof IconSphere }[] = [
  { key: "expanding_starfield", label: "Starfield", Icon: IconGalaxy },
  { key: "constellation_sphere", label: "Sphere", Icon: IconSphere },
  { key: "orbital_armillary", label: "Armillary", Icon: IconArmillary },
  { key: "golden_helix", label: "Helix", Icon: IconHelix },
];

type Overlay = { kind: "milestone"; m: MilestoneDetail } | { kind: "list" } | { kind: "circle" } | { kind: "settings" } | null;

/** Re-render when the local calendar date changes (e.g. app left open past midnight). */
function useToday(): YMD {
  const [iso, setIso] = useState(() => toISO(localToday()));
  useEffect(() => {
    const id = setInterval(() => setIso(toISO(localToday())), 30_000);
    const vis = () => setIso(toISO(localToday()));
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", vis); };
  }, []);
  return useMemo(() => parseISODate(iso)!, [iso]);
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile | null>(() => loadProfile());
  const [circle, setCircle] = useState<CircleMember[]>(() => loadCircle());
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [geoMenu, setGeoMenu] = useState(false);
  const [view, setView] = useState<"today" | "lifetime">("lifetime");
  const [speaking, setSpeaking] = useState<"idle" | "loading" | "playing">("idle");
  const [toast, setToast] = useState("");
  const [justOnboarded, setJustOnboarded] = useState(false);
  const stopSpeech = useRef<(() => void) | null>(null);
  const pulse = useRef(0);
  const scene = useRef<SceneHandle | null>(null);
  const today = useToday();
  const sheetRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [viewport, setViewport] = useState(() => ({ top: 64, bottom: window.innerHeight * 0.6 }));
  useEffect(() => {
    const measure = () => {
      const h = window.innerHeight;
      // When a panel is open, frame the scene in the strip above it.
      const dialog = document.querySelector('[role="dialog"]')?.getBoundingClientRect().top;
      const top = dialog && dialog > 140 ? dialog + 10 : sheetRef.current?.getBoundingClientRect().top;
      const bottom = top && top > 140 ? top - 8 : h * 0.62;
      setViewport((v) => (Math.abs(v.bottom - bottom) < 2 ? v : { top: 64, bottom }));
    };
    measure();
    const late = setTimeout(measure, 650); // after panel spring settles
    const ro = new ResizeObserver(measure);
    if (sheetRef.current) ro.observe(sheetRef.current);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(late); ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [overlay]);

  const updateProfile = (p: UserProfile) => { setProfile(p); saveProfile(p); };
  const updateCircle = (c: CircleMember[]) => { setCircle(c); saveCircle(c); };

  // --- Derived life data --------------------------------------------------
  const birth = profile ? parseISODate(profile.birthDate) : null;
  const inclusive = profile?.inclusiveCount ?? false;
  const dayNumber = birth ? daysLived(birth, today, inclusive) : 0;
  const todayIndex = birth ? diffDays(birth, today) : -1;
  const total = Math.max(30000, Math.ceil((todayIndex + 11000) / 1000) * 1000);
  const milestones = useMemo(() => allMilestones(total + (inclusive ? 1 : 0)), [total, inclusive]);
  const age = birth ? ageOn(birth, today) : { years: 0, days: 0 };
  const details = useMemo(
    () => (birth ? milestones.map((m) => detail(m, birth, today, inclusive)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [milestones, profile?.birthDate, today, inclusive],
  );
  const milestoneToday = details.find((m) => m.daysRemaining === 0);
  const nextMajor = birth ? nextMilestone(milestones, dayNumber, ["major", "round"]) : undefined;
  const nextDetail = nextMajor && birth ? detail(nextMajor, birth, today, inclusive) : undefined;
  const verse = scriptureForDay(dayNumber, age.years, milestoneToday);
  const geometry = profile?.preferredGeometry ?? "expanding_starfield";
  // Starfield: the next round thousand and the next two 5,000-day marks glow as distant nebulae.
  const nebulaIndices = useMemo(() => {
    if (!birth) return [];
    const picks = [nextMilestone(milestones, dayNumber, ["major", "round"]), ...milestones.filter((m) => m.kind === "major" && m.dayNumber > dayNumber).slice(0, 2)];
    return [...new Set(picks.filter(Boolean).map((m) => m!.dayNumber - (inclusive ? 1 : 0)))].filter((i) => i < total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [milestones, dayNumber, inclusive, total, profile?.birthDate]);

  const selectedIndex = overlay?.kind === "milestone" ? overlay.m.dayNumber - (inclusive ? 1 : 0) : -100;
  const armillaryTarget = overlay?.kind === "milestone" ? overlay.m.date : today;
  const armillaryDates = useMemo(() => {
    const t = armillaryTarget;
    const startOfYear = { y: t.y, m: 1, d: 1 };
    return {
      ageYears: birth ? ageOn(birth, t).years : 0,
      month: t.m,
      day: t.d,
      dayOfYear: diffDays(startOfYear, t),
      locked: overlay?.kind === "milestone",
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armillaryTarget.y, armillaryTarget.m, armillaryTarget.d, profile?.birthDate, overlay?.kind]);

  // --- Count-up on first reveal -------------------------------------------
  const REVEAL_MS = 2600;
  const [shownDay, setShownDay] = useState(dayNumber);
  useEffect(() => {
    if (!justOnboarded) { setShownDay(dayNumber); return; }
    const start = performance.now() + 600;
    let raf = 0;
    const tick = () => {
      const k = Math.min(1, Math.max(0, (performance.now() - start) / REVEAL_MS));
      setShownDay(Math.round(dayNumber * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick); else setJustOnboarded(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dayNumber, justOnboarded]);

  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  // --- Actions ------------------------------------------------------------
  const openMilestone = useCallback((m: MilestoneDetail) => {
    setOverlay({ kind: "milestone", m });
    scene.current?.focus(m.dayNumber - (inclusive ? 1 : 0), true);
  }, [inclusive]);

  const onSelectNode = useCallback((index: number) => {
    const dn = index + (inclusive ? 1 : 0);
    if (index === todayIndex) {
      const m = milestoneToday ?? { dayNumber: dn, kind: "round" as const, title: "Today", subtitle: "The day you are living now", date: today, age, daysRemaining: 0 };
      openMilestone(m);
      return;
    }
    const m = details.find((d) => d.dayNumber === dn);
    if (m) openMilestone(m);
  }, [inclusive, todayIndex, details, milestoneToday, today, age, openMilestone]);

  const toggleView = () => {
    const next = view === "today" ? "lifetime" : "today";
    setView(next);
    scene.current?.focus(todayIndex, next === "today");
  };

  const toggleBlessing = () => {
    if (speaking !== "idle") { stopSpeech.current?.(); return; }
    if (!speechSupported()) return flash("Spoken blessings aren't supported in this browser.");
    const text = dailyBlessing({ name: profile?.name ?? "", dayNumber, age, verse, next: nextDetail, milestoneToday });
    setSpeaking("loading");
    stopSpeech.current = speak(text, pulse, {
      onStart: () => setSpeaking("playing"),
      onEnd: () => { setSpeaking("idle"); stopSpeech.current = null; },
    });
  };

  const share = async (m: MilestoneDetail, who: { name: string; self: boolean }) => {
    flash("Preparing your card…");
    const v = scriptureForMilestone(m);
    const blob = await renderShareCard({ name: who.name, self: who.self, milestone: m, verse: v, sceneSnapshot: who.self ? scene.current?.snapshot() ?? null : null });
    const result = await shareOrDownload(blob, shareMessage(who.name, m, v, who.self), `day-${m.dayNumber}.png`);
    if (result === "downloaded") flash("Card saved. Share it to your Status or Story.");
    else setToast("");
  };

  const todayAsMilestone = (): MilestoneDetail =>
    milestoneToday ?? { dayNumber, kind: "round", title: "A Day of Grace", subtitle: "", date: today, age, daysRemaining: 0 };

  const blessMember = async (member: CircleMember, m: MilestoneDetail) => {
    const v = scriptureForMilestone(m);
    const text = shareMessage(member.name, m, v, false) + `\n\nPraying a blessing over you, ${member.name}! 🙏`;
    const blob = await renderShareCard({ name: member.name, self: false, milestone: m, verse: v, sceneSnapshot: null });
    const file = new File([blob], `${member.name}-day-${m.dayNumber}.png`, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try { await nav.share({ files: [file], text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  const setGeometry = (g: Geometry) => { if (profile) updateProfile({ ...profile, preferredGeometry: g }); setGeoMenu(false); setView("lifetime"); };

  // ------------------------------------------------------------------------
  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-obsidian text-slate-100">
      <Scene
        total={total}
        todayIndex={todayIndex}
        milestones={birth ? milestones : []}
        inclusive={inclusive}
        geometry={geometry}
        selectedIndex={selectedIndex}
        showFuture={profile?.showFuture ?? true}
        nextMilestoneIndex={nextMajor ? nextMajor.dayNumber - (inclusive ? 1 : 0) : -100}
        nebulaIndices={nebulaIndices}
        revealDurationMs={justOnboarded ? REVEAL_MS : 900}
        pulse={pulse}
        gyro={!!profile?.gyroParallax}
        armillaryDates={armillaryDates}
        viewport={profile ? viewport : { top: 40, bottom: window.innerHeight * 0.45 }}
        handle={scene}
        onSelect={onSelectNode}
      />

      <AnimatePresence>
        {!profile && (
          <Onboarding
            key="onboarding"
            onDone={(name, birthDate) => {
              setJustOnboarded(true);
              updateProfile({ name, birthDate, inclusiveCount: false, preferredGeometry: "expanding_starfield", gyroParallax: false, showFuture: true });
            }}
          />
        )}
      </AnimatePresence>

      {profile && (
        <>
          {/* Top bar */}
          <motion.header
            className="absolute inset-x-0 top-0 z-30 flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
            initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.8 } }}
          >
            <div className="flex items-center gap-2">
              <Mark />
              <span className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold/80">Chronos Grace</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="relative">
                <button className="icon-btn" aria-label="Change geometry" aria-expanded={geoMenu} onClick={() => setGeoMenu((v) => !v)}>
                  {(() => { const G = GEOMETRIES.find((g) => g.key === geometry)!.Icon; return <G />; })()}
                </button>
                <AnimatePresence>
                  {geoMenu && (
                    <motion.div className="glass absolute right-0 top-12 w-44 overflow-hidden rounded-2xl p-1"
                      initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }}>
                      {GEOMETRIES.map(({ key, label, Icon }) => (
                        <button key={key} onClick={() => setGeometry(key)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${geometry === key ? "bg-gold/10 text-gold" : "text-slate-200 hover:bg-white/5"}`}>
                          <Icon width={20} height={20} /> {label}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <button className="icon-btn" aria-label="Circle of Blessings" onClick={() => setOverlay({ kind: "circle" })}><IconCircle /></button>
              <button className="icon-btn" aria-label="Settings" onClick={() => setOverlay({ kind: "settings" })}><IconSettings /></button>
            </div>
          </motion.header>

          {/* Bottom sanctuary sheet */}
          <motion.section
            ref={sheetRef}
            className="absolute inset-x-0 bottom-0 z-20 mx-auto w-full max-w-xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            initial={{ y: 60, opacity: 0 }}
            animate={overlay ? { y: 40, opacity: 0, transition: { duration: 0.25 } } : { y: 0, opacity: 1, transition: { delay: justOnboarded ? 0.5 : 0, type: "spring", damping: 26 } }}
            style={{ pointerEvents: overlay ? "none" : "auto" }}
          >
            <div className="mb-3 flex justify-center">
              <button onClick={toggleView} className="glass flex rounded-full p-1 text-[11px] font-medium uppercase tracking-[0.2em]">
                <span className={`rounded-full px-4 py-1.5 transition ${view === "today" ? "bg-gold/20 text-gold" : "text-slate-400"}`}>Today</span>
                <span className={`rounded-full px-4 py-1.5 transition ${view === "lifetime" ? "bg-gold/20 text-gold" : "text-slate-400"}`}>Lifetime</span>
              </button>
            </div>
            <div className="glass rounded-[28px] p-5">
              <div className="flex items-start justify-between gap-3">
                <div role="button" tabIndex={0} aria-expanded={!collapsed} aria-label="Show or hide today's verse"
                  onClick={() => setCollapsed((c) => !c)} onKeyDown={(e) => e.key === "Enter" && setCollapsed((c) => !c)} className="cursor-pointer">
                  <p className="text-[28px] font-semibold uppercase leading-none tracking-[0.14em] text-star tabular-nums">Day {fmt(shownDay)}</p>
                  <p className="mt-2 text-[13px] text-slate-400">{formatAge(age)} • {formatDate(today)}</p>
                </div>
                <button onClick={() => setOverlay({ kind: "list" })} className="icon-btn -mr-1 -mt-1" aria-label="All milestones"><IconList /></button>
              </div>
              {milestoneToday && (
                <p className="mt-3 rounded-xl bg-gold/10 px-3 py-2 text-sm text-gold">✦ Today is {milestoneToday.title}!</p>
              )}
              <AnimatePresence initial={false}>
                {!collapsed && (
                  <motion.div className="overflow-hidden" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                    <div className="pt-4"><VerseBlock text={verse.text} refText={verse.ref} compact /></div>
                  </motion.div>
                )}
              </AnimatePresence>
              {nextDetail && (
                <button onClick={() => openMilestone(nextDetail)} className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-beacon/20 bg-beacon/[0.06] px-4 py-3 text-left">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-beacon shadow-[0_0_12px_#38BDF8]" />
                  <span className="text-[13px] text-slate-200">
                    <span className="font-semibold text-beacon">{fmt(nextDetail.daysRemaining)} days</span> until Day {fmt(nextDetail.dayNumber)} — {formatDate(nextDetail.date, false)}
                  </span>
                </button>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={toggleBlessing} className="btn-primary flex items-center justify-center gap-2">
                  {speaking === "idle" ? <IconPlay width={18} height={18} /> : speaking === "loading" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-obsidian/30 border-t-obsidian" /> : <IconStop width={18} height={18} />}
                  {speaking === "idle" ? "Play blessing" : speaking === "loading" ? "Preparing…" : "Stop"}
                </button>
                <button onClick={() => share(todayAsMilestone(), { name: profile.name, self: true })} className="btn-ghost flex items-center justify-center gap-2">
                  <IconShare width={18} height={18} /> Share card
                </button>
              </div>
            </div>
          </motion.section>
        </>
      )}

      <AnimatePresence>
        {overlay?.kind === "milestone" && profile && (
          <MilestoneCard key="m" m={overlay.m} isToday={overlay.m.daysRemaining === 0} ownerName={profile.name}
            onClose={() => { setOverlay(null); scene.current?.focus(todayIndex, view === "today"); }}
            onShare={() => share(overlay.m, { name: profile.name, self: true })} />
        )}
        {overlay?.kind === "list" && <MilestoneList key="l" items={details} onPick={openMilestone} onClose={() => setOverlay(null)} />}
        {overlay?.kind === "circle" && (
          <CircleView key="c" members={circle} inclusive={inclusive} onChange={updateCircle} onBless={blessMember} onClose={() => setOverlay(null)} />
        )}
        {overlay?.kind === "settings" && profile && (
          <SettingsView key="s" profile={profile} onSave={updateProfile}
            onReset={() => { clearProfile(); updateCircle([]); setProfile(null); setOverlay(null); }}
            onClose={() => setOverlay(null)} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div className="glass fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm text-slate-200"
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
