import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Scene, SceneHandle } from "./three/Scene";
import { Onboarding } from "./components/Onboarding";
import { MilestoneCard, MilestoneList } from "./components/MilestoneViews";
import { CircleView } from "./components/CircleView";
import { SettingsView } from "./components/SettingsView";
import { VerseBlock } from "./components/Panel";
import { AnchorVerse } from "./components/AnchorVerse";
import { IconChevronUp, IconClose, IconPlay, IconViewStar, IconHeart, IconShare, IconSound, IconSoundOff, IconStop, Mark } from "./components/icons";
import { useAmbient } from "./lib/useAmbient";
import { ambient } from "./lib/ambient";
import { addDays, ageOn, daysLived, diffDays, fmt, formatAge, formatDate, localToday, parseISODate, toISO, YMD } from "./lib/dates";
import { MilestoneDetail, allMilestones, detail, nextMilestone } from "./lib/milestones";
import { scriptureForDay, scriptureForMilestone } from "./lib/scripture";
import { eraseThisDevice } from "./lib/erase";
import { CircleMember, UserProfile, clearProfile, loadCircle, loadProfile, saveCircle, saveProfile } from "./lib/storage";
import { dailyBlessing, shareMessage } from "./lib/blessing";
import { speak, speechSupported } from "./lib/speech";
import { firstOpenAt, noteFirstOpen, tipsReady, MONETIZATION } from "./lib/monetization";
import { addActiveTime, askDue, markAccepted, markAsked, markNotNow, noteBlessingSent, noteDayUsed, personalLine } from "./lib/supportAsk";
import { track, trackDailyOpen } from "./lib/events";
import { SupportAsk, SupportView, ThankYouView } from "./components/SupportView";
import { APP_NAME, SHARE_SIGNOFF } from "./lib/brand";
import { TabBar, type Tab } from "./components/TabBar";
import { SongsView } from "./components/SongsView";
import { MiniPlayer, SongSheet } from "./components/SongPlayer";
import { interruptBible, onBibleStart, resumeBible } from "./lib/bibleHumanAudio";
import { interrupt as interruptSong, loadSongs, onSongStart, resumeAfterInterrupt, useSongs } from "./lib/songs";
import type { Occasion } from "./components/CircleView";
import { enableMorning, enableReminders, isIOS, isStandalone, morningStatus, pushStatus, syncMorning, syncReminders, type MorningLine } from "./lib/push";
import { afterInstall, emailReasonAsked, markEmailReason, promptedToday, canPrompt, finish as finishPrompt, markShown, morningsThisWeek, recordOpen, setAfterInstall, snooze } from "./lib/prompts";
import { NotifyPrompt, type NotifyPromptKind } from "./components/NotifyPrompt";
import { moveNow, onOldAddress, takeJustMoved } from "./lib/move";
import { SharePreview } from "./components/SharePreview";
import { KeepSafePrompt, type KeepReason } from "./components/KeepSafePrompt";
import { InstallInvite, InstallSheet, useInstallRoute } from "./components/InstallSheet";
import { device as installDevice, firstStandaloneOpen, freshWhere, inviteDone, inviteDue, inviteNotNow, noteInstallMoment, platform as installPlatform, promptInstall } from "./lib/install";
import { onChapterFinished } from "./lib/bibleProgress";
import { updateMySharedBirth } from "./lib/circleInvites";
import { CIRCLE_AT_KEY, syncBackup } from "./lib/backup";

import { GIFT_LINES, lastGiftAt, markThanked, refreshGift, thanksDue, waitForGift } from "./lib/gifts";
import { accountsAvailable, finishMove, isAdminAccount, loadCloudProfile, markSeen, saveCloudProfile, signedOutOfEmail } from "./lib/account";
import { ConfirmAccount } from "./components/ConfirmAccount";
import { supabase } from "./lib/supabase";
import { AccountGate } from "./components/AccountGate";
import { SpotlightTour, tourSeen } from "./components/SpotlightTour";
import { verseChoices } from "./lib/cards";
import { BlessingComposer, type ComposerVerse } from "./components/BlessingComposer";
import type { DayHit } from "./lib/daySearch";
import { DaySearch } from "./components/DaySearch";
import { AboutCard } from "./components/AboutCard";
import { loadVerseText } from "./lib/verseText";
import { SCRIPTURES } from "./data/scriptures";
import { BibleView } from "./components/bible/BibleView";
import { parseRef, type Ref } from "./lib/bible";
import { renderVerseCard } from "./lib/shareCard";
import { usePublished } from "./lib/published";
import { formatPercent, streak, summary, useJourney } from "./lib/bibleProgress";
import { planStatus, usePlan } from "./lib/biblePlan";
import { bookName } from "./lib/bible";
import { useReaderSettings } from "./lib/bibleStore";
import { renderShareCard, shareOrDownload } from "./lib/shareCard";
import { MAX_UPCOMING, countdown, dayReminderItems, memories, saveDays, todaysDay, upcoming, useMyDays, verseForDay, type MyDay } from "./lib/myDays";
import { MyDayEditor, MyDaySheet, MyDaysCard, MyDaysList, RoseDot } from "./components/MyDays";
import { chaptersOnDay, lastBibleMilestone, flownToday, markFlown, markWordIntroSeen, nextBibleMilestone, streakGlow, takeBibleMilestone, wordIntroSeen, type BibleMilestone } from "./lib/bibleMoments";
import { playChime } from "./lib/chime";
import { BibleMomentView, StarFlight, WordCalendar, WordDaySheet, WordIntro } from "./components/BibleMoments";
import { NEW_YEAR_LINES, NEW_YEAR_VERSE, inNewYearWeek, isNewYearsEve, lastYearRange, markNewYearSeen, msToMidnight, newYearBlessingText, newYearSeen } from "./lib/newYear";
import { NewYearCountdown, NewYearMoment } from "./components/NewYear";
import { RollingNumber, useCountMode, useCountText } from "./components/TimeCount";
import { CHRISTMAS_VERSE, christmasOn, christmasSeen, isChristmasDay, markChristmasSeen } from "./lib/christmas";
import { GoldSnow } from "./components/GoldSnow";
import { ArcStar } from "./components/ArcStar";
import { ChurchHomeCard, ChurchPostSheet, ChurchProfileCard, ChurchesPanel, FollowSheet, PastorWord } from "./components/ChurchFollow";
import { cachedFeed, churchBySlug, followingOn, homePosts, loadFeed, pastorWord, pendingFollow, setPendingFollow, type ChurchInfo, type FeedPost, type FollowedChurch } from "./lib/churchFollow";


type Overlay = { kind: "milestone"; m: MilestoneDetail } | { kind: "list" } | { kind: "support"; source: string } | { kind: "ask"; source: string; line: string | null; test?: boolean } | { kind: "thanks" } | null;

/** Re-render when the local calendar date changes (e.g. app left open past midnight). */
/** Opened at astarinus.com/#newyear: preview the New Year moment. */
let WANTS_NEW_YEAR_PREVIEW = typeof location !== "undefined" && location.hash === "#newyear";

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

/** True when the OS asks for reduced motion (accessibility setting). */
function useReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof matchMedia !== "undefined" && matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

const BLOOM_KEY = "chronos-grace:last-bloom";

const readBloomDay = () => { try { return localStorage.getItem(BLOOM_KEY); } catch { return null; } };
const writeBloomDay = (iso: string) => { try { localStorage.setItem(BLOOM_KEY, iso); } catch { /* ignore */ } };

/** Set while a profile change hasn't reached the account yet (sent before pulling). */
const UNSAVED_KEY = "astarinus:profile-unsaved";

