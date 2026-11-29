# DayStarius

(Code folder and storage keys keep the earlier working name, `chronos-grace`, so saved data carries over.)

A mobile-first, dark-mode PWA that counts the days you have lived and renders the days you have lived as a growing, luminous star cluster, paired with daily scripture and spoken blessings.

```bash
cd chronos-grace
npm install
npm run dev      # http://localhost:5173
npm test         # date + milestone engine tests
npm run build    # production PWA in dist/
npm run build:single  # one self-contained HTML file for quick phone previews
```

## What's built (Phase 1 + parts of Phase 2/3, all on-device)

- **Date and milestone engine** (`src/lib/dates.ts`, `src/lib/milestones.ts`): UTC-midnight normalised, DST-safe, inclusive toggle, leap-day birthdays. Milestones are every 1,000 days (major every 5,000), repeating and sequential digits, powers of two, 1 billion seconds, 500,000 hours and 2 billion seconds. Each gets its date, weekday, age at the milestone and a countdown.
- **Expanding Starfield** (`src/three/`): every lived day is one star in a round, organic cluster, coloured by the age at which it was lived (copper childhood at the core, then rose, violet and blue, with the last two years shading to blue-white). The sky behind it is a violet, blue and copper nebula. All stars are drawn in a single GPU point cloud with a custom glow shader. A day's position depends only on its own number, so the cluster grows outward without moving existing stars and has no lifespan limit. Unlived days are never drawn. The next round thousand and the next 5,000-day mark are distant cyan guiding stars, which drift in as the day approaches.
  - Motion is layered: a slow drift (about 4 minutes per turn) with a gentle sway, a shared 6-second breath (92–100% brightness), and a bloom ripple from the core to Today once a day. It respects Reduce Motion and drops to about 30 fps when idle.
  - Tap a past milestone, a guiding star or Today to fly to it. Drag to spin, pinch to zoom, with haptic ticks while scrubbing across milestones.
- **Scripture**: 129 curated KJV (public domain) verses, matched to milestones and life stage.
- **Spoken blessing**: the browser's speech synthesis reads a personalised blessing, and its word boundaries make the stars pulse in time.
- **Share card**: a 1080×1920 PNG built from a snapshot of your star cluster. It opens the native share sheet where available and downloads otherwise.
- **Circle of Blessings**: saves family birthdates locally, ranks their upcoming milestones, and has a one-tap "Send blessing" (share sheet, or WhatsApp as a fallback).
- **PWA**: installable, works offline.

### Hosting (Cloudflare Pages + Porkbun domain)

Cloudflare Pages builds and serves the app straight from GitHub; every push redeploys it.

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → pick this repository.
2. Build settings:
   - **Production branch**: `main` (or the feature branch while testing)
   - **Framework preset**: None
   - **Root directory**: `chronos-grace`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - Node version comes from `.nvmrc` (22).
3. Optional, for cloud features: under **Settings → Variables and secrets**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public anon key, never the service-role key), then redeploy.
4. Custom domain: **Custom domains** → **Set up a domain**, e.g. `days.example.com`.
   - If the domain's DNS is already on Cloudflare, it is configured automatically.
   - If DNS is still at Porkbun, add a **CNAME** record at Porkbun: host `days`, answer `<project>.pages.dev`. An apex domain (`example.com` itself) needs the domain's nameservers moved to Cloudflare first.

`public/_headers` keeps the service worker uncached (so updates reach installed apps), caches hashed assets for a year, and allows the microphone only for this site (used by blessing links).

### Tabs and the Bible

Four tabs: **Home** (your stars), **Bible**, **Circle** (Circle of Blessings) and **You** (profile, milestones, support, settings). On every tab but Home the star sky stops rendering and shows as a still, blurred backdrop.

The Bible tab reads the **KJV (1769)** and **World English Bible**, both public domain.
- `scripts/build-bible.mjs` converts the `bible-kjv` and `world-english-bible` packages (data files only) into one JSON file per book in `public/bible/`. It runs automatically before `dev` and `build`; the output is not committed.
- Books load on demand and are cached as they're read, so anything opened once works offline.
- Reading: paragraphs and poetry, KJV italics, optional coloured words of Jesus, text size and spacing.
- Tap verses to highlight (five colours), bookmark, copy, share as a 9:16 image, or listen from there. Highlights and bookmarks are stored on the device and show in both translations.
- Listening uses the phone's own voice, verse by verse with the current verse highlighted; it can carry on into the next chapter. (Fish Audio can replace it later, cached per chapter.)
- Search covers the whole translation; exact phrases rank first, and `"quoted phrase"` searches exactly.
- "Read in the Bible" on the home card opens today's verse.
- **Bible journey**: a chapter counts as read once you reach its end after a fair reading time (about a second per verse, 8–45 seconds), and as heard once it's listened to from start to end. The percentage is weighted by verses (31,102 in all), shown on the You tab and in the book picker, with finished chapters marked.
- **Psalm titles** (WEB) appear above their psalm in small caps.
- **Send to Circle**: send a verse card ("For Ayo") to someone in your Circle of Blessings.
- **Narration voice**: female or male, using the phone's own voices (free, offline). With Fish Audio connected, blessings use `FISH_VOICE_FEMALE` / `FISH_VOICE_MALE`.
- A small **Day badge** sits on the Bible, Circle and You tabs.
- **Journeys**: one combined percentage (a chapter counts once, read or heard, in either translation). "Start a new journey" resets to 0% and keeps past journeys. **Days in the Word** counts days with at least one finished chapter. A thin progress line sits under the Home card.

