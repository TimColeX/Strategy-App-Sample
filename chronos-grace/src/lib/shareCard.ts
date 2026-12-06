import { fmt, formatDate, type YMD } from "./dates";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
import type { MilestoneDetail } from "./milestones";
import type { Scripture } from "../data/scriptures";
import type { Snapshot } from "../three/Scene";
import { ANCHOR_VERSE, APP_NAME } from "./brand";

const W = 1080;
const H = 1920;

/** The two-tone wordmark, centred on x: "a" and "in" in soft gold (light), STAR and US in star-white. */
function drawWordmark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, spacing: number) {
  const parts: [string, boolean][] = [["a", true], ["STAR", false], ["in", true], ["US", false]];
  ctx.letterSpacing = `${spacing}px`;
  const font = (soft: boolean) => `${soft ? 300 : 500} ${size}px 'DM Sans', sans-serif`;
  const widths = parts.map(([t, soft]) => { ctx.font = font(soft); return ctx.measureText(t).width; });
  let cx = x - (widths.reduce((a, b) => a + b, 0) - spacing) / 2;
  const align = ctx.textAlign; ctx.textAlign = "left";
  parts.forEach(([t, soft], i) => { ctx.font = font(soft); ctx.fillStyle = soft ? "#E8C98A" : "#FFF8E7"; ctx.fillText(t, cx, y); cx += widths[i]; });
  ctx.textAlign = align;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

/** Draws a 1080×1920 (9:16) card for WhatsApp Status / Instagram Stories. */
export async function renderShareCard(opts: {
  name: string;
  self: boolean;
  milestone: MilestoneDetail;
  verse: Scripture;
  sceneSnapshot: Snapshot | null;
  /** Shown after the reference, e.g. KJV, WEB, BSB. */
  translation?: string;
  /** The sharer's birth date: only its day and month are shown, never the year or age. */
  birth?: YMD;
  /** Your own cards: show the day number (default) or leave it out. */
  showCount?: boolean;
  /** Today is one of your days that matter: its name is the card's line. */
  occasion?: string;
}): Promise<Blob> {
  await Promise.all(
    ["500 30px 'DM Sans'", "600 128px 'DM Sans'", "400 34px 'DM Sans'", "italic 500 58px Fraunces", "500 50px Fraunces", "500 42px Fraunces", "italic 500 34px Fraunces", "500 22px 'DM Sans'"]
      .map((f) => document.fonts?.load(f).catch(() => null)),
  );
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  const bg = ctx.createRadialGradient(W / 2, H * 0.36, 40, W / 2, H * 0.4, H * 0.75);
  bg.addColorStop(0, "#16213f");
  bg.addColorStop(0.45, "#0E1528");
  bg.addColorStop(1, "#07090F");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (opts.sceneSnapshot) {
    try {
      const snap = opts.sceneSnapshot;
      const img = await loadImage(snap.url);
      const s = snap.size * img.height;
      const sx = snap.cx * img.width - s / 2;
      const sy = snap.cy * img.height - s / 2;
      // Feather the snapshot into the background with a radial alpha mask.
      const D = W - 40;
      const off = document.createElement("canvas");
      off.width = off.height = D;
      const o = off.getContext("2d")!;
      o.drawImage(img, sx, sy, s, s, 0, 0, D, D);
      o.globalCompositeOperation = "destination-in";
      const mask = o.createRadialGradient(D / 2, D / 2, D * 0.3, D / 2, D / 2, D / 2);
      mask.addColorStop(0, "rgba(0,0,0,1)");
      mask.addColorStop(1, "rgba(0,0,0,0)");
      o.fillStyle = mask;
      o.fillRect(0, 0, D, D);
      ctx.drawImage(off, 20, 150);
    } catch {
      /* card still renders without the snapshot */
    }
  }

  // Fade the bottom so text sits on calm ground.
  const fade = ctx.createLinearGradient(0, H * 0.5, 0, H);
  fade.addColorStop(0, "rgba(7,9,15,0)");
  fade.addColorStop(0.35, "rgba(7,9,15,0.85)");
  fade.addColorStop(1, "rgba(7,9,15,1)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, H * 0.5, W, H * 0.5);

  ctx.textAlign = "center";
  drawWordmark(ctx, W / 2, 120, 30, 10);

  const m = opts.milestone;
  const showCount = opts.showCount !== false;
  // Your own card for today reads "Today is a gift"; the day number is a small line (or left out).
  // With the count off, other days of your own drop the number too, so nothing hints at your age.
  const ownToday = opts.self && m.daysRemaining === 0;
  if (ownToday || (opts.self && !showCount)) {
    const headline = ownToday ? "Today is a gift" : m.daysRemaining > 0 ? "A day to look forward to" : "A day to give thanks";
    const sub = opts.occasion ? (showCount ? `Day ${fmt(m.dayNumber)} · ${opts.occasion}` : opts.occasion)
      : showCount ? `Day ${fmt(m.dayNumber)} · ${m.title}` : (m.title === "A Day of Grace" ? m.title : "A milestone day of grace");
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#FFF8E7";
    let hs = 124;
    for (; hs > 70; hs -= 4) { ctx.font = `500 ${hs}px Fraunces, Georgia, serif`; if (ctx.measureText(headline).width <= W - 140) break; }
    ctx.fillText(headline, W / 2, 1250);
    ctx.fillStyle = "#F5B041";
    let ss = 58;
    for (; ss > 36; ss -= 2) { ctx.font = `italic 500 ${ss}px Fraunces, Georgia, serif`; if (ctx.measureText(sub).width <= W - 140) break; }
    ctx.fillText(sub, W / 2, 1335);
  } else {
    ctx.letterSpacing = "6px";
    ctx.fillStyle = "#FFF8E7";
    ctx.font = "600 128px 'DM Sans', sans-serif";
    ctx.fillText(`DAY ${fmt(m.dayNumber)}`, W / 2, 1250);

    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#F5B041";
    ctx.font = "italic 500 58px Fraunces, Georgia, serif";
    ctx.fillText(m.title, W / 2, 1335);
  }

  ctx.fillStyle = "rgba(226,232,240,0.75)";
  ctx.font = "400 34px 'DM Sans', sans-serif";
  const who = opts.self ? "" : `${opts.name} · `;
  ctx.fillText(`${who}${formatDate(m.date)}`, W / 2, 1400);
  // Under the date, in gold: the birthday's month and day only (never the year or age).
  // Only on the birthday itself, and never the date: with the day number it would give away the birth date.
  const birthday = opts.self && !!opts.birth && opts.birth.m === m.date.m && opts.birth.d === m.date.d;
  if (birthday) {
    ctx.fillStyle = "rgba(245,176,65,0.95)";
    ctx.font = "500 32px 'DM Sans', sans-serif";
    ctx.fillText("It's my birthday", W / 2, 1452);
  }

  // The day's verse: shrink the type for long verses so it never runs into the closing line.
  ctx.fillStyle = "rgba(255,248,231,0.92)";
  // With the birthday line the verse starts lower, so it gets one line less.
  let size = 50, lead = 64, maxLines = birthday ? 3 : 4;
  ctx.font = `500 ${size}px Fraunces, Georgia, serif`;
  let lines = wrap(ctx, `“${opts.verse.text}”`, W - 200);
  if (lines.length > maxLines) {
    size = 42; lead = 54; maxLines = birthday ? 4 : 5;
    ctx.font = `500 ${size}px Fraunces, Georgia, serif`;
    lines = wrap(ctx, `“${opts.verse.text}”`, W - 200);
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[\s,;:.]*\S*$/, "") + " …”";
  }
  let y = birthday ? 1530 : 1490;
  for (const l of lines) {
    ctx.fillText(l, W / 2, y);
    y += lead;
  }
  ctx.fillStyle = "rgba(245,176,65,0.9)";
  ctx.font = "500 30px 'DM Sans', sans-serif";
  ctx.letterSpacing = "4px";
  ctx.fillText(`${opts.verse.ref.toUpperCase()} · ${opts.translation ?? "KJV"}`, W / 2, y + 22);

  // Closing line: the app's anchor verse, quiet and centred at the base.
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "rgba(203,213,225,0.55)";
  ctx.font = "italic 500 34px Fraunces, Georgia, serif";
  ctx.fillText(`“${ANCHOR_VERSE.text}”`, W / 2, H - 112);
  ctx.fillStyle = "rgba(148,163,184,0.6)";
  ctx.font = "500 22px 'DM Sans', sans-serif";
  ctx.letterSpacing = "5px";
  ctx.fillText(ANCHOR_VERSE.ref.toUpperCase(), W / 2, H - 70);

  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

/** A 9:16 card for one or more Bible verses, with the user's stars faintly behind. */
/**
 * The picture sent with a personal blessing (4:5, so chats show all of it):
 * the sender's star sky on top with the greeting, and a gold sheet and a white
 * page torn across the lower part, with the verse handwritten on the page.
 * Every picture tears a little differently.
 */
async function renderBlessingPicture(opts: { text: string; reference: string; translation: string; sceneSnapshot: Snapshot | null; dedication: string; note?: string; signature?: string }): Promise<Blob> {
  const BW = 1080, BH = 1350, U = 10.8; // the design is drawn on a 100 × 125 grid
  await Promise.all(
    ["500 30px 'DM Sans'", "500 170px Fraunces", "400 50px 'Homemade Apple'"].map((f) => document.fonts?.load(f).catch(() => null)),
  );
  const c = document.createElement("canvas");
  c.width = BW; c.height = BH;
  const ctx = c.getContext("2d")!;
  let seed = Math.floor(Math.random() * 2147483646) + 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // The star sky (the sender's own when we have it), softly blurred.
  const skyH = Math.round(BH * 0.62);
  const bg = ctx.createRadialGradient(BW / 2, skyH * 0.5, 30, BW / 2, skyH * 0.6, BW);
  bg.addColorStop(0, "#1e1b45"); bg.addColorStop(0.5, "#0d1226"); bg.addColorStop(1, "#05070d");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, BW, BH);
  let drewSky = false;
  if (opts.sceneSnapshot) {
    try {
      const img = await loadImage(opts.sceneSnapshot.url);
      const sc = Math.max(BW / img.width, skyH / img.height) * 1.06;
      ctx.save(); ctx.globalAlpha = 0.85; ctx.filter = "blur(5px)";
      ctx.drawImage(img, (BW - img.width * sc) / 2, (skyH - img.height * sc) / 2, img.width * sc, img.height * sc);
      ctx.restore(); drewSky = true;
    } catch { /* drawn stars instead */ }
  }
  if (!drewSky) {
    for (const [x, y, r, col] of [[0.3, 0.45, 0.4, "rgba(110,60,160,0.35)"], [0.74, 0.6, 0.36, "rgba(40,80,160,0.3)"]] as const) {
      const n = ctx.createRadialGradient(BW * x, skyH * y, 0, BW * x, skyH * y, BW * r);
      n.addColorStop(0, col); n.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = n; ctx.fillRect(0, 0, BW, skyH);
    }
    const gs = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = `rgba(${rnd() < 0.3 ? "255,225,175" : "215,212,255"},${0.25 + rnd() * 0.6})`;
      ctx.beginPath(); ctx.arc(BW / 2 + gs() * BW * 0.6, skyH * 0.55 + gs() * skyH * 0.6, rnd() < 0.03 ? 3 : rnd() * 1.8 + 0.4, 0, 7); ctx.fill();
    }
    const gl = ctx.createRadialGradient(BW * 0.8, 170, 0, BW * 0.8, 170, 52);
    gl.addColorStop(0, "rgba(255,250,235,1)"); gl.addColorStop(0.3, "rgba(255,230,170,.6)"); gl.addColorStop(1, "rgba(255,200,120,0)");
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(BW * 0.8, 170, 52, 0, 7); ctx.fill();
  }
  const veil = ctx.createLinearGradient(0, 0, 0, skyH);
  veil.addColorStop(0, "rgba(5,7,13,0.35)"); veil.addColorStop(1, "rgba(5,7,13,0.1)");
  ctx.fillStyle = veil; ctx.fillRect(0, 0, BW, skyH);

  // The greeting: "Happy birthday, Liz" → small gold "HAPPY BIRTHDAY" over a large "Liz".
  const line = opts.dedication.trim();
  const m = line.match(/^(.+?),\s+(.+)$/) ?? line.match(/^(for|to)\s+(.+)$/i);
  const small = m ? m[1] : "", big = m ? m[2] : line;
  ctx.textAlign = "left";
  if (small) {
    ctx.fillStyle = "#F5B041"; ctx.font = "500 30px 'DM Sans', sans-serif"; ctx.letterSpacing = "10px";
    ctx.fillText(small.toUpperCase(), 8 * U, 13.5 * U);
  }
  ctx.letterSpacing = "0px"; ctx.fillStyle = "#fff6e4";
  let size = 173;
  for (; size > 70; size -= 6) { ctx.font = `500 ${size}px Fraunces, Georgia, serif`; if (wrap(ctx, big, BW - 16 * U).length <= (size > 110 ? 1 : 2)) break; }
  let gy = (small ? 13.5 * U : 8 * U) + size * 0.95;
  for (const l of wrap(ctx, big, BW - 16 * U).slice(0, 2)) { ctx.fillText(l, 8 * U, gy); gy += size * 0.95; }

  // Torn edges
  const tear = (y: number, amp: number, tilt: number, phase: number) => {
    const pts: [number, number][] = []; let off = 0;
    for (let x = -1; x <= 101; x += 0.7 + rnd() * 1.4) {
      off += (rnd() - 0.5) * amp; off *= 0.86;
      pts.push([x * U, (y + off + Math.sin(x / 13 + phase) * amp * 0.9 + (tilt * (x - 50)) / 50) * U]);
    }
    pts.push([BW + 30, pts[pts.length - 1][1]]); pts.unshift([-30, pts[0][1]]);
    return pts;
  };
  const shape = (pts: [number, number][]) => {
    const p = new Path2D(); p.moveTo(-30, BH + 30);
    for (const [x, y] of pts) p.lineTo(x, y);
    p.lineTo(BW + 30, BH + 30); p.closePath(); return p;
  };
  const fibres = (pts: [number, number][], depth: number) => shape(pts.map(([x, y]) => [x, y - depth * U * (0.35 + rnd() * 0.9)]));
  const withShadows = (p: Path2D, fill: string, shadows: [number, number, number][]) => {
    for (const [dy, blur, a] of shadows) {
      ctx.save(); ctx.shadowColor = `rgba(0,0,0,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = dy;
      ctx.fillStyle = fill; ctx.fill(p); ctx.restore();
    }
  };
  const phase = rnd() * 6, tilt = (rnd() - 0.5) * 4;
  const y0 = 54;
  // Gold sheet underneath
  const under = tear(y0 - 3.2, 2.2, -tilt * 0.6, phase + 2);
  const underFib = fibres(under, 1.1), underP = shape(under);
  withShadows(underFib, "#fbf7ee", [[-4, 10, 0.7]]);
  ctx.fillStyle = "#fbf7ee"; ctx.fill(underFib);
  ctx.fillStyle = "#e3b25c"; ctx.fill(underP);
  // The white page over it
  const top = tear(y0, 1.8, tilt, phase);
  const fib = fibres(top, 1.3), page = shape(top);
  withShadows(fib, "#fdfbf6", [[-3, 4, 0.75], [-13, 17, 0.6], [-32, 65, 0.7]]);
  ctx.fillStyle = "#fdfbf6"; ctx.fill(fib);
  ctx.fillStyle = "#fbf6ec"; ctx.fill(page);
  ctx.save(); ctx.clip(page);
  for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(90,64,32,${rnd() * 0.05})`; ctx.fillRect(rnd() * BW, y0 * U - 40 + rnd() * (BH - y0 * U + 40), 2, 2); }
  const curl = ctx.createLinearGradient(0, (y0 - 3) * U, 0, (y0 + 14) * U);
  curl.addColorStop(0, "rgba(90,64,32,0.28)"); curl.addColorStop(0.35, "rgba(90,64,32,0.1)"); curl.addColorStop(1, "rgba(90,64,32,0)");
  ctx.fillStyle = curl; ctx.fillRect(0, 0, BW, BH);
  const sides = ctx.createLinearGradient(0, 0, BW, 0);
  sides.addColorStop(0, "rgba(0,0,0,0.12)"); sides.addColorStop(0.2, "rgba(0,0,0,0)"); sides.addColorStop(0.8, "rgba(0,0,0,0)"); sides.addColorStop(1, "rgba(0,0,0,0.1)");
  ctx.fillStyle = sides; ctx.fillRect(0, 0, BW, BH);
  ctx.restore();

  // The verse, the sender's note and their name, handwritten on the page.
  // Everything shrinks together until it fits; long verses are cut short last.
  ctx.textAlign = "center";
  const hand = (px: number) => `400 ${px}px 'Homemade Apple', 'Segoe Script', cursive`;
  // Capitals are hard to read in handwriting, so “LORD” is written “Lord”, as people write it by hand.
  const quote = `“${opts.text.replace(/\bLORD\b/g, "Lord").replace(/\bGOD\b/g, "God")}”`;
  const note = opts.note?.trim() ?? "", sign = opts.signature?.trim() ?? "";
  const areaTop = (note || sign ? 61 : 64) * U, areaBottom = BH - 120, maxW = BW - 19 * U;
  const REF_H = 70;
  let fs = 54, lines: string[] = [], noteLines: string[] = [], lead = 0, nfs = 0, nlead = 0, total = 0;
  for (; fs >= 28; fs -= 2) {
    ctx.font = hand(fs); lines = wrap(ctx, quote, maxW); lead = Math.round(fs * 1.75);
    nfs = Math.round(fs * 0.82); nlead = Math.round(nfs * 1.7);
    ctx.font = hand(nfs); noteLines = note ? wrap(ctx, note, maxW) : [];
    total = lines.length * lead + REF_H + (note ? 30 + noteLines.length * nlead : 0) + (sign ? 24 + nlead : 0);
    if (total <= areaBottom - areaTop) break;
  }
  if (total > areaBottom - areaTop) {
    const spare = areaBottom - areaTop - (total - lines.length * lead), max = Math.max(1, Math.floor(spare / lead));
    if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] = lines[max - 1].replace(/[\s,;:.]*\S*$/, "") + " …”"; }
    total = lines.length * lead + (total - lines.length * lead);
  }
  let vy = areaTop + Math.max(0, (areaBottom - areaTop - total) * 0.4) + fs * 0.9;
  ctx.fillStyle = "#2e2218"; ctx.font = hand(fs);
  for (const l of lines) { ctx.fillText(l, BW / 2, vy); vy += lead; }
  let ny = vy - lead + fs * 0.9 + 38; // the reference sits just under the verse
  ctx.fillStyle = "#a8742a"; ctx.font = "500 28px 'DM Sans', sans-serif"; ctx.letterSpacing = "6px";
  ctx.fillText(`${opts.reference.toUpperCase()} · ${opts.translation}`, BW / 2 + 3, ny);
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "#24305e"; ctx.font = hand(nfs);
  if (note) { ny += 30; for (const l of noteLines) { ny += nlead; ctx.fillText(l, BW / 2, ny); } }
  if (sign) { ny += 24 + nlead; ctx.textAlign = "right"; ctx.fillText(`— ${sign}`, BW - 9.5 * U, ny); ctx.textAlign = "center"; }

  // The app name, small, at the foot
  ctx.fillStyle = "rgba(46,34,24,0.55)"; ctx.font = "500 24px 'DM Sans', sans-serif"; ctx.letterSpacing = "8px";
  ctx.fillText(APP_NAME, BW / 2 + 4, BH - 40);
  ctx.letterSpacing = "0px";
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

