/** Brand constants, shared by the app, the share card and the install manifest. */
export const APP_NAME = "aSTARinUS";

/** The public address people are sent to from shared cards and messages. */
export const APP_URL = ((import.meta.env.VITE_SITE_URL as string | undefined) || "https://astarinus.com").replace(/\/$/, "");

/** The last line of every share message: the app's name and a tappable link. */
export const SHARE_SIGNOFF = `${APP_NAME} · Your days, lit by the Word ✦ ${APP_URL}`;

/**
 * The app's anchor verse, 2 Peter 1:19 (KJV), shown as the quiet footer and as
 * the closing line of share cards. The short excerpt is the heart of the verse;
 * the full verse is: "We have also a more sure word of prophecy; whereunto ye do
 * well that ye take heed, as unto a light that shineth in a dark place, until
 * the day dawn, and the day star arise in your hearts:"
 */
export const ANCHOR_VERSE = {
  ref: "2 Peter 1:19",
  text: "until the day dawn, and the day star arise in your hearts",
};
