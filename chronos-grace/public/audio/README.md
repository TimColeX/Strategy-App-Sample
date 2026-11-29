# Ambient sound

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
