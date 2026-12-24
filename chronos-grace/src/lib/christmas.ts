import type { YMD } from "./dates";
import type { Snapshot } from "../three/Scene";
import { APP_NAME, APP_URL, SHARE_SIGNOFF } from "./brand";

/**
 * Christmas Day on Home: the Bethlehem star rises over the sky once, today's
 * verse is Luke 2:11, and a Christmas card can be shared.
 * `?christmas=on` turns it on for one phone (to see it before the day), `?christmas=off` turns that off.
 */
const FLAG = "astarinus:christmas-test";
const seenKey = (y: number) => `astarinus:christmas-seen:${y}`;
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ignore */ } };

export const isChristmasDay = (d: YMD) => d.m === 12 && d.d === 25;
/** The test switch only counts in December, up to Christmas Day, so no phone is left in Christmas. */
export const christmasOn = (d: YMD) => isChristmasDay(d) || (get(FLAG) === "on" && d.m === 12 && d.d <= 25);

export function readChristmasSwitch() {
  const params = new URLSearchParams(location.search);
  const v = params.get("christmas");
  if (v !== "on" && v !== "off") return;
  set(FLAG, v === "on" ? "on" : null);
  // Seeing it again: the star rises once more after switching on.
  if (v === "on") set(seenKey(new Date().getFullYear()), null);
  params.delete("christmas");
  const q = params.toString();
  history.replaceState(null, "", location.pathname + (q ? `?${q}` : "") + location.hash);
}

export const christmasSeen = (y: number) => get(seenKey(y)) === "1";
export const markChristmasSeen = (y: number) => set(seenKey(y), "1");

export const CHRISTMAS_VERSE = {
  ref: "Luke 2:11",
  text: "For unto you is born this day in the city of David a Saviour, which is Christ the Lord.",
};

export const christmasShareText = () =>
  `✨ Merry Christmas!\n\n“${CHRISTMAS_VERSE.text}” ${CHRISTMAS_VERSE.ref} (KJV)\n\n${SHARE_SIGNOFF}`;

/** The four-pointed Bethlehem star, long below, short across, with a soft glow. */
export function drawBethlehemStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
  glow.addColorStop(0, "rgba(255,230,170,0.6)");
  glow.addColorStop(0.35, "rgba(255,210,140,0.18)");
  glow.addColorStop(1, "rgba(255,200,120,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 3.4, 0, Math.PI * 2); ctx.fill();
  const b = r * 0.16;
  ctx.fillStyle = "#FFF6DE";
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.25);
  ctx.quadraticCurveTo(x + b, y - b, x + r, y);
  ctx.quadraticCurveTo(x + b, y + b, x, y + r * 1.7);
  ctx.quadraticCurveTo(x - b, y + b, x - r, y);
  ctx.quadraticCurveTo(x - b, y - b, x, y - r * 1.25);
  ctx.fill();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}


/** A 1080×1920 Christmas card: the person's sky, the Bethlehem star over the hills, "Merry Christmas" and Luke 2:11. */
export async function renderChristmasCard(opts: { sceneSnapshot: Snapshot | null }): Promise<Blob> {
  const W = 1080, H = 1920;
  await Promise.all(["300 112px Fraunces", "italic 300 50px Fraunces", "500 28px 'DM Sans'", "500 30px 'DM Sans'"]
    .map((f) => document.fonts?.load(f).catch(() => null)));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#070a16"); bg.addColorStop(0.6, "#0d1230"); bg.addColorStop(1, "#1a1030");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  if (opts.sceneSnapshot) {
    try {
      const img = await loadImage(opts.sceneSnapshot.url);
      ctx.save(); ctx.globalAlpha = 0.38; ctx.filter = "blur(5px)";
      const s = Math.max(W / img.width, H / img.height);
      ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
      ctx.restore();
    } catch { /* plain sky */ }
  }
  // A scatter of small stars, the same on every card.
  let seed = 25;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 170; i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.55})`; const r = 0.8 + rnd() * 1.8; ctx.fillRect(rnd() * W, rnd() * H * 0.8, r, r); }
  // The warm glow of the town at the horizon, then the hills.
  const warm = ctx.createRadialGradient(W / 2, H, 0, W / 2, H, W * 0.85);
  warm.addColorStop(0, "rgba(225,125,60,0.42)"); warm.addColorStop(1, "rgba(225,125,60,0)");
  ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#05070c";
  ctx.beginPath(); ctx.moveTo(0, H * 0.86);
  ctx.quadraticCurveTo(W * 0.3, H * 0.79, W * 0.56, H * 0.845);
  ctx.quadraticCurveTo(W * 0.82, H * 0.9, W, H * 0.83);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

  drawBethlehemStar(ctx, W / 2, 470, 78);

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(245,176,65,0.92)"; ctx.font = "500 28px 'DM Sans', sans-serif"; ctx.letterSpacing = "9px";
  ctx.fillText("CHRISTMAS · LUKE 2:11", W / 2 + 4, 800);
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "#FFF3D6"; ctx.font = "300 112px Fraunces, Georgia, serif";
  ctx.fillText("Merry Christmas", W / 2, 950);
  ctx.fillStyle = "rgba(243,227,188,0.9)"; ctx.font = "italic 300 50px Fraunces, Georgia, serif";
  let y = 1080;
  for (const l of ["“For unto you is born this day", "in the city of David a Saviour,", "which is Christ the Lord.”"]) { ctx.fillText(l, W / 2, y); y += 70; }

  ctx.fillStyle = "rgba(232,213,168,0.75)"; ctx.font = "500 30px 'DM Sans', sans-serif"; ctx.letterSpacing = "8px";
  ctx.fillText(APP_NAME, W / 2 + 4, H - 120);
  ctx.letterSpacing = "2px"; ctx.fillStyle = "rgba(148,163,184,0.7)"; ctx.font = "500 24px 'DM Sans', sans-serif";
  ctx.fillText(APP_URL.replace(/^https?:\/\//, ""), W / 2, H - 76);
  ctx.letterSpacing = "0px";
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}
