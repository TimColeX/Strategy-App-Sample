# aSTARinUS poster videos

| File | Size | For |
|---|---|---|
| `astarinus-poster.mp4` | 1080 × 1530, 18 s | WhatsApp Status, Instagram and Facebook feed posts |
| `astarinus-story-9x16.mp4` | 1080 × 1920, 18 s | Instagram Stories and Reels, TikTok |
| `astarinus-poster.png` | 1080 × 1530 | The still poster (print, or a picture post) |
| `astarinus-poster-916.png` | 1080 × 1920 | The same still for Stories, Reels and Status |
| `install-poster.png` | 1080 × 1530 | How to add aSTARinUS to the Home Screen, step by step for iPhone and Android (print, or a picture post) |
| `install-poster-916.png` | 1080 × 1920 | The same for Stories, Reels and Status (clear space at the top and bottom for the app's own buttons) |
| `install-poster.mp4` | 1080 × 1530, 15 s | The install poster with steps 1 to 4 lighting up in turn, then all together (WhatsApp Status, feed posts) |
| `install-story-9x16.mp4` | 1080 × 1920, 15 s | The same for Stories, Reels and TikTok |
| `scroll-poster.png` | 1080 × 1530 | Bible Scroll: "Scroll the Word, not the world." (print, or a picture post) |
| `scroll-poster-916.png` | 1080 × 1920 | The same for Stories, Reels and Status |
| `scroll-poster.mp4` | 1080 × 1530, 17 s | The Scroll poster with the middle phone playing a real recording of Psalm 23 (WhatsApp Status, feed posts) |
| `scroll-story-9x16.mp4` | 1080 × 1920, 17 s | The same for Stories, Reels and TikTok |

The QR code opens https://astarinus.com. The music is the app's own ambient track (`ambient.mp3`, first 18 seconds, faded in and out). The phone shows a screen recording of the app's Home sky for a sample person ("Grace").

## Printing

`print/` has each poster on its own, ready to print: `*-A4.pdf` (A4, one poster per page) and `*-print.png` (2160 × 3060, twice the normal size, for print shops).

## Pray, Read, Worship (A4 and Story)

`print/pray-read-worship-A4.pdf` (and a 2480 × 3508 PNG for print shops), plus `pray-read-worship-916.png` (1080 × 1920) for Stories, Reels and Status. Night sky over cream, three phones (Home with a shooting star, Bible Scroll, Songs playing) and three numbered steps, each with a short KJV verse: Pray (Psalm 5:3), Read (Psalm 119:105), Worship (Psalm 96:1). Psalm 90:12, the wordmark and the QR code sit at the bottom. Sources: `source/pray-read-worship-A4.html` (1240 × 1754, render at twice the size for print) and `source/pray-read-worship-916.html`. The earlier "Bless, Read, Worship" pages are kept in `source/` for reference.

`pray-read-worship-story-9x16.mp4` (1080 × 1920, 16 s) is the Story with all three phones moving: Home (the sky gathers and a shooting star flies home to today), Bible Scroll (highlight, like and swipe through Psalm 23 to Chapter complete) and Songs (Play all, then the full player with the words scrolling). Each is a Playwright recording at 390 × 844 scaled into its phone through a rounded mask and turned to match the phone's tilt, over the Story page rendered with the phone screens hidden; the music is `ambient.mp3` from 0:04, faded in and out.

## All-in-one A4 poster

`print/all-in-one-A4.pdf` puts the three posters on one A4 page: "Every day you've lived" with the Home phone, "Scroll the Word" with its three phones, and one panel with the QR code, astarinus.com and the iPhone and Android Home Screen steps (said once, not three times). Source: `source/all-in-one-A4.html` (1240 × 1754, rendered at twice the size). The Scroll phone screenshots (`scroll-*.jpg`) were retaken on 11 December 2026 with the current Bible top bar, and the Scroll posters and videos rebuilt with them.

## The gold band (since 11 December 2026)

Every still poster opens with a gold band: the app icon and **A BIBLE AND PRAYER WEB APP**. In the pages it is `.bp-band`; the rest of the poster sits in `.stage`, scaled down slightly (about 94% on the 1530 pages, 91% on the 9:16 pages) so nothing overlaps. On the 9:16 pages the band sits below the clear space kept for the app's own buttons. The Home screenshot (`source/home.png`) was retaken with the Songs tab. The videos were remade with the band on 11 December 2026: the Home sky recorded again with the Songs tab (ending on the zoom to today's star), the Scroll recording retaken with the current Bible top bar, and the install videos rendered again from the pages.

## Remaking them

`source/` holds the poster pages (`poster.html`, `poster-916.html`, `install-poster.html`, `install-poster-916.html`), the QR code, the phone screenshots and the app icon. The install posters are stills: render each page with Playwright at 1080 px wide (1530 or 1920 tall). Their step pictures are simple drawings, not real browser screens, so they don't date as browsers change. To rebuild a video:

1. Render the page to a PNG with the phone screen hidden, plus a mask (a white rounded rectangle where the screen sits), using Playwright at 1080 px wide.
2. Record the app's Home screen at 390 × 844 with Playwright's `recordVideo`.
3. With ffmpeg: scale the recording into the screen area, apply the mask, lay it over the poster PNG, and add 18 seconds of `ambient.mp3` with a fade in and out.

## Remaking the install videos

`source/install-frames.cjs` renders each stage of an install poster page (nothing lit, steps 1–4, all lit) to PNGs: `node source/install-frames.cjs <absolute path to the page> <output prefix> <1530 or 1920>`. ffmpeg then cross-fades them (2 s, 2.8 s each step, 4.5 s at the end, 0.6 s fades) and adds the first 14.7 s of `ambient.mp3`, faded in and out.

## Bible Scroll poster

`scroll-poster.png` (1080×1530): "Scroll the Word, not the world." Three real screens from the app (listening hands-free in John 1, a highlighted and loved Psalm 23 card, and the chapter-complete card), with the QR code to astarinus.com. Source: `source/scroll-poster.html` with `scroll-listen.jpg`, `scroll-like.jpg` and `scroll-done.jpg`; render with `node source/scroll-render.cjs <page> <out.png> <1530|1920> [hide]` (it prints where the middle phone's screen sits; `hide` leaves out the star burst, for the video background). The 9:16 page is `source/scroll-poster-916.html`.

The videos: the app's Bible → Scroll on Psalm 23 recorded with Playwright's `recordVideo` at 390 × 844 (double-tap highlight, like, swipe through the cards to the chapter-complete card; the recording sits in the top-left 390 × 844 of its 780 × 1688 frame, so crop it). ffmpeg scales it into the middle phone's screen through a rounded mask, holds the last frame 1.5 s, and adds 17.2 s of `ambient.mp3` from 0:04, faded in and out. The like counts and reading stats on screen are sample numbers.
