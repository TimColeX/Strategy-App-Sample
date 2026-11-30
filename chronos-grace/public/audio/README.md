# Ambient sound

**The live soundtrack is `ambient.mp3` in the R2 bucket `daystarius-audio`**
(public at https://pub-40b9eff41d914c1d9469bf85148a4062.r2.dev/ambient.mp3).
Replace that file to change the soundtrack; no app update is needed. The
original upload, "Daystarius soundtrack.m4a", is kept beside it.

It was prepared from the original (165 s, Opus in .m4a, which iPhone can't
reliably loop) like this: the last 6 seconds are blended into the first 6 so
the loop has no seam, loudness evened to about -18 LUFS, saved as 128 kbps MP3
(159 s, 2.5 MB).

A file placed here as `ambient.mp3` is used only if the R2 copy is missing.

Put the ambient track here as **`ambient.mp3`** (or change `AMBIENT.src` in
`src/lib/ambient.ts` to use `.m4a`).

The app checks for this file on start. While it's missing, the sound toggle
stays hidden and nothing plays.

Tips for the file:
- A seamless loop of 60–180 seconds (the app loops it with no gap, so the end
  should flow into the start).
- Soft and steady, mastered quietly; the app plays it at low volume (`AMBIENT.volume`).
- Mono or stereo MP3 at 96–128 kbps keeps it under about 2 MB, so it loads
  fast and is cached for offline use.
