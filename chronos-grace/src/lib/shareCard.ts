import { fmt, formatDate, type YMD } from "./dates";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
import type { MilestoneDetail } from "./milestones";
import type { Scripture } from "../data/scriptures";
import type { Snapshot } from "../three/Scene";
import { ANCHOR_VERSE, APP_NAME } from "./brand";

const W = 1080;
const H = 1920;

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
}): Promise<Blob> {
  await Promise.all(
    ["500 30px Inter", "600 128px Inter", "400 34px Inter", "italic 500 58px 'Cormorant Garamond'", "500 50px 'Cormorant Garamond'", "500 42px 'Cormorant Garamond'", "italic 500 34px 'Cormorant Garamond'", "500 22px Inter"]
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
  ctx.fillStyle = "rgba(245,176,65,0.85)";
  ctx.font = "500 30px Inter, sans-serif";
  ctx.letterSpacing = "10px";
  ctx.fillText(APP_NAME, W / 2, 120);

  const m = opts.milestone;
  ctx.letterSpacing = "6px";
  ctx.fillStyle = "#FFF8E7";
  ctx.font = "600 128px Inter, sans-serif";
  ctx.fillText(`DAY ${fmt(m.dayNumber)}`, W / 2, 1250);

  ctx.letterSpacing = "0px";
  ctx.fillStyle = "#F5B041";
  ctx.font = "italic 500 58px 'Cormorant Garamond', Georgia, serif";
  ctx.fillText(m.title, W / 2, 1335);

  ctx.fillStyle = "rgba(226,232,240,0.75)";
  ctx.font = "400 34px Inter, sans-serif";
  const who = opts.self ? "" : `${opts.name} · `;
  ctx.fillText(`${who}${formatDate(m.date)}`, W / 2, 1400);
  // Under the date, in gold: the birthday's month and day only (never the year or age).
  const birthday = opts.self && opts.birth;
  if (birthday) {
    ctx.fillStyle = "rgba(245,176,65,0.95)";
    ctx.font = "500 32px Inter, sans-serif";
    ctx.fillText(`Birthday - ${MONTH_NAMES[opts.birth!.m - 1]} ${opts.birth!.d}`, W / 2, 1452);
  }

  // The day's verse: shrink the type for long verses so it never runs into the closing line.
  ctx.fillStyle = "rgba(255,248,231,0.92)";
  // With the birthday line the verse starts lower, so it gets one line less.
  let size = 50, lead = 64, maxLines = birthday ? 3 : 4;
  ctx.font = `500 ${size}px 'Cormorant Garamond', Georgia, serif`;
  let lines = wrap(ctx, `“${opts.verse.text}”`, W - 200);
  if (lines.length > maxLines) {
    size = 42; lead = 54; maxLines = birthday ? 4 : 5;
    ctx.font = `500 ${size}px 'Cormorant Garamond', Georgia, serif`;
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
  ctx.font = "500 30px Inter, sans-serif";
  ctx.letterSpacing = "4px";
  ctx.fillText(`${opts.verse.ref.toUpperCase()} · ${opts.translation ?? "KJV"}`, W / 2, y + 22);

  // Closing line: the app's anchor verse, quiet and centred at the base.
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "rgba(203,213,225,0.55)";
  ctx.font = "italic 500 34px 'Cormorant Garamond', Georgia, serif";
  ctx.fillText(`“${ANCHOR_VERSE.text}”`, W / 2, H - 112);
  ctx.fillStyle = "rgba(148,163,184,0.6)";
  ctx.font = "500 22px Inter, sans-serif";
  ctx.letterSpacing = "5px";
  ctx.fillText(ANCHOR_VERSE.ref.toUpperCase(), W / 2, H - 70);

  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

/** A 9:16 card for one or more Bible verses, with the user's stars faintly behind. */
export async function renderVerseCard(opts: { text: string; reference: string; translation: string; sceneSnapshot: Snapshot | null; dedication?: string }): Promise<Blob> {
  await Promise.all(
    ["500 30px Inter", "italic 500 34px 'Cormorant Garamond'", "italic 500 52px 'Cormorant Garamond'", "500 22px Inter", "500 64px 'Cormorant Garamond'", "500 40px 'Cormorant Garamond'"]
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
  ctx.fillStyle = "rgba(245,176,65,0.85)";
  ctx.font = "500 30px Inter, sans-serif";
  ctx.letterSpacing = "10px";
  ctx.fillText(APP_NAME, W / 2, 150);
  if (opts.dedication) {
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "rgba(232,213,168,0.9)";
    ctx.font = "italic 500 52px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText(opts.dedication, W / 2, 260);
  }

  // Fit the verse: largest size whose lines fit the middle of the card.
  ctx.letterSpacing = "0px";
  const quote = `“${opts.text}”`;
  let size = 72, lines: string[] = [], lead = 0;
  for (; size >= 34; size -= 4) {
    ctx.font = `500 ${size}px 'Cormorant Garamond', Georgia, serif`;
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
  ctx.font = "500 32px Inter, sans-serif";
  ctx.letterSpacing = "5px";
  ctx.fillText(`${opts.reference.toUpperCase()} · ${opts.translation}`, W / 2, y + 40);

  ctx.letterSpacing = "0px";
  ctx.fillStyle = "rgba(203,213,225,0.55)";
  ctx.font = "italic 500 34px 'Cormorant Garamond', Georgia, serif";
  ctx.fillText(`“${ANCHOR_VERSE.text}”`, W / 2, H - 112);
  ctx.fillStyle = "rgba(148,163,184,0.6)";
  ctx.font = "500 22px Inter, sans-serif";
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
export async function renderSignedCard(opts: { title: string; subtitle?: string | null; dateLabel: string; verse: string; reference: string; names: string[] }): Promise<Blob> {
  await Promise.all(
    ["500 30px Inter", "500 72px 'Cormorant Garamond'", "500 44px 'Cormorant Garamond'", "italic 500 34px 'Cormorant Garamond'", "500 22px Inter"]
      .map((f) => document.fonts?.load(f).catch(() => null)),
  );
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  const bg = ctx.createRadialGradient(W / 2, H * 0.3, 40, W / 2, H * 0.4, H * 0.9);
  bg.addColorStop(0, "#1b1838"); bg.addColorStop(0.45, "#0c1122"); bg.addColorStop(1, "#07090F");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // A small cluster of stars in the upper part, with one bright day star.
  let s = 20261130; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, g = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  for (let i = 0; i < 2200; i++) {
    const x = W / 2 + g() * W * 0.42, y = 470 + g() * 300, warm = Math.hypot(x - W / 2, y - 470) < 190;
    ctx.fillStyle = warm ? `rgba(255,225,170,${0.45 + rnd() * 0.5})` : `rgba(215,212,255,${0.25 + rnd() * 0.55})`;
    ctx.beginPath(); ctx.arc(x, y, rnd() < 0.04 ? 2.6 : rnd() * 1.5 + 0.5, 0, 7); ctx.fill();
  }
  const glow = ctx.createRadialGradient(W * 0.7, 380, 0, W * 0.7, 380, 34);
  glow.addColorStop(0, "rgba(255,250,235,1)"); glow.addColorStop(0.3, "rgba(255,230,170,.6)"); glow.addColorStop(1, "rgba(255,200,120,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(W * 0.7, 380, 34, 0, 7); ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(245,176,65,0.85)"; ctx.font = "500 30px Inter, sans-serif"; ctx.letterSpacing = "10px";
  ctx.fillText(APP_NAME, W / 2, 130);
  ctx.letterSpacing = "0px";
  let y = 920;
  ctx.fillStyle = "#FFF3D6"; ctx.font = "500 72px 'Cormorant Garamond', Georgia, serif";
  for (const l of wrap(ctx, opts.title, W - 160)) { ctx.fillText(l, W / 2, y); y += 80; }
  ctx.fillStyle = "rgba(245,176,65,0.95)"; ctx.font = "500 30px Inter, sans-serif"; ctx.letterSpacing = "4px";
  ctx.fillText([opts.subtitle, opts.dateLabel].filter(Boolean).join(" · ").toUpperCase(), W / 2, y + 6);
  ctx.letterSpacing = "0px";
  y += 90;
  ctx.fillStyle = "rgba(255,248,231,0.92)"; ctx.font = "500 44px 'Cormorant Garamond', Georgia, serif";
  const vl = wrap(ctx, `“${opts.verse}”`, W - 200).slice(0, 5);
  for (const l of vl) { ctx.fillText(l, W / 2, y); y += 56; }
  ctx.fillStyle = "rgba(245,176,65,0.9)"; ctx.font = "500 26px Inter, sans-serif"; ctx.letterSpacing = "5px";
  ctx.fillText(`${opts.reference.toUpperCase()} · KJV`, W / 2, y + 10);
  // The names, like a card passed around.
  y += 100;
  ctx.fillStyle = "rgba(203,213,225,0.7)"; ctx.font = "500 22px Inter, sans-serif"; ctx.letterSpacing = "6px";
  ctx.fillText(`SIGNED WITH LOVE BY ${opts.names.length} ${opts.names.length === 1 ? "PERSON" : "PEOPLE"}`, W / 2, y);
  ctx.letterSpacing = "0px";
  y += 64;
  let nameSize = 44;
  for (; nameSize >= 28; nameSize -= 4) { ctx.font = `500 ${nameSize}px 'Cormorant Garamond', Georgia, serif`; if (wrap(ctx, opts.names.join("  ·  "), W - 160).length * nameSize * 1.35 <= H - 200 - y) break; }
  ctx.fillStyle = "#FFF3D6";
  for (const l of wrap(ctx, opts.names.join("  ·  "), W - 160)) { if (y > H - 190) break; ctx.fillText(l, W / 2, y); y += Math.round(nameSize * 1.35); }
  ctx.fillStyle = "rgba(203,213,225,0.55)"; ctx.font = "italic 500 34px 'Cormorant Garamond', Georgia, serif";
  ctx.fillText(`“${ANCHOR_VERSE.text}”`, W / 2, H - 112);
  ctx.fillStyle = "rgba(148,163,184,0.6)"; ctx.font = "500 22px Inter, sans-serif"; ctx.letterSpacing = "5px";
  ctx.fillText(ANCHOR_VERSE.ref.toUpperCase(), W / 2, H - 70);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}