export default function App() {
  const [profile, setProfile] = useState<UserProfile | null>(() => loadProfile());
  const [circle, setCircle] = useState<CircleMember[]>(() => loadCircle());
  const [overlay, setOverlay] = useState<Overlay>(null);
  // Reminder notifications open #/circle.
  const [tab, setTab] = useState<Tab>(() => (location.hash === "#/circle" ? "circle" : "home"));
  const [bibleVisited, setBibleVisited] = useState(false);
  const [bibleNav, setBibleNav] = useState<{ ref: Ref; nonce: number } | null>(null);
  const goTab = (t: Tab) => { if (t === "bible") setBibleVisited(true); setTab(t); };
  const [view, setView] = useState<"today" | "lifetime">("lifetime");
  // Search (from the star button) and About (from the gold mark).
  const [searchOpen, setSearchOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  /** A day found by search: the sky is parked on its star and the header shows it. */
  const [found, setFound] = useState<DayHit | null>(null);
  /** The result shrinking into a point of light on its way to the star. */
  const [flyer, setFlyer] = useState<{ from: DOMRect; key: number } | null>(null);
  const [landedPulse, setLandedPulse] = useState(0);
  // Welcome tour, and whether the star button still needs to invite a first tap.
  const [touring, setTouring] = useState(false);
  const [composer, setComposer] = useState<null | { title: string; line: string; message: string; verses: ComposerVerse[]; snapshot: ReturnType<NonNullable<typeof scene.current>["snapshot"]> }>(null);
  const [searchUsed, setSearchUsed] = useState(() => { try { return localStorage.getItem("daystarius:search-used") === "1"; } catch { return false; } });
  const [speaking, setSpeaking] = useState<"idle" | "loading" | "playing">("idle");
  const [toast, setToast] = useState("");
  // Days that matter: the add/edit sheet, and the sheet for one day (tapped in the sky or the list).
  const [dayEdit, setDayEdit] = useState<{ day?: MyDay; initialDate?: string; focus?: boolean } | null>(null);
  const [daySheet, setDaySheet] = useState<MyDay | null>(null);
  const myDays = useMyDays();
  // Bible moments: a Word star tapped (its date), and a journey milestone being celebrated.
  const [wordDay, setWordDay] = useState<string | null>(null);
  const [bibleMoment, setBibleMoment] = useState<BibleMilestone | null>(null);
  /** The star that flies home: today's first chapter sends a gold star into today's star (once a day). */
  const [flight, setFlight] = useState<{ x: number; y: number; christmas?: boolean } | null>(null);
  const [snow, setSnow] = useState(false);
  // Christmas Day: "Merry Christmas" over the sky as the Bethlehem star lands; whether it has been seen; whether it was replayed.
  const [xmasWords, setXmasWords] = useState(false);
  const [xmasSeen, setXmasSeen] = useState(() => christmasSeen(new Date().getFullYear()));
  const [xmasReplayed, setXmasReplayed] = useState(false);
  const [landedOn, setLandedOn] = useState<string | null>(null);
  const [wordIntro, setWordIntro] = useState(false);
  const [wordCal, setWordCal] = useState(false);
  /** The Word calendar opens on "Start your plan" (from the New Year moment). */
  const [planSetup, setPlanSetup] = useState(false);
  const planNow = usePlan();
  const [daysList, setDaysList] = useState(false);
  // New Year: the moment (which year it welcomes), and the last-seconds countdown on 31 December.
  const [newYear, setNewYear] = useState<number | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [eveMs, setEveMs] = useState(0);
  const [justOnboarded, setJustOnboarded] = useState(false);
  const stopSpeech = useRef<(() => void) | null>(null);
  const pulse = useRef(0);
  const scene = useRef<SceneHandle | null>(null);
  const today = useToday();
  const sound = useAmbient();
  const journeyState = useJourney();
  const journey = useMemo(() => ({ ...summary(journeyState.done), streak: streak(journeyState.days).current }), [journeyState]);
  const readingAt = useReaderSettings();
  // Test hook, only with the hidden debug flag.
  useEffect(() => { try { if (localStorage.getItem("chronos-grace:debug")) (window as unknown as { __ambient: unknown }).__ambient = ambient; } catch { /* ignore */ } }, []);
  // Monetization (gentle, rare): the small support card, only at a quiet moment (rules in supportAsk.ts).
  const userStoppedBlessing = useRef(false);
  /** Something on screen that the card must never interrupt; kept fresh every render for delayed checks. */
  const busyRef = useRef(true);
  const offerSupport = (source: string) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");
    if (busyRef.current || typing || document.hidden || !MONETIZATION.tipPrompt.enabled) return;
    if (!askDue({ ready: tipsReady(), online: navigator.onLine, firstOpenAt: firstOpenAt(), lastGiftAt: lastGiftAt(), promptedToday: promptedToday() })) return;
    markAsked(); markShown(); // counts as today's one prompt
    track("tip_prompt_shown", { source });
    setOverlay({ kind: "ask", source, line: personalLine() });
  };
  useEffect(() => { noteFirstOpen(); noteDayUsed(); }, []);
  /** Admin test: shows the support card now, whatever the timing rules, without counting it. */
  const testSupportAsk = async () => {
    if (!(await isAdminAccount())) return; // silent for everyone else
    setOverlay({ kind: "ask", source: "admin_test", test: true, line: personalLine() ?? "You've opened this app 12 days this month." });
  };
  // Also at astarinus.com/#test-support (useful in a browser where the admin is signed in).
  useEffect(() => {
    if (location.hash !== "#test-support") return;
    history.replaceState(null, "", location.pathname + location.search);
    const t = setTimeout(() => void testSupportAsk(), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Time in the app, only while it's on screen; and each day it's used.
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) addActiveTime(15_000); }, 15_000);
    const vis = () => { if (!document.hidden) noteDayUsed(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", vis); };
  }, []);
  // A gift (from Stripe, or recorded by the admin) lights the heart and queues the spoken thank-you.
  useEffect(() => { if (profile) void refreshGift().catch(() => {}); }, [!!profile]);
  // astarinus.com/#support (the link at the foot of the Sunday letter) opens Support.
  useEffect(() => {
    if (location.hash !== "#support") return;
    history.replaceState(null, "", location.pathname + location.search);
    setOverlay({ kind: "support", source: "email" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Stripe sends people back to #thank-you after a tip.
  useEffect(() => {
    if (location.hash === "#thank-you") {
      setOverlay({ kind: "thanks" });
      history.replaceState(null, "", location.pathname + location.search);
      void waitForGift().catch(() => {}); // lights the heart once Stripe has told us
    }
  }, []);
  const reducedMotion = useReducedMotion();
  // The Crescendo: the full bloom ripple plays once per day, on the first open
  // after a new star is born (or when the day turns while the app is open).
  const todayISO = toISO(today);
  const readingPlan = planStatus(planNow, todayISO);
  const [rippleDay] = useState(() => readBloomDay());
  const rippleToday = !!profile && rippleDay !== todayISO && !reducedMotion;
  const readToday = journeyState.days.includes(todayISO);
  const landed = landedOn === todayISO || flownToday(todayISO);
  /** Today has a chapter, but its star hasn't flown home yet (it does on the next quiet moment on Home). */
  const flightDue = !!profile && readToday && !landed;
  useEffect(() => { if (profile) writeBloomDay(todayISO); }, [todayISO, profile]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const dayRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [viewport, setViewport] = useState(() => ({ top: 64, bottom: window.innerHeight * 0.6 }));
  const [frameBottom, setFrameBottom] = useState(() => window.innerHeight * 0.75);
  const [frameTop, setFrameTop] = useState(64);
  useEffect(() => {
    // offsetTop gives where a card or panel *ends up*, ignoring its slide-in
    // animation, so the stars glide straight to their new centre.
    const measure = () => {
      const h = window.innerHeight;
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
      const sheet = sheetRef.current;
      const edge = dialog && dialog.offsetTop > 140 ? dialog.offsetTop + 10 : sheet?.offsetTop;
      const bottom = edge && edge > 140 ? edge - 8 : h * 0.62;
      // The stars sit between the day count at the top and the card below.
      // The cluster may glow a little behind the day count's lower edge.
      const dayBottom = dayRef.current ? dayRef.current.getBoundingClientRect().bottom - 4 : 64;
      const top = expanded || dialog ? 64 : Math.max(56, Math.min(dayBottom, h * 0.24));
      setViewport((v) => (Math.abs(v.bottom - bottom) < 2 && Math.abs(v.top - top) < 2 ? v : { top, bottom }));
      // The zoom distance follows only the resting home layout (compact card),
      // so opening the sheet or a panel never re-zooms the whole cluster.
      if (!overlay && !expanded && sheet && sheet.offsetTop > 140) {
        const restBottom = sheet.offsetTop - 8;
        setFrameBottom((b) => (Math.abs(b - restBottom) < 2 ? b : restBottom));
        setFrameTop((t) => (Math.abs(t - top) < 2 ? t : top));
      }
    };
    measure();
    const late = setTimeout(measure, 650); // panel content may still be loading
    const ro = new ResizeObserver(measure);
    if (sheetRef.current) ro.observe(sheetRef.current);
    const dialog = document.querySelector('[role="dialog"]');
    if (dialog) ro.observe(dialog);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(late); ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [overlay, expanded, tab, !!daySheet, !!dayEdit, !!wordDay, wordCal]);

  const updateProfile = (p: UserProfile) => {
    // A corrected birth date reaches everyone you share it with.
    if (profile && p.birthDate !== profile.birthDate) void updateMySharedBirth(p.birthDate).catch(() => {});
    setProfile(p); saveProfile(p);
    // The server's copy is what milestone emails are based on, and what other devices pick up.
    if (p.email) {
      try { localStorage.setItem(UNSAVED_KEY, "1"); } catch { /* ignore */ }
      void saveCloudProfile(p).then(() => { try { localStorage.removeItem(UNSAVED_KEY); } catch { /* ignore */ } }, () => {});
    }
  };
  // Signed in with an email: the account holds the name and birth date. On opening (and coming
  // back to the app), take the account's copy, so a change made on another device or in Safari
  // shows here too. A change from here that hasn't reached the account yet is sent first.
  const profileRef = useRef(profile);
  profileRef.current = profile;
  useEffect(() => {
    if (!profile?.email || !accountsAvailable()) return;
    let busy = false;
    const sync = async () => {
      const cur = profileRef.current;
      if (busy || !cur?.email || document.hidden) return;
      busy = true;
      try {
        let unsaved = false;
        try { unsaved = localStorage.getItem(UNSAVED_KEY) === "1"; } catch { /* ignore */ }
        if (unsaved) { await saveCloudProfile(cur); try { localStorage.removeItem(UNSAVED_KEY); } catch { /* ignore */ } }
        else {
          const cp = await loadCloudProfile();
          const now = profileRef.current;
          if (cp && now?.email && (cp.name !== now.name || cp.birth_date !== now.birthDate)) {
            const next = { ...now, name: cp.name, birthDate: cp.birth_date };
            setProfile(next); saveProfile(next);
            flash("Updated from your account.");
          }
        }
        // Anything a guest account on this phone made, now carried to the email account.
        await finishMove();
        await refreshGift().catch(() => null);
        // Then the Circle and the Bible.
        await syncBackup({ circle: circleRef.current, setCircle: replaceCircle });
      } catch { /* offline: try next time */ }
      finally { busy = false; }
    };
    void sync();
    // Coming back: take what changed elsewhere. Leaving: save this device's latest reading and marks.
    const onVisibility = () => { if (document.hidden) backupNow(); else void sync(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.email]);
  // A first name is needed (for cards and blessings); email is optional and offered later ("Keep your stars safe").
  const needsAccount = !!profile && accountsAvailable() && !profile.name;
  // Opening the app keeps the "we miss you" email away.
  useEffect(() => {
    if (!profile?.email) return;
    void markSeen().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.email]);
  // A Circle change on this device: kept here, and (with an email) sent to the account backup shortly after.
  const backupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The app shows an email but lost its sign-in to it: ask to confirm (once per opening).
  const [confirmAcct, setConfirmAcct] = useState(false);
  useEffect(() => {
    if (!profile?.email || !accountsAvailable()) return;
    void signedOutOfEmail(profile.email).then((out) => { if (out) setConfirmAcct(true); }, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.email]);
  const circleRef = useRef<CircleMember[]>(circle);
  circleRef.current = circle;
  const replaceCircle = (c: CircleMember[]) => { circleRef.current = c; setCircle(c); saveCircle(c); };
  const backupNow = () => { if (profileRef.current?.email) void syncBackup({ circle: circleRef.current, setCircle: replaceCircle }).catch(() => {}); };
  const updateCircle = (c: CircleMember[]) => {
    replaceCircle(c);
    try { localStorage.setItem(CIRCLE_AT_KEY, String(Date.now())); } catch { /* ignore */ }
    if (backupTimer.current) clearTimeout(backupTimer.current);
    backupTimer.current = setTimeout(backupNow, 1500);
  };

  // --- Derived life data --------------------------------------------------
  const birth = profile ? parseISODate(profile.birthDate) : null;
  const inclusive = profile?.inclusiveCount ?? false;
  // Keep the day-before reminder schedule current (only when reminders are on; skipped if unchanged).
  const ownReminders = () => dayReminderItems(myDays, localToday());
  useEffect(() => { void syncReminders(circle, inclusive, false, ownReminders()).catch(() => {}); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [circle, inclusive, myDays]);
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
  // Days that matter, as star indices: upcoming ones wait in the void, past ones are memory stars.
  const dayIdx = (d: MyDay) => (birth ? diffDays(birth, parseISODate(d.date)!) : -1);
  const todayDay = todaysDay(myDays, today);
  const nextDay = upcoming(myDays, today)[0];
  /** Every day ahead for the Home pill's list: today's first, then soonest first. */
  const aheadDays = todayDay ? [todayDay, ...upcoming(myDays, today).filter((d) => d.id !== todayDay.id)] : upcoming(myDays, today);
  const personalIndices = useMemo(() => upcoming(myDays, today).map(dayIdx).filter((i) => i > todayIndex && i < total),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [myDays, todayISO, profile?.birthDate, total]);
  // Days in the Word: gold, twinkling stars.
  const wordIndices = useMemo(() => (birth ? journeyState.days.map((iso) => { const d = parseISODate(iso); return d ? diffDays(birth, d) : -1; }).filter((i) => i >= 0 && i < todayIndex) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [journeyState.days, profile?.birthDate, todayIndex]);
  const memoryIndices = useMemo(() => memories(myDays, today).map(dayIdx).filter((i) => i >= 0 && i < todayIndex),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [myDays, todayISO, profile?.birthDate]);
  useEffect(() => {
    if (!milestoneToday) return;
    const t = setTimeout(() => offerSupport("milestone_day"), 9000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [milestoneToday?.dayNumber]);
  const nextMajor = birth ? nextMilestone(milestones, dayNumber, ["major", "round"]) : undefined;
  const nextDetail = nextMajor && birth ? detail(nextMajor, birth, today, inclusive) : undefined;
  // Today's verse: a pastor's scheduled pick (approved by the admin) for everyone,
  // except on someone's milestone day, which keeps its milestone verse.
  const published = usePublished(todayISO);
  const [pickedVerse, setPickedVerse] = useState<{ ref: string; text: string; translation: string; credit: string | null } | null>(null);
  useEffect(() => {
    const vp = published.versePick;
    setPickedVerse(null);
    if (!vp) return;
    let alive = true;
    loadVerseText(vp.ref, vp.translation).then((text) => {
      if (alive && text) setPickedVerse({ ref: vp.ref, text, translation: vp.translation.toUpperCase(), credit: vp.credit });
    }).catch(() => {});
    return () => { alive = false; };
  }, [published.versePick?.ref, published.versePick?.translation]);
  // Christmas Day: Luke 2:11, unless it's a milestone or a day that matters to this person.
  const christmas = christmasOn(today);
  const christmasVerse = christmas && !milestoneToday && !todayDay;
  const usePick = !!pickedVerse && !milestoneToday && !todayDay && !christmasVerse;
  // On a day that matters, its own verse; on a milestone day, the milestone's; otherwise a pastor's pick or the day's verse.
  const verse = todayDay ? { ...verseForDay(todayDay.name), tags: [] } : christmasVerse ? { ...CHRISTMAS_VERSE, tags: [] } : usePick ? { ref: pickedVerse!.ref, text: pickedVerse!.text, tags: [] } : scriptureForDay(dayNumber, age.years, milestoneToday);
  const verseTranslation = usePick ? pickedVerse!.translation : "KJV";
  const verseCredit = usePick ? pickedVerse!.credit : null;

  // --- Morning verse: the next two weeks of notifications, written here (only this phone knows the birth date).
  const showCount = profile?.showDayCount !== false;
  const morningLines = (): MorningLine[] => {
    if (!birth) return [];
    return Array.from({ length: 14 }, (_, i) => {
      const date = addDays(today, i), n = dayNumber + i;
      const ms = details.find((m) => m.daysRemaining === i);
      const own = myDays.find((d) => d.date === toISO(date));
      const xmas = isChristmasDay(date) && !own && !ms;
      const v = i === 0 ? verse : own ? verseForDay(own.name) : xmas ? { ...CHRISTMAS_VERSE, tags: [] } : scriptureForDay(n, ageOn(birth, date).years, ms);
      const title = own ? `Today: ${own.name} ✦` : xmas ? "Merry Christmas ✦" : showCount ? `Day ${fmt(n)} ✦${ms ? ` ${ms.title}` : ""}` : ms ? "A milestone day of grace ✦" : "Today's verse ✦";
      const text = v.text.length > 170 ? v.text.slice(0, 168).replace(/\s\S*$/, "") + "…" : v.text;
      return { date: toISO(date), title, body: `“${text}” ${v.ref}` };
    });
  };
  useEffect(() => { if (profile) void syncMorning(morningLines()).catch(() => {}); /* once a day; skipped if already sent */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile, todayISO, showCount, myDays]);

  // --- Notification prompts: one at a time, at the right moment, never more than one a day.
  const [notify, setNotify] = useState<NotifyPromptKind | null>(null);
  const [keepSafe, setKeepSafe] = useState<KeepReason | null>(null);
  // Add to Home Screen: the Home invitation, the steps sheet, and the email step before it on iPhone.
  const installRouteNow = useInstallRoute();
  const [installInvite, setInstallInvite] = useState(false);
  const [installSheet, setInstallSheet] = useState(false);
  const [installKeep, setInstallKeep] = useState(false);
  const [installSkipEmail, setInstallSkipEmail] = useState(false);
  const startInstall = async (where: "home" | "profile") => {
    track("install_tapped", { where, route: installRouteNow, device: installDevice() });
    setInstallInvite(false);
    if (where === "home") inviteDone();
    if (installRouteNow === "native") {
      const r = await promptInstall();
      if (r === "accepted") flash(`${APP_NAME} is on its way to your Home Screen ✦`);
      if (r !== "unavailable") return;
    }
    setInstallSheet(true);
  };
  const [sharePrev, setSharePrev] = useState<{ m: MilestoneDetail; who: { name: string; self: boolean } } | null>(null);
  const showPrompt = (p: NotifyPromptKind) => { markShown(); setNotify(p); };
  /** Right after someone is added to the Circle: offer reminders (on iPhone, the Home Screen guide first). */
  const offerReminders = async (name: string) => {
    const s = await pushStatus().catch(() => "unavailable" as const);
    if (s === "off" && canPrompt("reminders")) showPrompt({ kind: "reminders", name });
    else if (s === "install-first" && canPrompt("install")) { setAfterInstall("reminders"); showPrompt({ kind: "install", after: "reminders" }); }
  };
  // Announcements the user hasn't dismissed.
  const [dismissed, setDismissed] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("chronos-grace:dismissed") ?? "[]"); } catch { return []; } });
  const announcement = published.announcements.find((a) => !dismissed.includes(a.id));
  const dismiss = (id: string) => {
    const next = [...dismissed, id].slice(-50);
    setDismissed(next);
    try { localStorage.setItem("chronos-grace:dismissed", JSON.stringify(next)); } catch { /* ignore */ }
  };
  // The next round thousand and the next 5,000-day mark shine as distant guiding stars.
  const guideIndices = useMemo(() => {
    if (!birth) return [];
    const picks = [nextMilestone(milestones, dayNumber, ["major", "round"]), ...milestones.filter((m) => m.kind === "major" && m.dayNumber > dayNumber).slice(0, 1)];
    return [...new Set(picks.filter(Boolean).map((m) => m!.dayNumber - (inclusive ? 1 : 0)))].filter((i) => i < total && !personalIndices.includes(i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [milestones, dayNumber, inclusive, total, profile?.birthDate, personalIndices]);

  const selectedIndex = wordDay && birth ? diffDays(birth, parseISODate(wordDay)!) : daySheet ? dayIdx(daySheet) : overlay?.kind === "milestone" ? overlay.m.dayNumber - (inclusive ? 1 : 0) : found ? found.index : -100;
  const searchCtx = useMemo(() => (birth ? { birth, today, inclusive, maxIndex: total - 1 } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile?.birthDate, todayISO, inclusive, total]);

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

  // --- Tap the day number: days → hours → minutes → seconds ---
  const countMode = useCountMode();
  const countShown = useCountText(countMode.mode, birth, shownDay);
  const count = { ...countMode, nextLabel: countMode.modes[(countMode.modes.indexOf(countMode.mode) + 1) % 4] };

  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  // --- Churches you follow (switched on per phone until following opens for everyone) ---
  const churchesOn = followingOn();
  const [churchFeed, setChurchFeed] = useState<FollowedChurch[]>(() => (churchesOn ? cachedFeed() : []));
  const [churchTick, setChurchTick] = useState(0);
  const [churchPost, setChurchPost] = useState<{ church: FollowedChurch; post: FeedPost; about?: boolean } | null>(null);
  const [churchesOpen, setChurchesOpen] = useState(false);
  const [followAsk, setFollowAsk] = useState<ChurchInfo | null>(null);
  const reloadChurches = useCallback(async () => {
    if (!churchesOn) return;
    try { setChurchFeed(await loadFeed()); } catch { /* keep what we had */ }
    setChurchTick((t) => t + 1);
  }, [churchesOn]);
  useEffect(() => {
    if (!churchesOn || !profile) return;
    void reloadChurches();
    const onVis = () => { if (document.visibilityState === "visible") void reloadChurches(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [churchesOn, !!profile, reloadChurches]); // eslint-disable-line react-hooks/exhaustive-deps
  // Arrived from a church's link: once set up, ask to follow it.
  useEffect(() => {
    const slug = churchesOn && profile ? pendingFollow() : null;
    if (!slug) return;
    setPendingFollow(null);
    churchBySlug(slug).then((c) => {
      if (!c) return flash("That church link isn't working. Ask your church for the new one.");
      if (churchFeed.some((f) => f.id === c.id)) return flash(`You already follow ${c.name}`);
      setFollowAsk(c);
    }).catch(() => flash("Couldn't open that church just now. Check your connection."));
  }, [churchesOn, !!profile]); // eslint-disable-line react-hooks/exhaustive-deps
  const todayIso = toISO(today);
  const churchItems = useMemo(() => (churchesOn ? homePosts(churchFeed, todayIso) : []), [churchesOn, churchFeed, todayIso, churchTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const churchWord = churchesOn ? pastorWord(churchFeed) : null;
  // Just arrived from the old address with everything carried across.
  useEffect(() => {
    if (!takeJustMoved()) return;
    markShown(); // the welcome counts as today's one prompt
    setToast("Welcome to astarinus.com. Add it to your Home Screen for the new icon.");
    setTimeout(() => setToast(""), 6000);
  }, []);

  // --- Actions ------------------------------------------------------------
  const openMilestone = useCallback((m: MilestoneDetail) => {
    setOverlay({ kind: "milestone", m });
    scene.current?.focus(m.dayNumber - (inclusive ? 1 : 0), true);
  }, [inclusive]);

  /** Open a day that matters: the camera flies to its star and its sheet opens. */
  const openMyDay = (d: MyDay) => {
    setTab("home"); setOverlay(null); setExpanded(false);
    setDaySheet(d);
    const i = dayIdx(d);
    if (i >= 0) setTimeout(() => scene.current?.focus(i, true), 50);
  };
  const onSelectNode = useCallback((index: number) => {
    const mine = myDays.find((d) => dayIdx(d) === index);
    if (mine) { openMyDay(mine); return; }
    const dn = index + (inclusive ? 1 : 0);
    // A milestone star wins over a Word star on the same day; otherwise a Word star opens its reading.
    if (birth && index < todayIndex && wordIndices.includes(index) && !details.some((d) => d.dayNumber === dn)) {
      setWordDay(toISO(addDays(birth, index)));
      scene.current?.focus(index, true);
      return;
    }
    if (index === todayIndex) {
      const m = milestoneToday ?? { dayNumber: dn, kind: "round" as const, title: "Today", subtitle: "The day you are living now", date: today, age, daysRemaining: 0 };
      openMilestone(m);
      return;
    }
    const m = details.find((d) => d.dayNumber === dn);
    if (m) openMilestone(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inclusive, todayIndex, details, milestoneToday, today, age, openMilestone, myDays, wordIndices]);

  /** Search picked a day: the row becomes a point of light that flies to the star while the camera travels there. */
  const flyToDay = (hit: DayHit, from: DOMRect) => {
    setSearchOpen(false);
    setFound(null);
    setFlyer({ from, key: Date.now() });
    scene.current?.focus(hit.index, true);
    setTimeout(() => { setFlyer(null); setFound(hit); setLandedPulse(Date.now()); }, 1150);
  };
  // The sky was dragged or pinched by hand: offer "Show all stars" to put it back.
  const [skyMoved, setSkyMoved] = useState(false);
  const backToToday = () => { setSearchOpen(false); setFound(null); setView("today"); scene.current?.focus(todayIndex, true); };
  const showWholeLife = () => { setSearchOpen(false); setFound(null); setView("lifetime"); scene.current?.focus(todayIndex, false); };
  /** From a found day back out to the whole sky: a gold ring spreads from the star as the camera pulls away. */
  const [outward, setOutward] = useState(0);
  const showAllStars = () => { setOutward(Date.now()); showWholeLife(); };
  // --- Visits to today's star ----------------------------------------------
  // Every ~20 s (18–24 s) the sky flies in to today's star, rests 5 s while the
  // day count glows, and flies back out to all stars. Waits while the sky is
  // touched (and 10 s after), while a blessing plays, while parked on a star,
  // while anything is open, and never runs with Reduce Motion on.
  const [visiting, setVisiting] = useState(false);
  const lastTouch = useRef(0);
  useEffect(() => {
    const touch = () => { lastTouch.current = performance.now(); };
    addEventListener("pointerdown", touch, true);
    return () => removeEventListener("pointerdown", touch, true);
  }, []);
  busyRef.current = !profile || needsAccount || justOnboarded || touring || speaking !== "idle" || !!overlay || !!composer || !!notify || !!keepSafe || installInvite || installSheet || installKeep || !!sharePrev
    || !!daySheet || !!dayEdit || !!wordDay || wordCal || daysList || !!flight || wordIntro || flightDue || !!bibleMoment || newYear !== null || countdownSec !== null || searchOpen || aboutOpen || expanded;
  // A quiet moment for the support card: back on the Home sky from another tab, or reopening the app there.
  const prevTab = useRef(tab);
  useEffect(() => {
    const from = prevTab.current; prevTab.current = tab;
    if (tab !== "home" || from === "home") return;
    const t = setTimeout(() => offerSupport(from === "bible" ? "after_bible" : "home_return"), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  useEffect(() => {
    let t: number | undefined;
    // Late enough that any other prompt for today goes first (only one prompt a day).
    const onShow = () => { clearTimeout(t); if (!document.hidden && tab === "home") t = window.setTimeout(() => offerSupport("reopen"), 6000); };
    onShow();
    document.addEventListener("visibilitychange", onShow);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", onShow); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const canVisit = !!profile && tab === "home" && !daySheet && !dayEdit && !wordDay && !wordCal && !daysList && !flight && !wordIntro && !flightDue && !bibleMoment && !newYear && countdownSec === null && !found && view === "lifetime" && !searchOpen && !aboutOpen && !overlay && !expanded
    && speaking === "idle" && !reducedMotion && !touring && !justOnboarded && !needsAccount && todayIndex >= 0;
  useEffect(() => {
    if (!canVisit) return;
    let out: number | undefined;
    let back: number | undefined;
    const schedule = (ms: number) => {
      out = window.setTimeout(() => {
        // Someone touched the sky recently, or the app is in the background: try again shortly.
        if (document.hidden || performance.now() - lastTouch.current < 10_000) return schedule(4000);
        setVisiting(true);
        scene.current?.focus(todayIndex, true);
        const started = performance.now();
        // ~1.5 s to fly in, then 5 s resting on today's star.
        back = window.setTimeout(() => {
          setVisiting(false);
          // A touch during the visit means they're exploring: leave the camera where they put it.
          if (lastTouch.current < started) scene.current?.focus(todayIndex, false);
          schedule(18_000 + Math.random() * 6_000);
        }, 6_500);
      }, ms);
    };
    schedule(18_000 + Math.random() * 6_000);
    return () => {
      clearTimeout(out); clearTimeout(back);
      setVisiting((v) => { if (v) scene.current?.focus(todayIndex, false); return false; });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canVisit, todayIndex]);

  const foundMilestone = found ? details.find((d) => d.dayNumber === found.dayNumber) : undefined;
  // Count one "open" per device per day (anonymous), including when the app is brought back the next day.
  useEffect(() => {
    if (!profile) return;
    trackDailyOpen();
    const onShow = () => { if (!document.hidden) trackDailyOpen(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile]);

  // On Home, a few seconds after opening: the morning-verse offer (for people who come back
  // in the mornings), or, once the app is opened from the Home Screen icon, what they wanted.
  useEffect(() => {
    if (!profile) return;
    recordOpen();
    if (tab !== "home" || needsAccount || overlay || justOnboarded || touring || composer || notify || keepSafe || !tourSeen() || onOldAddress()) return;
    const t = setTimeout(async () => {
      const want = afterInstall();
      if (want && isIOS() && isStandalone()) {
        setAfterInstall(undefined);
        if (want === "reminders" && circle.length && (await pushStatus()) === "off") return showPrompt({ kind: "reminders", name: circle[circle.length - 1].name });
        if (want === "morning" && (await morningStatus()).status === "off") return showPrompt({ kind: "morning", mornings: morningsThisWeek(), sample: morningLines()[0] ?? { title: "Today's verse ✦", body: "" } });
      }
      // No email yet, and now there's something worth keeping: someone joined the Circle,
      // a week or a first shooting star in the Word, or a milestone day. Each reason once.
      if (accountsAvailable() && !profile.email && canPrompt("email")) {
        const joined = [...circle].reverse().find((m) => m.invite?.state === "shared");
        const reason: KeepReason | null =
          circle.length > 0 && !emailReasonAsked("circle")
            ? { kind: "circle", name: (joined ?? circle[circle.length - 1]).name, others: circle.length - 1, joined: !!joined }
          : (journeyState.days.length >= 7 || journey.percent >= 10) && !emailReasonAsked("bible")
            ? { kind: "bible", days: journeyState.days.length }
          : milestoneToday && !emailReasonAsked("stars") ? { kind: "stars" } : null;
        if (reason) { markShown(); markEmailReason(reason.kind); setKeepSafe(reason); return; }
      }
      const mornings = morningsThisWeek();
      if (mornings < 3) return;
      const m = await morningStatus().catch(() => ({ status: "unavailable" as const }));
      if (m.status === "off" && canPrompt("morning")) showPrompt({ kind: "morning", mornings, sample: morningLines()[0] ?? { title: "Today's verse ✦", body: "" } });
      else if (m.status === "install-first" && canPrompt("install")) { setAfterInstall("morning"); showPrompt({ kind: "install", after: "morning" }); }
    }, 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile, tab, needsAccount, overlay, justOnboarded, touring, !!composer]);

  // A Bible milestone (10%, 25%, 50%, the New Testament, the whole Bible): celebrated once, on Home, when nothing else is open.
  useEffect(() => {
    if (!profile || tab !== "home" || needsAccount || overlay || justOnboarded || touring || composer || notify || keepSafe || daySheet || dayEdit || wordDay || wordCal || flight || flightDue || wordIntro || bibleMoment || newYear || countdownSec) return;
    const t = setTimeout(() => {
      const m = takeBibleMilestone(journey.percent, journeyState.done, journeyState.startedAt);
      if (m) setBibleMoment(m);
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile, tab, needsAccount, overlay, justOnboarded, touring, !!composer, !!notify, keepSafe, !!daySheet, !!dayEdit, wordDay, wordCal, !!flight, flightDue, wordIntro, !!bibleMoment, journey.percent, newYear, countdownSec]);

  // Add to Home Screen. A finished chapter is a good moment to invite (at the next calm moment on Home).
  useEffect(() => { const f = () => noteInstallMoment(); onChapterFinished.add(f); return () => { onChapterFinished.delete(f); }; }, []);
  // The first open from the Home Screen icon on this device: a one-time thank-you.
  useEffect(() => {
    if (!profile || needsAccount || justOnboarded) return;
    if (firstStandaloneOpen()) { track("install_first_open", { platform: installPlatform() }); setTimeout(() => flash(`${APP_NAME} is on your Home Screen ✦`), 1500); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile, needsAccount, justOnboarded]);
  // The invitation: on a phone, on the third visit or after a chapter or a shooting star; on Home
  // when nothing else is open, never while listening, and never on a day another prompt was shown.
  useEffect(() => {
    if (!profile || tab !== "home" || needsAccount || overlay || justOnboarded || touring || composer || notify || keepSafe || daySheet || dayEdit || wordDay || wordCal || flight || flightDue || wordIntro || bibleMoment || newYear || countdownSec
      || searchOpen || aboutOpen || expanded || sharePrev || speaking !== "idle" || installInvite || installSheet || installKeep) return;
    const t = setTimeout(() => {
      if (!inviteDue() || promptedToday()) return;
      markShown(); setInstallInvite(true); track("install_invite_shown");
    }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile, tab, needsAccount, overlay, justOnboarded, touring, !!composer, !!notify, keepSafe, !!daySheet, !!dayEdit, wordDay, wordCal, !!flight, flightDue, wordIntro, !!bibleMoment, newYear, countdownSec, searchOpen, aboutOpen, expanded, !!sharePrev, speaking, installInvite, installSheet, installKeep]);

  /** "See shooting star": play the star flying home again (a preview when nothing is read yet today). */
  const replay = useRef(false);
  const seeShootingStar = () => {
    setWordCal(false); setWordDay(null); setExpanded(false); setSearchOpen(false); setFound(null);
    if (tab !== "home") goTab("home");
    const fly = (retry: boolean) => {
      const to = scene.current?.screenPos(todayIndex);
      if (to && !reducedMotion) { replay.current = true; setFlight(to); return; }
      if (retry) { scene.current?.focus(todayIndex, false); setTimeout(() => fly(false), 1600); return; }
      replay.current = true; landFlight();
    };
    setTimeout(() => fly(true), 700);
  };
  const replayMilestone = () => {
    const m = lastBibleMilestone(journey.percent, journeyState.done);
    if (!m) return;
    setWordCal(false); setExpanded(false);
    if (tab !== "home") goTab("home");
    setTimeout(() => setBibleMoment(m), 500);
  };

  // The star that flies home: on the first quiet moment on Home after today's first chapter.
  const arrive = () => { if (flightRef.current) { try { navigator.vibrate?.(12); } catch { /* not supported */ } playChime(); } };
  const flightRef = useRef(false);
  flightRef.current = !!flight;
  const landFlight = () => {
    if (replay.current) {
      replay.current = false;
      scene.current?.flare(); arrive();
      if (!readToday) flash("Read a chapter today and this star turns gold.");
      else if (!landed) { markFlown(todayISO); setLandedOn(todayISO); }
      return;
    }
    markFlown(todayISO); setLandedOn(todayISO);
    scene.current?.flare(); arrive();
    if (!wordIntroSeen()) setTimeout(() => setWordIntro(true), 1100);
  };
  useEffect(() => {
    if (!flightDue || tab !== "home" || needsAccount || overlay || justOnboarded || touring || composer || notify || keepSafe || daySheet || dayEdit || wordDay || wordCal || flight || bibleMoment || newYear || countdownSec || searchOpen || aboutOpen || expanded) return;
    const t = setTimeout(() => {
      const to = reducedMotion ? null : scene.current?.screenPos(todayIndex);
      if (to) setFlight(to); else landFlight();
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightDue, tab, needsAccount, overlay, justOnboarded, touring, !!composer, !!notify, keepSafe, !!daySheet, !!dayEdit, wordDay, wordCal, !!flight, !!bibleMoment, newYear, countdownSec, searchOpen, aboutOpen, expanded]);

  // --- New Year ------------------------------------------------------------
  const startNewYear = (year: number, mark = true) => {
    if (mark) markNewYearSeen(year);
    setExpanded(false); setOverlay(null); setFound(null); setSearchOpen(false); setAboutOpen(false);
    setTab("home");
    setNewYear(year);
    setTimeout(() => scene.current?.focus(todayIndex, false), 50);
  };
  // 31 December: hours left in the header, then the last ten seconds counted down, then midnight.
  useEffect(() => {
    if (!profile || !isNewYearsEve(today)) { setEveMs(0); setCountdownSec(null); return; }
    const year = today.y + 1;
    const tick = () => {
      const ms = msToMidnight();
      setEveMs(ms);
      if (ms <= 10_500 && ms > 400) setCountdownSec(Math.max(1, Math.ceil(ms / 1000)));
      else if (ms <= 400 || ms > 23 * 3600_000) {
        setCountdownSec(null);
        if (ms <= 400 && !newYearSeen(year)) startNewYear(year);
      }
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile, todayISO]);
  // 1–7 January: the first time the app is opened (if midnight was missed).
  useEffect(() => {
    if (!profile || !inNewYearWeek(today) || newYearSeen(today.y) || needsAccount || justOnboarded || touring || newYear) return;
    const t = setTimeout(() => startNewYear(today.y), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile, todayISO, needsAccount, justOnboarded, touring]);
  // A preview at any time: astarinus.com/#newyear
  useEffect(() => {
    if (!profile || !WANTS_NEW_YEAR_PREVIEW) return;
    if (location.hash === "#newyear") history.replaceState(null, "", location.pathname + location.search);
    // Once only: not again after starting over.
    const t = setTimeout(() => { WANTS_NEW_YEAR_PREVIEW = false; startNewYear(today.m === 1 ? today.y : today.y + 1, false); }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!profile]);
  const toggleNewYearBlessing = () => {
    if (speaking !== "idle") { stopSpeech.current?.(); return; }
    if (!speechSupported()) return flash("Spoken blessings aren't supported in this browser.");
    setSpeaking("loading");
    stopSpeech.current = speak(newYearBlessingText(), pulse, {
      onStart: (recorded) => { setSpeaking("playing"); track("blessing_played", { recorded }); },
      onEnd: () => { setSpeaking("idle"); stopSpeech.current = null; },
      onUnavailable: () => flash("The blessing couldn't play just now. Check your connection and try again."),
    }, NEW_YEAR_LINES.map((l) => l.text));
  };
  const shareNewYear = async (year: number) => {
    flash("Preparing your card…");
    const blob = await renderVerseCard({ text: NEW_YEAR_VERSE.text, reference: NEW_YEAR_VERSE.ref, translation: "KJV", sceneSnapshot: scene.current?.snapshot() ?? null });
    const r = await shareOrDownload(blob, `✨ Happy New Year! A word for ${year}:\n\n“${NEW_YEAR_VERSE.text}” ${NEW_YEAR_VERSE.ref} (KJV)\n\n${SHARE_SIGNOFF}`, `new-year-${year}.png`);
    if (r !== "cancelled") track("share", { kind: "verse_card" });
    if (r === "downloaded") flash("Card saved. Share it to your Status or Story."); else setToast("");
  };

  // Christmas Day: one button opens the Christmas card page ready to make a card, with their first name filled in.
  const makeChristmasCard = () => {
    const first = (profile?.name ?? "").trim().split(/\s+/)[0] ?? "";
    const url = `/christmas/?make=1${first ? `&name=${encodeURIComponent(first)}` : ""}`;
    if (!window.open(url, "_blank")) location.href = url;
  };
  // Christmas Day: the Bethlehem star rises from the horizon and lands on today's star. Once by itself, on the first
  // quiet moment on Home (after 3 seconds, with the app on screen); it counts as seen only once it has landed.
  // Tapping "Christmas Day" plays it again at any time that day.
  const playChristmasStar = (manual: boolean) => {
    if (flight || !christmas) return;
    if (manual) setXmasReplayed(true);
    const to = reducedMotion ? null : scene.current?.screenPos(todayIndex);
    if (to) { setFlight({ ...to, christmas: true }); return; }
    scene.current?.flare(); if (manual) playChime(); setXmasWords(true); markChristmasSeen(today.y); setXmasSeen(true);
  };
  const christmasLanded = () => {
    scene.current?.flare(); arrive(); setSnow(true); setXmasWords(true);
    markChristmasSeen(today.y); setXmasSeen(true);
  };
  useEffect(() => {
    if (!xmasWords) return;
    const t = setTimeout(() => setXmasWords(false), 3600);
    return () => clearTimeout(t);
  }, [xmasWords]);
  useEffect(() => {
    if (!christmas || xmasSeen || !profile || tab !== "home" || needsAccount || overlay || justOnboarded || touring || composer || notify || keepSafe
      || daySheet || dayEdit || wordDay || wordCal || flight || flightDue || bibleMoment || newYear || countdownSec || searchOpen || aboutOpen || expanded || found) return;
    const t = setTimeout(() => { if (document.visibilityState === "visible") playChristmasStar(false); }, 3000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [christmas, xmasSeen, !!profile, tab, needsAccount, overlay, justOnboarded, touring, !!composer, !!notify, keepSafe, !!daySheet, !!dayEdit, wordDay, wordCal, !!flight, flightDue, !!bibleMoment, newYear, countdownSec, searchOpen, aboutOpen, expanded, !!found]);

  // The welcome tour starts once, on Home, after the first reveal has settled.
  useEffect(() => {
    if (!profile || tab !== "home" || needsAccount || overlay || justOnboarded || tourSeen()) return;
    const t = setTimeout(() => setTouring(true), 1800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.birthDate, tab, needsAccount, overlay, justOnboarded]);
  // Leaving Home lets go of a found day.
  useEffect(() => { if (tab !== "home") { setFound(null); setSearchOpen(false); setAboutOpen(false); } }, [tab]);

  // The ambient sound steps back while a blessing is speaking.
  useEffect(() => { ambient.duck(speaking !== "idle"); }, [speaking]);

  // Songs: a blessing pauses the song and it carries on afterwards; starting a song ends the blessing.
  const song = useSongs();
  const [songSheet, setSongSheet] = useState(false);
  useEffect(() => { void loadSongs(); }, []);
  // A blessing pauses a song or a chapter being read aloud, and they carry on after it.
  useEffect(() => {
    if (speaking === "loading") { interruptSong(); interruptBible(); }
    else if (speaking === "idle") { resumeAfterInterrupt(); if (resumeBible()) ambient.duck(true); } // music stays low under the reading
  }, [speaking]);
  // Starting a song or a chapter ends the blessing.
  useEffect(() => {
    const end = () => { if (stopSpeech.current) { userStoppedBlessing.current = true; stopSpeech.current(); } };
    const a = onSongStart(end), b = onBibleStart(end);
    return () => { a(); b(); };
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("song-mini", !!song.current); }, [song.current]);
  useEffect(() => { if (!song.current) setSongSheet(false); }, [song.current]);

  const toggleBlessing = () => {
    if (speaking !== "idle") { userStoppedBlessing.current = true; stopSpeech.current?.(); return; }
    userStoppedBlessing.current = false;
    if (!speechSupported()) return flash("Spoken blessings aren't supported in this browser.");
    const { text, pieces } = dailyBlessing({ dayNumber, verse, milestoneToday, extra: published.blessingLines });
    setSpeaking("loading");
    // After a gift, the next blessing opens with a spoken thank-you, once.
    const play = (thank: boolean) => {
      let retried = false;
      stopSpeech.current = speak(text, pulse, {
        onStart: (recorded) => { setSpeaking("playing"); track("blessing_played", { recorded }); if (thank) markThanked(); },
        onEnd: () => {
          if (retried) return;
          setSpeaking("idle");
          stopSpeech.current = null;
          // Only after a blessing has been heard to the end, and a moment later, never mid-blessing.
          if (!userStoppedBlessing.current) setTimeout(() => offerSupport("blessing"), 2500);
        },
        onUnavailable: () => {
          // The thank-you couldn't load: play the blessing without it, and thank them next time.
          if (thank) { retried = true; queueMicrotask(() => play(false)); return; }
          userStoppedBlessing.current = true; flash("The blessing couldn't play just now. Check your connection and try again.");
        },
      }, (thank ? [...GIFT_LINES, ...pieces] : pieces).map((p) => p.text));
    };
    play(thanksDue());
  };

  /** The card and message for a day, with or without the day number. */
  const buildShare = async (m: MilestoneDetail, who: { name: string; self: boolean }, showNumber: boolean) => {
    // Today's card carries the verse shown for today; other milestones keep their own.
    const isToday = who.self && m.daysRemaining === 0;
    const v = isToday ? verse : scriptureForMilestone(m);
    const tr = isToday ? verseTranslation : "KJV";
    const occasion = isToday && todayDay ? todayDay.name : undefined;
    const blob = await renderShareCard({ name: who.name, self: who.self, milestone: m, verse: v, translation: tr, birth: birth ?? undefined, showCount: showNumber, sceneSnapshot: who.self ? scene.current?.snapshot() ?? null : null, occasion });
    const text = occasion ? `✨ Today is a gift: ${occasion}. Grateful for every day He's given me.\n\n“${v.text}” — ${v.ref} (${tr})\n\n${SHARE_SIGNOFF}` : shareMessage(who.name, m, v, who.self, tr, showNumber);
    return { blob, text };
  };
  // Your own cards open a preview first (the day number is a choice); others' share straight away.
  const share = async (m: MilestoneDetail, who: { name: string; self: boolean }) => {
    if (who.self) { setSharePrev({ m, who }); return; }
    flash("Preparing your card…");
    const made = await buildShare(m, who, true);
    await sendShare(m, made);
  };
  const sendShare = async (m: MilestoneDetail, made: { blob: Blob; text: string }) => {
    const result = await shareOrDownload(made.blob, made.text, `day-card-${toISO(m.date)}.png`);
    if (result !== "cancelled") track("share", { kind: "day_card" });
    if (result === "downloaded") flash("Card saved. Share it to your Status or Story.");
    else setToast("");
    if (result !== "cancelled") setSharePrev(null);
  };

  const saveMyDay = (d: MyDay, isNew: boolean) => {
    if (isNew && d.date >= todayISO && upcoming(myDays, today).length >= MAX_UPCOMING) { flash("You already have three days ahead."); return; }
    if (myDays.some((x) => x.id !== d.id && x.date === d.date)) { flash("You already have a day that matters on that date."); return; }
    saveDays([...myDays.filter((x) => x.id !== d.id), d]);
    const focus = dayEdit?.focus;
    setDayEdit(null);
    if (daySheet?.id === d.id) setDaySheet(d);
    if (backupTimer.current) clearTimeout(backupTimer.current);
    backupTimer.current = setTimeout(backupNow, 1500);
    flash(isNew ? "Saved. A rose-gold star is waiting in your sky." : "Saved.");
    if (isNew && focus) openMyDay(d);
  };
  const deleteMyDay = (d: MyDay) => {
    saveDays(myDays.filter((x) => x.id !== d.id));
    setDayEdit(null); setDaySheet(null);
    if (backupTimer.current) clearTimeout(backupTimer.current);
    backupTimer.current = setTimeout(backupNow, 1500);
    if (tab === "home") scene.current?.focus(todayIndex, view === "today");
    flash("Removed.");
  };
  /** "Mark this day", from a future day found by search. */
  const markDay = (date: YMD) => {
    if (upcoming(myDays, today).length >= MAX_UPCOMING) { flash("You already have three days ahead. Edit one on the Profile page."); return; }
    setDayEdit({ initialDate: toISO(date), focus: true });
  };

  const todayAsMilestone = (): MilestoneDetail =>
    milestoneToday ?? { dayNumber, kind: "round", title: "A Day of Grace", subtitle: "", date: today, age, daysRemaining: 0 };

  /** Open a passage in the Bible tab (e.g. today's verse). */
  const openInBible = (reference: string) => {
    const ref = parseRef(reference);
    if (!ref) return;
    setBibleNav({ ref, nonce: Date.now() });
    goTab("bible");
  };

  const shareVerse = async (text: string, reference: string, translation: string) => {
    flash("Preparing your card…");
    const blob = await renderVerseCard({ text, reference, translation, sceneSnapshot: scene.current?.snapshot() ?? null });
    const result = await shareOrDownload(blob, `“${text}” ${reference} (${translation})\n\n${SHARE_SIGNOFF}`, `${reference.replace(/[^A-Za-z0-9]+/g, "-")}.png`);
    if (result !== "cancelled") track("share", { kind: "verse_card" });
    if (result === "downloaded") flash("Card saved. Share it to your Status or Story.");
    else setToast("");
  };

  /** Send a verse card to someone in the Circle (or to anyone, via the share sheet). */
  const sendVerse = async (member: CircleMember | null, text: string, reference: string, translation: string) => {
    flash("Preparing your card…");
    const blob = await renderVerseCard({ text, reference, translation, sceneSnapshot: scene.current?.snapshot() ?? null, dedication: member ? `For ${member.name}` : undefined });
    const message = member
      ? `${member.name}, a verse for you today:\n\n“${text}” ${reference} (${translation})\n\nSent with love 🙏\n${SHARE_SIGNOFF}`
      : `“${text}” ${reference} (${translation})\n\n${SHARE_SIGNOFF}`;
    const file = new File([blob], `${reference.replace(/[^A-Za-z0-9]+/g, "-")}.png`, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try { await nav.share({ files: [file], text: message }); setToast(""); track("share", { kind: member ? "sent_to_someone" : "verse_card" }); return; } catch (e) { if ((e as Error).name === "AbortError") { setToast(""); return; } }
    }
    if (member) { setToast(""); track("share", { kind: "sent_to_someone" }); window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener"); return; }
    const result = await shareOrDownload(blob, message, file.name);
    if (result !== "cancelled") track("share", { kind: "verse_card" });
    if (result === "downloaded") flash("Card saved. Share it to your Status or Story.");
  };

  /** Circle blessings open a preview first: the sender can change the card's line and the message. */
  const blessMember = (member: CircleMember, occasion: Occasion) => {
    const pray = `Praying a blessing over you today! 🙏`;
    let v: { text: string; ref: string }, line: string, opening: string, title: string;
    if (occasion.kind === "milestone") {
      const m = occasion.m;
      v = scriptureForMilestone(m);
      line = `${member.name}, Day ${fmt(m.dayNumber)}`;
      opening = `✨ ${member.name}, today you reach Day ${fmt(m.dayNumber)}: ${m.title}!`;
      title = `Milestone blessing for ${member.name}`;
    } else {
      // Friends who shared through an invite: no day number or age, just the occasion and a verse.
      const pool = SCRIPTURES.filter((x) => x.tags.includes("milestone"));
      v = pool[(today.m * 31 + today.d + member.name.length) % pool.length];
      const birthday = occasion.kind === "birthday";
      line = birthday ? `Happy birthday, ${member.name}` : `For ${member.name}, on your milestone day`;
      opening = birthday ? `Happy birthday, ${member.name}! 🎉` : `${member.name}, today is one of your milestone days ✦`;
      title = birthday ? `Birthday blessing for ${member.name}` : `Blessing for ${member.name}`;
    }
    // The suggested verse first, then a few more that suit the day.
    const more = verseChoices(occasion.kind === "birthday" ? "birthday" : "milestone").filter((x) => x.ref !== v.ref);
    setComposer({
      title, line, verses: [v, ...more].slice(0, 4).map((x) => ({ text: x.text, ref: x.ref, translation: "KJV" })), snapshot: scene.current?.snapshot() ?? null,
      message: `${opening}\n\n${pray}`,
    });
  };




  // ------------------------------------------------------------------------
  return (
    <main className="relative h-full w-full overflow-hidden bg-obsidian text-slate-100">
      {/* The star sky: alive on Home; a still, softly blurred backdrop behind the other tabs. */}
      <div className="absolute inset-0 transition-[filter,transform] duration-500 ease-out"
        style={tab === "home" || !profile ? undefined : { filter: "blur(18px) brightness(0.55) saturate(1.1)", transform: "scale(1.08)" }}>
      <Scene
        paused={!!profile && tab !== "home"}
        total={total}
        todayIndex={todayIndex}
        milestones={birth ? milestones : []}
        inclusive={inclusive}
        selectedIndex={selectedIndex}
        guideIndices={guideIndices}
        personalIndices={personalIndices}
        memoryIndices={memoryIndices}
        todaySpecial={!!todayDay}
        todayWord={readToday && landed}
        wordIndices={wordIndices}
        revealDurationMs={justOnboarded ? REVEAL_MS : rippleToday ? 3200 : 0}
        breathing={speaking !== "playing"}
        reducedMotion={reducedMotion}
        pulse={pulse}
        viewport={profile ? viewport : { top: 40, bottom: window.innerHeight * 0.45 }}
        frameBottom={profile ? frameBottom : window.innerHeight * 0.45}
        frameTop={profile ? frameTop : 40}
        handle={scene}
        onSelect={onSelectNode}
        onUserMove={setSkyMoved}
      />
      </div>

      <AnimatePresence>
        {needsAccount && profile && <AccountGate key="gate" profile={profile} onDone={updateProfile} />}
      </AnimatePresence>

      <AnimatePresence>
        {!profile && (
          <Onboarding
            key="onboarding"
            onDone={(p) => {
              setJustOnboarded(true);
              updateProfile(p);
            }}
          />
        )}
      </AnimatePresence>

      {profile && tab === "home" && (
        <>
          {/* Top: mark · day count · view and sound, symmetrical */}
          <motion.header
            className={`pointer-events-none absolute inset-x-0 top-0 z-30 px-4 pt-[max(0.75rem,var(--sat))] ${expanded || newYear ? "invisible [&_*]:!pointer-events-none" : ""}`}
            initial={{ opacity: 0, y: -10 }} animate={{ opacity: expanded || newYear ? 0 : 1, y: 0, transition: { delay: justOnboarded ? 0.6 : 0 } }}
          >
            <div className="grid grid-cols-[2.75rem_1fr_auto] items-start gap-2">
              <div className="pointer-events-auto flex flex-col items-start gap-2">
                <button data-tour="about" onClick={() => { setSearchOpen(false); setAboutOpen(true); }} aria-label={`About ${APP_NAME}`} aria-expanded={aboutOpen}
                  className="glass-soft grid h-11 w-11 place-items-center rounded-full transition active:scale-95"><Mark width={24} height={24} className="opacity-90" /></button>
                <button onClick={() => { setSearchOpen(false); setAboutOpen(false); setOverlay({ kind: "support", source: "home" }); }}
                  aria-label={`Support ${APP_NAME}`} title={`Support ${APP_NAME}`}
                  className="glass-soft grid h-11 w-11 place-items-center rounded-full text-slate-300 transition active:scale-95"><IconHeart width={21} height={21} /></button>
              </div>
              <motion.div ref={dayRef} className="relative pt-1 text-center before:pointer-events-none before:absolute before:left-1/2 before:top-1/2 before:-z-10 before:h-[160%] before:w-[min(18rem,100%)] before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:bg-[radial-gradient(closest-side,rgba(7,9,15,0.6),transparent)]">
                <p className="text-[10px] font-medium uppercase tracking-[0.5em] text-[#E8D5A8]/75">{found ? "Day" : christmas && count.mode === "day" ? (
                  <button type="button" onClick={() => playChristmasStar(true)} aria-label="Christmas Day. Tap to see the Christmas star"
                    className="pointer-events-auto uppercase tracking-[0.5em] text-[#F5D79A]">Christmas Day <span className="tracking-normal text-gold">✦</span></button>
                ) : count.label}</p>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p key={found ? `f${found.dayNumber}` : "today"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}
                    className={`text-[clamp(2.1rem,10.5vw,2.75rem)] font-extralight leading-[1.05] tracking-[0.02em] tabular-nums transition-[color,text-shadow] duration-[1500ms] ${visiting && !found ? "text-[#FFF3D6] [text-shadow:0_0_28px_rgba(245,176,65,0.75),0_0_8px_rgba(255,243,214,0.6)]" : "text-[#F3E3BC] [text-shadow:0_0_24px_rgba(245,176,65,0.25)]"}`}>
                    {found ? fmt(found.dayNumber) : (
                      <button type="button" onClick={count.next} aria-label={`${count.label} ${countShown}. Tap to count in ${count.nextLabel}`}
                        className="pointer-events-auto inline-flex h-[1.05em] items-center justify-center align-bottom">
                        <span className={count.mode === "minutes" ? "text-[0.72em]" : count.mode === "seconds" ? "text-[0.58em]" : undefined}>
                          <RollingNumber text={countShown} />
                        </span>
                      </button>
                    )}
                  </motion.p>
                </AnimatePresence>
                <p className="mt-0.5 text-[11px] text-slate-400">{found ? `${found.when} · ${formatDate(found.date)}` : eveMs > 0
                  ? <>{formatAge(age)} · <span className="text-gold">{eveMs >= 3600_000 ? `${Math.floor(eveMs / 3600_000)}h ${Math.floor((eveMs % 3600_000) / 60_000)}m` : `${Math.ceil(eveMs / 60_000)} min`} until {today.y + 1}</span></>
                  : formatAge(age)}</p>
                {!found && (
                  <div aria-hidden className="mt-1.5 flex justify-center gap-[5px]">
                    {count.modes.map((m) => <i key={m} className={`h-1 w-1 rounded-full transition-colors duration-300 ${m === count.mode ? "bg-gold" : "bg-white/20"}`} />)}
                  </div>
                )}
                {christmas && !found && (
                  <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="pointer-events-auto mt-2 flex justify-center gap-1.5">
                    <button onClick={makeChristmasCard} className="whitespace-nowrap rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11.5px] text-gold">✦ Send a Christmas card</button>
                  </motion.div>
                )}
                {christmas && !found && count.mode === "day" && xmasSeen && !xmasReplayed && !flight && (
                  <motion.button type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => playChristmasStar(true)}
                    className="pointer-events-auto mx-auto mt-1.5 block text-[11px] text-slate-300/80">Tap “Christmas Day” to see the star again</motion.button>
                )}
                {/* Parked on one star (a found day, or today's star), or the sky moved by hand: offer the way back out. */}
                {(found || view === "today" || skyMoved) && (
                  <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="pointer-events-auto mt-2 flex justify-center gap-1.5">
                    {found && foundMilestone && (
                      <button onClick={() => openMilestone(foundMilestone)} className="rounded-full border border-gold/35 bg-gold/10 px-3 py-1 text-[11.5px] text-gold">✦ {foundMilestone.title}</button>
                    )}
                    {found && found.daysAway > 0 && !myDays.some((d) => d.date === toISO(found.date)) && (
                      <button onClick={() => markDay(found.date)} className="rounded-full border border-[#FFBEAA]/40 bg-[#FFAA96]/10 px-3 py-1 text-[11.5px] text-[#FFD3C4]">✦ Mark this day</button>
                    )}
                    <button onClick={showAllStars} className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11.5px] text-slate-300">Show all stars</button>
                  </motion.div>
                )}
              </motion.div>
              <div className="pointer-events-auto flex flex-col items-end gap-2">
                <button data-tour="find" onClick={() => {
                    setAboutOpen(false); setSearchOpen((o) => !o);
                    if (!searchUsed) { setSearchUsed(true); try { localStorage.setItem("daystarius:search-used", "1"); } catch { /* ignore */ } }
                  }} aria-label="Find a day" aria-expanded={searchOpen} title="Find a day"
                  className={`glass-soft ${searchUsed ? "" : "star-pulse"} relative grid h-11 w-11 place-items-center rounded-full transition active:scale-95 ${searchOpen ? "text-gold" : "text-[#E8D5A8]"}`}>
                  <IconViewStar width={20} height={20} />
                </button>
                {sound.available && (
                  <button className="glass-soft grid h-11 w-11 place-items-center rounded-full text-slate-300" aria-label={sound.enabled ? "Turn ambient sound off" : "Turn ambient sound on"} aria-pressed={sound.enabled}
                    onClick={() => sound.setEnabled(!sound.enabled)}>
                    {sound.enabled ? <IconSound width={19} height={19} /> : <IconSoundOff width={19} height={19} />}
                  </button>
                )}
              </div>
            </div>
          </motion.header>

          <AnimatePresence>
            {searchOpen && searchCtx && (
              <DaySearch key="search" ctx={searchCtx} onPick={flyToDay} onToday={backToToday} onWholeLife={showWholeLife} onClose={() => setSearchOpen(false)} />
            )}
            {aboutOpen && <AboutCard key="about" dayNumber={dayNumber} onClose={() => setAboutOpen(false)} />}
          </AnimatePresence>

          {/* The picked result, shrinking into a point of light that settles on its star (screen centre). */}
          <AnimatePresence>
            {flyer && (
              <motion.div key={flyer.key} aria-hidden className="pointer-events-none fixed z-40 border border-gold/60"
                initial={{ left: flyer.from.left, top: flyer.from.top, width: flyer.from.width, height: flyer.from.height, borderRadius: 14, backgroundColor: "rgba(245,176,65,0.22)", opacity: 1 }}
                animate={{ left: window.innerWidth / 2 - 5, top: window.innerHeight / 2 - 5, width: 10, height: 10, borderRadius: 999, backgroundColor: "rgba(255,243,214,1)", boxShadow: "0 0 22px 8px rgba(245,176,65,0.8)" }}
                exit={{ opacity: 0, transition: { duration: 0.3 } }}
                transition={{ duration: 1.1, ease: [0.6, 0, 0.2, 1] }} />
            )}
          </AnimatePresence>
          {outward > 0 && !found && (
            <motion.div key={`out-${outward}`} aria-hidden className="pointer-events-none fixed left-1/2 top-1/2 z-10 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border border-gold/70 shadow-[0_0_30px_rgba(245,176,65,0.35)]"
              initial={{ opacity: 0.9, scale: 0.3 }} animate={{ opacity: 0, scale: 9 }} transition={{ duration: 1.6, ease: [0.2, 0.8, 0.2, 1] }}
              onAnimationComplete={() => setOutward(0)} />
          )}
          {landedPulse > 0 && found && (
            <motion.div key={landedPulse} aria-hidden className="pointer-events-none fixed left-1/2 top-1/2 z-10 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-gold/80"
              initial={{ opacity: 0.9, scale: 0.4 }} animate={{ opacity: 0, scale: 2.6 }} transition={{ duration: 1.6, ease: "easeOut" }} />
          )}

          {/* Bottom: one slim pill (play · today's verse · details) and the Bible line */}
          <motion.section
            ref={sheetRef}
            className={`absolute inset-x-0 bottom-[var(--tabbar)] z-20 mx-auto flex w-full max-w-xl flex-col justify-end px-3 pb-1.5 ${expanded ? "top-[calc(max(0.75rem,var(--sat))+0.25rem)]" : ""}`}
            initial={{ y: 60, opacity: 0 }}
            animate={overlay || newYear ? { y: 40, opacity: 0, transition: { duration: 0.25 } } : { y: 0, opacity: 1, transition: { delay: justOnboarded ? 0.5 : 0, type: "spring", damping: 26 } }}
            style={{ pointerEvents: overlay || newYear ? "none" : "auto" }}
          >
            <AnimatePresence mode="wait" initial={false}>
              {!expanded ? (
                <motion.div key="compact" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.25 }}>
                  {onOldAddress() && (
                    <div className="glass-soft mb-2 rounded-2xl border border-gold/25 px-4 py-3">
                      <span className="block text-[13px] font-semibold leading-snug text-star">{APP_NAME} has a new home: astarinus.com</span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-300">Bring your days, your Circle and your Bible journey with you in one tap.</span>
                      <button onClick={moveNow} className="mt-2 rounded-full bg-gold/15 px-4 py-1.5 text-[13px] font-medium text-gold">Move to astarinus.com</button>
                    </div>
                  )}
                  {churchItems.length > 0 && <ChurchHomeCard items={churchItems} onOpen={(it) => setChurchPost(it)} onChange={() => setChurchTick((t) => t + 1)} />}
                  <AnimatePresence>
                    {announcement && churchItems.length === 0 && (
                      <motion.div key={announcement.id} className="glass-soft mb-2 flex items-start gap-3 rounded-2xl py-3 pl-4 pr-2"
                        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
                        <button className="min-w-0 flex-1 text-left" onClick={() => { if (announcement.ref) openInBible(announcement.ref); }}>
                          <span className="block text-[13px] font-semibold leading-snug text-star">{announcement.title}</span>
                          {announcement.body && <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-300">{announcement.body}</span>}
                          {(announcement.ref || announcement.credit) && (
                            <span className="mt-1 block text-[11px] text-gold/90">
                              {announcement.ref ? `Read ${announcement.ref} ›` : ""}{announcement.ref && announcement.credit ? " · " : ""}{announcement.credit ? <span className="text-slate-500">{announcement.credit}</span> : null}
                            </span>
                          )}
                        </button>
                        <button onClick={() => dismiss(announcement.id)} aria-label="Dismiss" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-white/5">
                          <IconClose width={16} height={16} />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {(todayDay ?? nextDay) && (() => {
                    const d = (todayDay ?? nextDay)!;
                    const n = diffDays(today, parseISODate(d.date)!);
                    const more = aheadDays.length - 1;
                    return (
                      <div className="mb-2 flex justify-center">
                        <button onClick={() => (more > 0 ? setDaysList(true) : openMyDay(d))}
                          aria-label={`${d.name}, ${n === 0 ? "today" : countdown(n)}${more > 0 ? `, and ${more} more. See all your days` : ""}`}
                          className="inline-flex h-[34px] max-w-full items-center gap-2 rounded-full border border-[#FFBEAA]/40 bg-[rgba(40,22,28,0.7)] px-3.5 text-[13px] font-medium text-[#FFD3C4] backdrop-blur">
                          <RoseDot size={8} />
                          <span className="truncate">{n === 0 ? `Today · ${d.name}` : `${d.name} · ${countdown(n)}`}</span>
                          {more > 0 && <span className="-mr-1.5 shrink-0 rounded-full bg-[#FFBEAA]/20 px-2 py-0.5 text-[11.5px] font-semibold text-[#FFE4DA]">+{more}</span>}
                        </button>
                      </div>
                    );
                  })()}
                  <div className="glass-soft flex items-center gap-3 rounded-full py-2 pl-2 pr-2">
                    <button data-tour="play" onClick={toggleBlessing} aria-label={speaking === "idle" ? "Play today's blessing" : "Stop blessing"}
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#F7C266] to-gold text-obsidian shadow-[0_0_22px_rgba(245,176,65,0.35)]">
                      {speaking === "idle" ? <IconPlay width={20} height={20} /> : speaking === "loading" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-obsidian/30 border-t-obsidian" /> : <IconStop width={18} height={18} />}
                    </button>
                    <button onClick={() => setExpanded(true)} className="min-w-0 flex-1 text-left" aria-label="Open today's details">
                      <span className="block truncate text-[10px] font-medium uppercase tracking-[0.2em] text-gold/85">
                        {todayDay ? <span className="text-[#FFC7B5]">✦ Today · {todayDay.name}</span> : milestoneToday ? `✦ ${milestoneToday.title}` : <>Today · {verse.ref}</>}
                      </span>
                      <span className="mt-0.5 block truncate font-serif text-[15.5px] italic leading-snug text-star/90">“{verse.text}”</span>
                    </button>
                    <button onClick={() => setExpanded(true)} aria-label="See details"
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.05] text-[#E8D5A8]">
                      <IconChevronUp width={20} height={20} />
                    </button>
                  </div>
                  {/* Bible journey line */}
                  <button onClick={() => setWordCal(true)} aria-label={readingPlan && !readingPlan.finished ? `Reading plan, day ${readingPlan.day} of ${readingPlan.total}. See your days in the Word` : `Bible journey ${formatPercent(journey.percent)}. See your days in the Word`}
                    className="mx-auto mt-2 flex w-[calc(100%-3rem)] items-center gap-3 text-[10.5px] text-slate-400">
                    <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/10">
                      <span className="block h-full rounded-full bg-gold/80" style={{ width: `${(() => { const p = readingPlan && !readingPlan.finished ? readingPlan.percent : journey.percent; return Math.max(p > 0 ? 1.5 : 0, Math.min(100, p)); })()}%` }} />
                    </span>
                    <span className="shrink-0 tabular-nums">{readingPlan && !readingPlan.finished ? `Day ${readingPlan.day} of ${readingPlan.total}` : `Bible ${formatPercent(journey.percent)}`}{journey.streak > 1 ? ` · ✦ ${journey.streak} days` : ""}</span>
                  </button>
                </motion.div>
              ) : (
                <motion.div key="full" className="glass-soft glass-solid max-h-full min-h-0 overflow-y-auto overscroll-contain rounded-[28px] px-5 pb-5" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.25 }}>
                  {/* Stays pinned at the top while the details scroll. */}
                  <div className="sticky top-0 z-10 -mx-5 mb-1 flex items-center justify-between gap-2 rounded-t-[28px] bg-[#0b101e]/95 px-5 pb-2 pt-3 backdrop-blur">
                    <span className="h-10 w-10" aria-hidden />
                    <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold/80">Today</p>
                    <button onClick={() => setExpanded(false)} aria-label="Close details" className="-mr-2 grid h-10 w-10 place-items-center rounded-full text-slate-300 hover:bg-white/5">
                      <IconClose width={20} height={20} />
                    </button>
                  </div>
                  <div className="mt-2 text-center">
                    <p className="text-[34px] font-extralight leading-none tracking-[0.04em] text-[#E8D5A8] tabular-nums">DAY {fmt(shownDay)}</p>
                    <p className="mt-2 text-[13px] text-slate-400">{formatAge(age)} • {formatDate(today)}</p>
                  </div>
                  {todayDay && (
                    <div className="mt-3 rounded-xl border border-[#FFBEAA]/25 bg-[#FFAA96]/[0.08] px-3 py-2 text-center">
                      <p className="text-[11px] uppercase tracking-[0.3em] text-[#FFC7B5]">Today · {todayDay.name}</p>
                      {todayDay.why && <p className="mt-1 font-serif text-[17px] italic text-[#FFE4DA]">“{todayDay.why}”</p>}
                    </div>
                  )}
                  {milestoneToday && (
                    <p className="mt-3 rounded-xl bg-gold/10 px-3 py-2 text-center text-sm text-gold">✦ Today is {milestoneToday.title}!</p>
                  )}
                  <div className="pt-4"><VerseBlock text={verse.text} refText={verse.ref} translation={verseTranslation} credit={verseCredit} /></div>
                  <button onClick={() => openInBible(verse.ref)} className="mt-2 flex w-full items-center justify-end gap-1 px-1 text-[13px] font-medium text-gold">
                    Read in the Bible <span aria-hidden>›</span>
                  </button>
                  {churchWord && <PastorWord church={churchWord} />}
                  <button onClick={() => goTab("bible")} className="mt-2 flex w-full items-center gap-3 rounded-2xl border border-gold/15 bg-gold/[0.04] px-4 py-2.5 text-left">
                    <span className="min-w-0 flex-1 truncate text-[13px] text-slate-200">
                      Bible <span className="text-gold">{formatPercent(journey.percent)}</span>{journey.streak > 1 ? <span className="text-slate-400"> · ✦ {journey.streak} days</span> : null}
                    </span>
                    <span className="shrink-0 text-[13px] font-medium text-gold">Continue {bookName(readingAt.b)} {readingAt.c} ›</span>
                  </button>
                  {nextDetail && (
                    <button onClick={() => openMilestone(nextDetail)} className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-[#9ff0dc]/20 bg-[#9ff0dc]/[0.05] px-4 py-3 text-left">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#9ff0dc] shadow-[0_0_12px_#9ff0dc]" />
                      <span className="text-[13px] text-slate-200">
                        <span className="font-semibold text-[#9ff0dc]">{fmt(nextDetail.daysRemaining)} days</span> until Day {fmt(nextDetail.dayNumber)} — {formatDate(nextDetail.date, false)}
                      </span>
                    </button>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button onClick={() => setWordCal(true)} className="btn-primary flex items-center justify-center gap-1.5 whitespace-nowrap !px-3 text-[clamp(13.5px,4vw,16px)]">
                      <span aria-hidden className="text-[13px]">✦</span> Days in the Word
                    </button>
                    <button onClick={() => share(todayAsMilestone(), { name: profile.name, self: true })} className="btn-ghost flex items-center justify-center gap-2">
                      <IconShare width={18} height={18} /> Share card
                    </button>
                  </div>
                  <AnchorVerse className="mt-5" />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        </>
      )}

      {profile && tab === "circle" && (
        <CircleView members={circle} inclusive={inclusive} onAdded={(name) => void offerReminders(name)} onChange={updateCircle} onBless={blessMember} dayNumber={dayNumber} inviterName={profile.name} myBirthDate={profile.birthDate} flash={flash} />
      )}
      {profile && tab === "songs" && <SongsView dayNumber={dayNumber} onRead={openInBible} flash={flash} />}
      {profile && tab === "you" && (
        <SettingsView key={`${profile.name}|${profile.birthDate}`} profile={profile} onSave={updateProfile} onConfirmAccount={() => setConfirmAcct(true)}
          onReset={() => { clearProfile(); updateCircle([]); void eraseThisDevice(); }}
          onSupport={() => setOverlay({ kind: "support", source: "settings" })}
          church={churchesOn ? <ChurchProfileCard feed={churchFeed} today={todayIso} onOpen={() => setChurchesOpen(true)} /> : undefined}
          onSecretTaps={() => void testSupportAsk()}
          onMilestones={() => setOverlay({ kind: "list" })}
          dayNumber={dayNumber}
          onOpenBible={() => goTab("bible")}
          onWordDays={() => setWordCal(true)}
          onInstall={installRouteNow === "installed" ? undefined : () => void startInstall("profile")}
          onTour={() => { setTab("home"); setOverlay(null); setTimeout(() => setTouring(true), 500); }}
          morningLines={morningLines} flash={flash}
          newYear={inNewYearWeek(today) ? () => startNewYear(today.y) : undefined}
          myDays={birth && <MyDaysCard days={myDays} birth={birth} today={today} inclusive={inclusive} onOpen={openMyDay} onAdd={() => setDayEdit({})} />} />
      )}
      {profile && bibleVisited && (
        <BibleView active={tab === "bible"} nav={bibleNav} onHome={() => goTab("home")} onPlan={(setup) => { setPlanSetup(setup && !planNow); setWordCal(true); }} onShareImage={shareVerse} onSendVerse={sendVerse} flash={flash} dayNumber={dayNumber} circle={circle} />
      )}
      {profile && <MiniPlayer onOpen={() => setSongSheet(true)} />}
      {profile && <SongSheet open={songSheet} onClose={() => setSongSheet(false)} onRead={openInBible} flash={flash} />}
      {profile && <TabBar tab={tab} onChange={goTab} bibleGlow={streakGlow(streak(journeyState.days))} />}
      <AnimatePresence>
        {touring && tab === "home" && <SpotlightTour key="tour" onEnd={() => setTouring(false)} />}
      </AnimatePresence>

      <AnimatePresence>
        {confirmAcct && profile && !needsAccount && (
          <ConfirmAccount key="confirm" profile={profile} onLater={() => setConfirmAcct(false)}
            onDone={async (p) => {
              updateProfile(p);
              await syncBackup({ circle: circleRef.current, setCircle: replaceCircle }).catch(() => {});
              setConfirmAcct(false);
              flash("You're signed in. Everything is together again.");
              setTimeout(() => location.reload(), 1600); // fetch the Circle afresh under the account
            }} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {sharePrev && (
          <SharePreview key="sharep" everyday={sharePrev.m.daysRemaining === 0 && !milestoneToday}
            build={(on) => buildShare(sharePrev.m, sharePrev.who, on)} onShare={(made) => sendShare(sharePrev.m, made)} onClose={() => setSharePrev(null)} />
        )}
        {installInvite && (
          <InstallInvite key="install-invite" appName={APP_NAME} icon="./icon-192.png" route={installRouteNow}
            onInstall={() => void startInstall("home")}
            onLater={() => { inviteNotNow(); setInstallInvite(false); }} />
        )}
        {installSheet && (
          <InstallSheet key="install-sheet" appName={APP_NAME} icon="./icon-192.png" route={installRouteNow} onClose={() => setInstallSheet(false)}
            first={profile && accountsAvailable() && (installRouteNow === "ios" || installRouteNow === "dock") ? (
              profile.email ? (
                <p className="mb-2 rounded-2xl border border-gold/25 bg-gold/[0.06] px-4 py-3 text-[13.5px] leading-relaxed text-slate-200">
                  On {freshWhere()} the new icon starts fresh. Sign in there with <span className="text-gold">{profile.email}</span> and your sky, Circle and Bible journey come with you.
                </p>
              ) : !installSkipEmail ? (
                <div className="mb-2 rounded-2xl border border-gold/30 bg-gold/[0.07] px-4 py-3.5">
                  <p className="text-[10.5px] uppercase tracking-[0.2em] text-gold/90">First · keep your stars safe</p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-slate-200">On {freshWhere()} the new icon starts fresh. With your email, your sky, Circle and Bible journey come with you.</p>
                  <button onClick={() => setInstallKeep(true)} className="btn-primary mt-3 w-full !py-2.5">Add my email</button>
                  <button onClick={() => setInstallSkipEmail(true)} className="mt-1 w-full py-2 text-[12.5px] text-slate-400">Skip: I'll start fresh on the new icon</button>
                </div>
              ) : null
            ) : undefined} />
        )}
        {installKeep && profile && (
          <KeepSafePrompt key="install-keep" profile={profile} reason={{ kind: "home" }} laterLabel="Back"
            onLater={() => setInstallKeep(false)}
            onDone={(p) => { finishPrompt("email"); setInstallKeep(false); updateProfile(p); flash("Your stars are safe. Sign in with this email on the new icon."); }} />
        )}
        {keepSafe && profile && (
          <KeepSafePrompt key="keep" profile={profile} reason={keepSafe}
            onLater={() => { snooze("email"); setKeepSafe(null); }}
            onDone={(p) => { finishPrompt("email"); setKeepSafe(null); updateProfile(p); flash(keepSafe.kind === "circle" ? "Your Circle is safe. Use this email on a new phone." : "Your stars are safe. Use this email on a new phone."); }} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {notify && (
          <NotifyPrompt key="notify" prompt={notify}
            onLater={() => { snooze(notify.kind); setNotify(null); }}
            onYes={async (time) => {
              const p = notify;
              if (p.kind === "install") { setNotify(null); return; }
              try {
                const s = p.kind === "reminders" ? await enableReminders(circle, inclusive, ownReminders()) : await enableMorning(time ?? "07:00", morningLines());
                setNotify(null);
                if (s === "on") { finishPrompt(p.kind); flash(p.kind === "reminders" ? "Reminders are on. We'll tell you the evening before." : `Your verse will arrive each morning.`); }
                else if (s === "denied") { finishPrompt(p.kind); flash("Notifications are blocked. You can allow them in your phone's settings."); }
                else snooze(p.kind);
              } catch { setNotify(null); flash("Couldn't turn that on. Please try again online."); }
            }} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {countdownSec !== null && !newYear && <NewYearCountdown key="cd" seconds={countdownSec} year={today.y + 1} />}
        {newYear && birth && (
          <NewYearMoment key={`ny-${newYear}`} year={newYear} dayNumber={dayNumber + (isNewYearsEve(today) && msToMidnight() < 60_000 ? 1 : 0)} reducedMotion={reducedMotion} speaking={speaking}
            lastYearCount={(() => { const r = lastYearRange(birth, newYear); return Math.max(0, Math.min(r.to, todayIndex) - r.from + 1); })()}
            onSweep={(ms) => { const r = lastYearRange(birth, newYear); if (r.count > 0) scene.current?.sweep(r.from, Math.min(r.to, todayIndex), ms); }}
            onBlessing={toggleNewYearBlessing}
            onShare={() => void shareNewYear(newYear)}
            onStartPlan={readingPlan ? undefined : () => { if (speaking !== "idle") stopSpeech.current?.(); setNewYear(null); setPlanSetup(true); setWordCal(true); }}
            onClose={() => { if (speaking !== "idle") stopSpeech.current?.(); setNewYear(null); }} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {wordDay && birth && (
          <WordDaySheet key={`wd-${wordDay}`} iso={wordDay} dayNumber={daysLived(birth, parseISODate(wordDay)!, inclusive)} readings={chaptersOnDay(journeyState.done, wordDay)}
            onClose={() => { setWordDay(null); scene.current?.focus(todayIndex, view === "today"); }}
            onContinue={() => { setWordDay(null); goTab("bible"); }} />
        )}
        {wordCal && (
          <WordCalendar key="wcal" startSetup={planSetup} days={journeyState.days} todayIso={todayISO} chapters={journey.chapters} percent={journey.percent}
            streak={journey.streak} next={nextBibleMilestone(journey.percent, journeyState.done)}
            reached={(() => { const m = lastBibleMilestone(journey.percent, journeyState.done); return m ? ({ p10: "10%", p25: "25%", p50: "50%", nt: "New Testament", all: "whole Bible" } as Record<string, string>)[m.key] : null; })()}
            onSeeStar={seeShootingStar} onReplay={replayMilestone}
            onClose={() => { setWordCal(false); setPlanSetup(false); }}
            onContinue={() => { setWordCal(false); goTab("bible"); }}
            onReadPlan={(b, c) => { setWordCal(false); setPlanSetup(false); setBibleNav({ ref: { b, c }, nonce: Date.now() }); goTab("bible"); }}
            onPick={(iso) => {
              setWordCal(false); setWordDay(iso);
              const d = birth && parseISODate(iso);
              if (d) scene.current?.focus(diffDays(birth, d), true);
            }} />
        )}
        {daysList && birth && (
          <MyDaysList key="dlist" days={aheadDays} birth={birth} today={today} inclusive={inclusive}
            onClose={() => setDaysList(false)} onOpen={(d) => { setDaysList(false); openMyDay(d); }} />
        )}
        {wordIntro && (
          <WordIntro key="wintro" onClose={() => { markWordIntroSeen(); setWordIntro(false); }}
            onSee={() => { markWordIntroSeen(); setWordIntro(false); setWordCal(true); }} />
        )}
        {flight && !flight.christmas && <StarFlight key="flight" to={flight} onLand={landFlight} onDone={() => { setFlight(null); noteInstallMoment(); }} />}
        {flight?.christmas && (
          <motion.div key="xmas-dim" aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 1.2 } }} transition={{ duration: 0.8 }}
            className="pointer-events-none fixed inset-0 z-20 bg-[#05070d]/35" />
        )}
        {flight?.christmas && (
          <ArcStar key="xmas" from={{ x: window.innerWidth * 0.92, y: window.innerHeight * 0.86 }} to={flight} bow={0.38} ms={4600} ring bethlehem
            onArrive={christmasLanded} onDone={() => setFlight(null)} />
        )}
        {xmasWords && (
          <motion.div key="xmas-words" aria-live="polite" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 1 } }} transition={{ duration: 0.9 }}
            className="pointer-events-none fixed inset-x-0 top-[44%] z-30 text-center">
            <p className="font-serif text-[clamp(2.2rem,11vw,3rem)] font-light text-[#FFF3D6] [text-shadow:0_2px_22px_rgba(0,0,0,0.7)]">Merry Christmas</p>
            <p className="mt-2 text-[10.5px] font-medium uppercase tracking-[0.3em] text-gold/90 [text-shadow:0_1px_10px_rgba(0,0,0,0.8)]">Luke 2:11</p>
          </motion.div>
        )}
        {snow && <GoldSnow key="snow" onDone={() => setSnow(false)} />}
        {bibleMoment && (
          <BibleMomentView key={`bm-${bibleMoment.key}`} moment={bibleMoment} percent={journey.percent} chapters={journey.chapters} reducedMotion={reducedMotion}
            onClose={() => { setBibleMoment(null); noteInstallMoment(); }}
            onShare={async () => {
              const m = bibleMoment;
              flash("Preparing your card…");
              const blob = await renderVerseCard({ text: m.text, reference: m.ref, translation: "KJV", sceneSnapshot: scene.current?.snapshot() ?? null });
              const r = await shareOrDownload(blob, `✨ ${m.title}: I've now read ${formatPercent(journey.percent)} of the Bible with ${APP_NAME}.\n\n“${m.text}” ${m.ref} (KJV)\n\n${SHARE_SIGNOFF}`, "bible-journey.png");
              if (r !== "cancelled") track("share", { kind: "bible_milestone" });
              if (r === "downloaded") flash("Card saved. Share it to your Status or Story."); else setToast("");
            }} />
        )}
        {daySheet && birth && !dayEdit && (
          <MyDaySheet key={`ds-${daySheet.id}`} day={daySheet} birth={birth} today={today} inclusive={inclusive}
            onClose={() => { setDaySheet(null); scene.current?.focus(todayIndex, view === "today"); }}
            onEdit={() => setDayEdit({ day: daySheet })}
            onDelete={() => deleteMyDay(daySheet)}
            onShare={() => share(todayAsMilestone(), { name: profile!.name, self: true })} />
        )}
        {dayEdit && birth && (
          <MyDayEditor key="de" day={dayEdit.day} initialDate={dayEdit.initialDate} birth={birth} today={today} inclusive={inclusive}
            onClose={() => setDayEdit(null)} onSave={saveMyDay} onDelete={deleteMyDay} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {composer && (
          <BlessingComposer key="compose" title={composer.title} initialLine={composer.line} initialMessage={composer.message} verses={composer.verses} signer={profile?.name ?? ""} snapshot={composer.snapshot}
            onClose={() => setComposer(null)} onSent={() => { track("share", { kind: "sent_to_someone" }); noteBlessingSent(); setComposer(null); }} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {overlay?.kind === "milestone" && profile && (
          <MilestoneCard key="m" m={overlay.m} isToday={overlay.m.daysRemaining === 0} ownerName={profile.name}
            onClose={() => { setOverlay(null); if (found) scene.current?.focus(found.index, true); else scene.current?.focus(todayIndex, view === "today"); }}
            onShare={() => share(overlay.m, { name: profile.name, self: true })} />
        )}
        {overlay?.kind === "list" && <MilestoneList key="l" items={details} onPick={(m) => { setTab("home"); openMilestone(m); }} onClose={() => setOverlay(null)} />}
        {overlay?.kind === "support" && <SupportView key="sup" source={overlay.source} onClose={() => setOverlay(null)} />}
        {churchesOpen && !churchPost && !followAsk && (
          <ChurchesPanel key="churches" feed={churchFeed} today={todayIso} onChange={reloadChurches} onClose={() => setChurchesOpen(false)} flash={flash}
            onOpenPost={(church, post) => setChurchPost({ church, post })} onFollowFound={(c) => setFollowAsk(c)} />
        )}
        {churchPost && (
          <ChurchPostSheet key={`cp-${churchPost.post.id}`} church={churchPost.church} post={churchPost.post} flash={flash}
            onChange={() => { setChurchTick((t) => t + 1); void reloadChurches(); }}
            onRead={(ref) => { setChurchPost(null); setChurchesOpen(false); setExpanded(false); openInBible(ref); }}
            onAbout={() => { setChurchPost(null); setChurchesOpen(true); }}
            onClose={() => { setChurchPost(null); setChurchTick((t) => t + 1); }} />
        )}
        {followAsk && (
          <FollowSheet key={`fa-${followAsk.id}`} church={followAsk} count={churchFeed.length} flash={flash}
            onDone={() => { setFollowAsk(null); setChurchesOpen(false); void reloadChurches(); }} onClose={() => setFollowAsk(null)} />
        )}
        {overlay?.kind === "thanks" && <ThankYouView key="thx" profile={profile} onEmail={(p) => { finishPrompt("email"); updateProfile(p); }} onClose={() => setOverlay(null)} />}
        {overlay?.kind === "ask" && (
          <SupportAsk key="ask" line={overlay.line} hasAccount={!accountsAvailable() || !!profile?.email}
            onLater={() => { if (!overlay.test) { track("tip_prompt_dismissed", { source: overlay.source }); markNotNow(); } setOverlay(null); }}
            onGive={() => { if (!overlay.test) { track("tip_prompt_accepted", { source: overlay.source }); markAccepted(); } }} />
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