export async function renderVerseCard(opts: { text: string; reference: string; translation: string; sceneSnapshot: Snapshot | null; dedication?: string; note?: string; signature?: string }): Promise<Blob> {
  if (opts.dedication?.trim()) return renderBlessingPicture({ ...opts, dedication: opts.dedication });
  await Promise.all(
    ["500 30px 'DM Sans'", "italic 500 34px Fraunces", "italic 500 52px Fraunces", "500 22px 'DM Sans'", "500 64px Fraunces", "500 40px Fraunces"]
      .map((f) => document.fonts?.load(f).catch(() => null)),
  );
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const bg = ctx.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H * 0.5, H * 0.8);
  bg.addColorStop(0, "#151a33");
  bg.addColorStop(0.5, "#0c1122");
  bg.addColorStop(1, "#07090F");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // The user's star sky, softened behind the words.
  if (opts.sceneSnapshot) {
    try {
      const img = await loadImage(opts.sceneSnapshot.url);
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.filter = "blur(6px)";
      const scale = Math.max(W / img.width, H / img.height);
      ctx.drawImage(img, (W - img.width * scale) / 2, (H - img.height * scale) / 2, img.width * scale, img.height * scale);
      ctx.restore();
      const veil = ctx.createLinearGradient(0, 0, 0, H);
      veil.addColorStop(0, "rgba(7,9,15,0.55)");
      veil.addColorStop(0.5, "rgba(7,9,15,0.35)");
      veil.addColorStop(1, "rgba(7,9,15,0.8)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, W, H);
    } catch { /* plain background */ }
  }

  ctx.textAlign = "center";
  drawWordmark(ctx, W / 2, 150, 30, 10);
  if (opts.dedication) {
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "rgba(232,213,168,0.9)";
    ctx.font = "italic 500 52px Fraunces, Georgia, serif";
    ctx.fillText(opts.dedication, W / 2, 260);
  }

  // Fit the verse: largest size whose lines fit the middle of the card.
  ctx.letterSpacing = "0px";
  const quote = `“${opts.text}”`;
  let size = 72, lines: string[] = [], lead = 0;
  for (; size >= 34; size -= 4) {
    ctx.font = `500 ${size}px Fraunces, Georgia, serif`;
    lines = wrap(ctx, quote, W - 180);
    lead = Math.round(size * 1.32);
    if (lines.length * lead <= 1050) break;
  }
  if (lines.length * lead > 1050) {
    const max = Math.floor(1050 / lead);
    lines = lines.slice(0, max);
    lines[max - 1] = lines[max - 1].replace(/[\s,;:.]*\S*$/, "") + " …”";
  }
  const blockH = lines.length * lead;
  let y = 960 - blockH / 2 + size * 0.8;
  ctx.fillStyle = "rgba(255,248,231,0.95)";
  for (const l of lines) { ctx.fillText(l, W / 2, y); y += lead; }

  ctx.fillStyle = "rgba(245,176,65,0.9)";
  ctx.font = "500 32px 'DM Sans', sans-serif";
  ctx.letterSpacing = "5px";
  ctx.fillText(`${opts.reference.toUpperCase()} · ${opts.translation}`, W / 2, y + 40);

  ctx.letterSpacing = "0px";
  ctx.fillStyle = "rgba(203,213,225,0.55)";
  ctx.font = "italic 500 34px Fraunces, Georgia, serif";
  ctx.fillText(`“${ANCHOR_VERSE.text}”`, W / 2, H - 112);
  ctx.fillStyle = "rgba(148,163,184,0.6)";
  ctx.font = "500 22px 'DM Sans', sans-serif";
  ctx.letterSpacing = "5px";
  ctx.fillText(ANCHOR_VERSE.ref.toUpperCase(), W / 2, H - 70);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

export async function shareOrDownload(blob: Blob, text: string, filename: string) {
  const file = new File([blob], filename, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}

/**
 * The signed card the honoree saves: a 9:16 picture with a star field, their
 * greeting, the date, the verse, and every name that signed. Drawn on the
 * phone, so nothing is stored on the server.
 */
/**
 * The saved picture of a signed card (the Modern design): a calendar page with
 * the date, the greeting, the verse with a gold rule and the names in two
 * columns. The picture grows taller when many people have signed.
 */
export async function renderSignedCard(opts: { title: string; subtitle?: string | null; dateISO: string; verse: string; reference: string; names: string[] }): Promise<Blob> {
  await Promise.all(
    ["600 92px 'DM Sans'", "700 38px 'DM Sans'", "500 48px 'DM Sans'", "500 56px Fraunces"].map((f) => document.fonts?.load(f).catch(() => null)),
  );
  const PAD = 80, GOLD = "#F5B041", ROW = 92;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = "600 92px 'DM Sans', sans-serif";
  const titleLines = opts.title.includes(", ") ? opts.title.split(/, (.*)/s).filter(Boolean).map((l, i, a) => (i < a.length - 1 ? l + "," : l)) : wrap(measure, opts.title, W - PAD * 2);
  measure.font = "500 56px Fraunces, Georgia, serif";
  const verseLines = wrap(measure, `“${opts.verse}”`, W - PAD * 2 - 44).slice(0, 7);
  const rows = Math.ceil(opts.names.length / 2);
  const top = 150, calH = 360;
  const need = top + calH + 90 + titleLines.length * 104 + (opts.subtitle ? 60 : 0) + 70 + verseLines.length * 80 + 70 + 110 + rows * ROW + 200;
  const HH = Math.max(H, Math.min(need, 6000));

  const c = document.createElement("canvas");
  c.width = W; c.height = HH;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#0d0f14"; ctx.fillRect(0, 0, W, HH);

  // Calendar page
  const cw = 312, cx = (W - cw) / 2, d = new Date(opts.dateISO + "T12:00:00");
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 60; ctx.shadowOffsetY = 30;
  ctx.fillStyle = "#f6f2ea"; ctx.beginPath(); ctx.roundRect(cx, top, cw, calH, 46); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.roundRect(cx, top, cw, calH, 46); ctx.clip();
  ctx.fillStyle = GOLD; ctx.fillRect(cx, top, cw, 86); ctx.restore();
  ctx.textAlign = "center";
  ctx.fillStyle = "#1b1408"; ctx.font = "700 38px 'DM Sans', sans-serif"; ctx.letterSpacing = "8px";
  ctx.fillText(d.toLocaleDateString("en-GB", { month: "short" }).slice(0, 3).toUpperCase(), W / 2 + 4, top + 58);
  ctx.letterSpacing = "-4px"; ctx.fillStyle = "#14161c"; ctx.font = "600 150px 'DM Sans', sans-serif";
  ctx.fillText(String(d.getDate()), W / 2, top + 260);
  ctx.letterSpacing = "7px"; ctx.fillStyle = "#6b6f7a"; ctx.font = "500 30px 'DM Sans', sans-serif";
  ctx.fillText(d.toLocaleDateString("en-GB", { weekday: "long" }).toUpperCase(), W / 2 + 4, top + 322);

  // Greeting
  let y = top + calH + 150;
  ctx.letterSpacing = "-1px"; ctx.fillStyle = "#f1f1f1"; ctx.font = "600 92px 'DM Sans', sans-serif";
  for (const l of titleLines) { ctx.fillText(l, W / 2, y); y += 104; }
  if (opts.subtitle) {
    ctx.letterSpacing = "7px"; ctx.fillStyle = "#9aa0ad"; ctx.font = "500 34px 'DM Sans', sans-serif";
    ctx.fillText(opts.subtitle.toUpperCase(), W / 2 + 4, y - 30); y += 60;
  }

  // Verse with a gold rule
  ctx.textAlign = "left"; ctx.letterSpacing = "0px";
  y += 40;
  const vTop = y - 56;
  ctx.fillStyle = "#cfd2da"; ctx.font = "500 56px Fraunces, Georgia, serif";
  for (const l of verseLines) { ctx.fillText(l, PAD + 44, y); y += 80; }
  ctx.fillStyle = GOLD; ctx.fillRect(PAD, vTop, 7, y - 80 + 22 - vTop);
  ctx.font = "500 30px 'DM Sans', sans-serif"; ctx.letterSpacing = "6px";
  ctx.fillText(`${opts.reference.toUpperCase()} · KJV`, PAD + 44, y + 6);

  // The names, in two columns
  y += 130;
  ctx.fillStyle = "#8b909c"; ctx.font = "500 30px 'DM Sans', sans-serif"; ctx.letterSpacing = "8px";
  ctx.fillText(`SIGNED BY ${opts.names.length}`, PAD, y);
  ctx.letterSpacing = "0px";
  y += 30;
  const colW = (W - PAD * 2 - 54) / 2, maxRows = Math.floor((HH - 170 - y) / ROW);
  opts.names.forEach((n, i) => {
    const col = i < rows ? 0 : 1, r = col ? i - rows : i;
    if (r >= maxRows) return;
    const x = PAD + col * (colW + 54), ry = y + r * ROW;
    ctx.fillStyle = "rgba(255,255,255,0.07)"; ctx.fillRect(x, ry + ROW - 2, colW, 2);
    ctx.fillStyle = GOLD; ctx.font = "500 30px 'DM Sans', sans-serif"; ctx.fillText("✦", x, ry + 60);
    ctx.fillStyle = "#f1f1f1"; ctx.font = "500 48px 'DM Sans', sans-serif";
    let t = n; while (t.length > 1 && ctx.measureText(t).width > colW - 56) t = t.slice(0, -1);
    ctx.fillText(t === n ? n : t.trimEnd() + "…", x + 50, ry + 64);
  });

  // The app name, small, at the foot
  ctx.textAlign = "center"; ctx.fillStyle = "rgba(241,241,241,0.5)"; ctx.font = "500 26px 'DM Sans', sans-serif"; ctx.letterSpacing = "10px";
  ctx.fillText(APP_NAME, W / 2 + 5, HH - 80);
  ctx.letterSpacing = "0px";
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}
