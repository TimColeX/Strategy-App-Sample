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

- **Hide unlived days** (Settings): fades the future, keeping today and the next milestone beacon.

### Cloud features (Supabase + Fish Audio)

These switch on automatically when the Supabase settings below are present. Without them, the app runs fully on-device and blessings use the phone's built-in voice.

- **Fish Audio blessings**: the `tts` Edge Function calls Fish Audio with your key, which never reaches phones. It also caches each blessing (the server keeps a copy, and the device keeps one for offline replay) and caps calls per user per day. The audio feeds a Web Audio analyser, so the stars pulse with the voice.
- **Group Audio Mosaic**: within 30 days of a milestone, a milestone card offers **Create blessing link**. Friends open `…/#/bless/<id>` in any browser with no install or login, then record a 10-second voice note or share a verse. Everything stays sealed until 6:00 am local time on the milestone date. Postgres row-level security enforces the seal, not the app.
- **Identity**: owners are Supabase *anonymous users* tied to their device, so there's no login screen.

#### One-time setup

1. In the Supabase dashboard, go to **Authentication → Sign In / Providers** and enable **Anonymous sign-ins**.
2. From `chronos-grace/`, using the [Supabase CLI](https://supabase.com/docs/guides/cli):
   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push                        # tables, security rules, storage buckets
   supabase secrets set FISH_API_KEY=<your Fish Audio key>
   supabase secrets set FISH_VOICE_ID=<Fish voice model id>   # optional; the voice to use
   supabase secrets set FISH_MODEL=s1                          # optional; Fish model header
   supabase secrets set TTS_DAILY_LIMIT=20                     # optional
   supabase functions deploy tts
   ```
3. Copy `.env.example` to `.env.local` and fill in the project URL and **anon** key (Project Settings → API). Then rebuild.

The security rules are tested on plain Postgres with stand-ins for Supabase's `auth` and `storage` schemas (`supabase/tests/`):
```bash
psql -f supabase/tests/stub_supabase.sql -f supabase/migrations/*.sql -f supabase/tests/rls_test.sql
```

Not built yet: syncing the Circle of Blessings to the cloud, and push/WhatsApp reminders.
