# ASTARiNUS poster videos

| File | Size | For |
|---|---|---|
| `astarinus-poster.mp4` | 1080 × 1530, 18 s | WhatsApp Status, Instagram and Facebook feed posts |
| `astarinus-story-9x16.mp4` | 1080 × 1920, 18 s | Instagram Stories and Reels, TikTok |
| `astarinus-poster.png` | 1080 × 1530 | The still poster (print, or a picture post) |

The QR code opens https://astarinus.com. The music is the app's own ambient track (`ambient.mp3`, first 18 seconds, faded in and out). The phone shows a screen recording of the app's Home sky for a sample person ("Grace").

## Remaking them

`source/` holds the poster pages (`poster.html`, `poster-916.html`), the QR code and the still phone screenshot. To rebuild a video:

1. Render the page to a PNG with the phone screen hidden, plus a mask (a white rounded rectangle where the screen sits), using Playwright at 1080 px wide.
2. Record the app's Home screen at 390 × 844 with Playwright's `recordVideo`.
3. With ffmpeg: scale the recording into the screen area, apply the mask, lay it over the poster PNG, and add 18 seconds of `ambient.mp3` with a fade in and out.
