# aSTARinUS poster videos

| File | Size | For |
|---|---|---|
| `astarinus-poster.mp4` | 1080 × 1530, 18 s | WhatsApp Status, Instagram and Facebook feed posts |
| `astarinus-story-9x16.mp4` | 1080 × 1920, 18 s | Instagram Stories and Reels, TikTok |
| `astarinus-poster.png` | 1080 × 1530 | The still poster (print, or a picture post) |
| `install-poster.png` | 1080 × 1530 | How to add aSTARinUS to the Home Screen, step by step for iPhone and Android (print, or a picture post) |
| `install-poster-916.png` | 1080 × 1920 | The same for Stories, Reels and Status (clear space at the top and bottom for the app's own buttons) |
| `install-poster.mp4` | 1080 × 1530, 15 s | The install poster with steps 1 to 4 lighting up in turn, then all together (WhatsApp Status, feed posts) |
| `install-story-9x16.mp4` | 1080 × 1920, 15 s | The same for Stories, Reels and TikTok |

The QR code opens https://astarinus.com. The music is the app's own ambient track (`ambient.mp3`, first 18 seconds, faded in and out). The phone shows a screen recording of the app's Home sky for a sample person ("Grace").

## Remaking them

`source/` holds the poster pages (`poster.html`, `poster-916.html`, `install-poster.html`, `install-poster-916.html`), the QR code, the phone screenshots and the app icon. The install posters are stills: render each page with Playwright at 1080 px wide (1530 or 1920 tall). Their step pictures are simple drawings, not real browser screens, so they don't date as browsers change. To rebuild a video:

1. Render the page to a PNG with the phone screen hidden, plus a mask (a white rounded rectangle where the screen sits), using Playwright at 1080 px wide.
2. Record the app's Home screen at 390 × 844 with Playwright's `recordVideo`.
3. With ffmpeg: scale the recording into the screen area, apply the mask, lay it over the poster PNG, and add 18 seconds of `ambient.mp3` with a fade in and out.

## Remaking the install videos

`source/install-frames.cjs` renders each stage of an install poster page (nothing lit, steps 1–4, all lit) to PNGs: `node source/install-frames.cjs <absolute path to the page> <output prefix> <1530 or 1920>`. ffmpeg then cross-fades them (2 s, 2.8 s each step, 4.5 s at the end, 0.6 s fades) and adds the first 14.7 s of `ambient.mp3`, faded in and out.

## Bible Scroll poster

`scroll-poster.png` (1080×1530): "Scroll the Word, not the world." Three real screens from the app (listening hands-free in John 1, a highlighted and loved Psalm 23 card, and the chapter-complete card), with the QR code to astarinus.com. Source: `source/scroll-poster.html` with `scroll-listen.jpg`, `scroll-like.jpg` and `scroll-done.jpg`; open it in a browser at 1080×1530 and screenshot to re-render.
