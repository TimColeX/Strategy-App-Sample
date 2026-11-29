# Chronos Grace

A mobile-first, dark-mode PWA that counts the days you have lived and renders your whole lifespan as a luminous 3D object, paired with daily scripture and spoken blessings.

```bash
cd chronos-grace
npm install
npm run dev      # http://localhost:5173
npm test         # date + milestone engine tests
npm run build    # production PWA in dist/
```

## What's built (Phase 1 + parts of Phase 2/3, all on-device)

- **Date and milestone engine** (`src/lib/dates.ts`, `src/lib/milestones.ts`): UTC-midnight normalised, DST-safe, inclusive toggle, leap-day birthdays. Milestones are every 1,000 days (major every 5,000), repeating and sequential digits, powers of two, 1 billion seconds, 500,000 hours and 2 billion seconds. Each gets its date, weekday, age at the milestone and a countdown.
- **3D engine** (`src/three/`): 30,000+ day nodes in a single GPU point cloud with a custom glow shader, so the whole sky is one draw call. It has three morphing geometries:
  - Constellation Sphere (Fibonacci lattice)
  - Orbital Armillary (decade, month and day rings that lock into alignment when you open a milestone)
  - Golden Helix (one turn per year, with optional gyroscope parallax)

  The scene also has a pulsing Today star, beacon milestones, tap-to-select, drag inertia, pinch zoom, haptic ticks while scrubbing across milestones, and a Today/Lifetime camera toggle.
- **Scripture**: 129 curated KJV (public domain) verses, matched to milestones and life stage.
- **Spoken blessing**: the browser's speech synthesis reads a personalised blessing, and its word boundaries make the stars pulse in time.
- **Share card**: a 1080×1920 PNG built from a snapshot of your sphere. It opens the native share sheet where available and downloads otherwise.
- **Circle of Blessings**: saves family birthdates locally, ranks their upcoming milestones, and has a one-tap "Send blessing" (share sheet, or WhatsApp as a fallback).
- **PWA**: installable, works offline.

Not built yet: hosted TTS, the backend (Supabase), Group Audio Mosaic links and push notifications.