#### Bible narration with Fish Audio (generated once, shared by everyone)

The `bible-audio` function narrates one verse at a time with the female or male Fish voice and saves it in the public `bible-audio` bucket, so every later listener streams it from storage at no cost. It reads the verse from the app's own Bible files, so it can't be used to voice arbitrary text. If narration is unavailable, playback carries on with the phone's voice.

- **Cost** (Fish bills $15 per million UTF-8 bytes for s2.1-pro / s2-pro): KJV is about 4.1 M bytes (about $62 per voice) and WEB about 4.0 M (about $60). Both translations in both voices total about $243 one-time, paid only as verses are first played.
- **Guards**: `BIBLE_BUDGET_BYTES` (default 17,000,000, about $255) caps total spend; `BIBLE_DAILY_VERSES` (default 600) limits new verses per user per day.
- **Setup**:
  ```bash
  supabase db push
  supabase secrets set FISH_VOICE_FEMALE=<id> FISH_VOICE_MALE=<id> BIBLE_DATA_URL=https://<your-domain>/bible
  supabase functions deploy bible-audio
  ```

### Circle invites (friends add their own birthday)

"Invite them to add it" in the Circle tab creates a one-use link (valid 30 days, migration `20261202000000_circle_invites.sql`). The friend opens `#/circle-invite/<id>` with no app or sign-in, agrees, and adds their birth date. They get a private `#/circle-remove/<token>` link to take it back at any time.

The full date stays on the server. The inviter's device receives only month, day and whether today is a milestone day (computed server-side with the same rules as the app), never the year, day count or milestone name. Blessings for any Circle member can be sent only on a milestone day or birthday. Your own milestones can be shared only on the day they arrive.

### Admin (you and invited pastors)

Open the app's address with **`?admin`** (e.g. `https://<your-domain>/?admin`). Sign-in is by email link, with no passwords.

- **Roles**: the **admin** approves everything, edits blessing lines and manages the team. **Pastors** schedule *verse picks* (a verse for everyone on a chosen date; milestone days keep their milestone verse) and *announcements* (a dismissible Home banner between two dates, optionally opening a passage), and submit them for approval.
- **Workflow**: draft → submitted → approved (or sent back with a note) → retired. Nothing reaches users until the admin approves it; edits to approved items can only be made by the admin. Every change is logged under **Activity**.
- **Listen** previews any item with the device voice (free) before approving.
- **Credit**: pastors can tick "Show my name"; the app then shows e.g. "Chosen by Pastor Ade, Lagos".
- **Recording**: approving a blessing line or verse pick asks the `record-content` function to record it with Fish (not deployed yet; items show "recording queued").

**One-time setup** (migration `20261203000000_admin_content.sql`):
1. In Supabase, enable the **Email** sign-in provider and add `https://<your-domain>/?admin` to the allowed redirect URLs.
2. Add yourself as admin in the SQL editor: `insert into public.staff (email, role, display_name) values ('<your email>', 'admin', '<your name>');`
3. Invite pastors from **Team** in the admin.

### Ambient sound

A very quiet background loop. Drop the track in as **`public/audio/ambient.mp3`** (see `public/audio/README.md`); volume and fades are set in `src/lib/ambient.ts`. Until the file exists, the sound controls stay hidden.

- Starts after the first tap (browsers require it) with a 4-second fade-in, and loops with no gap.
- On iPhone it uses the "ambient" audio session: the silent switch mutes it, and it plays alongside the user's own music instead of stopping it.
- Drops to about 15% while a blessing speaks, then eases back; pauses when the app is in the background.
- On by default; a speaker icon in the header and a switch in Settings turn it off (remembered per device).
- Cached with the app for offline use.

### Support DayStarius (tips via Stripe)

One-time tips through **Stripe Payment Links**, with no backend. DayStarius is owned by RADARLADE Solutions; tips are business income, not donations.

1. In the Stripe dashboard, create four Payment Links: **$5**, **$10**, **$25**, and one with **"Let customers choose what to pay"**.
2. For each link, under **After payment**, choose **Don't show confirmation page** and redirect to `https://<your-domain>/#thank-you`.
3. Add the URLs as Cloudflare Pages variables `VITE_STRIPE_TIP_5`, `VITE_STRIPE_TIP_10`, `VITE_STRIPE_TIP_25` and `VITE_STRIPE_TIP_CUSTOM`, then redeploy.

Until those are set, Settings → Support DayStarius says payments aren't connected yet, and the gentle prompt never appears.

**When people are asked** (`src/lib/monetization.ts`):
- Always available from Settings.
- A small, dismissible card after a blessing has been heard to the end, or on a milestone day.
- Never in someone's first week, and at most once every 30 days.

**Events** (`src/lib/events.ts`): `tip_modal_opened`, `tip_checkout_started`, `tip_completed`, `tip_prompt_shown`, `tip_prompt_accepted`, `tip_prompt_dismissed`. They carry no names, dates or messages. They are logged on the device and, when Supabase is connected, written to the insert-only `app_events` table (migration `20261130000000_app_events.sql`).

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
   supabase db push                        # tables, security rules, storage buckets, events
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
