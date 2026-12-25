# aSTARinUS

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
- **Home count** (`src/components/TimeCount.tsx`): tap the day number at the top of Home to switch it: Day → Hours → Minutes → Seconds, then back to Day. The label changes to match, and four small dots under the age line show which count is on. Hours, minutes and seconds count from midnight on the birth date (no birth time is asked for), so seconds tick live. Each digit rolls up with a quick blur when it changes (none with Reduce Motion). The choice is kept on the phone. A found day from search always shows its Day number.
- **Christmas Day** (`src/lib/christmas.ts`, 25 December): the label above the day number reads "Christmas Day", today's verse is Luke 2:11 (unless it's a milestone or a day that matters to the person), and the morning notification says "Merry Christmas ✦". On the first quiet moment on Home (after 3 seconds, with the app on screen), once a year, the sky dims a little and the four-pointed Bethlehem star rises slowly from the horizon, lands on today's star with the bell and a ring of light, "Merry Christmas · Luke 2:11" appears for a few seconds, and gold stars drift down; it counts as seen only once it has landed. Tapping "Christmas Day ✦" above the number plays it again at any time that day (a line under the card button says so until it has been replayed) (`ArcStar` with `bethlehem`, `GoldSnow.tsx`; none with Reduce Motion). One "✦ Send a Christmas card" pill opens the Christmas card page in a new tab, straight on Make your own card with the person's first name filled in (`/christmas/?make=1&name=First`). (The 9:16 picture card, `renderChristmasCard`, is no longer offered on Home.) Luke 2:11 is in the blessing clip library, so the spoken blessing plays on the day. `?christmas=on` shows it on one phone before the day (and lets the star rise again); `?christmas=off` turns that off, and it stops by itself after 25 December.
- **Christmas card page** (`public/christmas/`, a plain page like Songs, kept out of the app's offline storage): astarinus.com/christmas/?from=Name#m=Message is a signed card (the message rides after "#", spaces as "+", so link previews such as WhatsApp's fetch a short address and still show the picture; older ?msg= links still open) anyone can open, with no app or account. It opens on a sealed red envelope ("Name sent you a Christmas card", "Tap the seal to open"). The tap starts the aSTARinUS soundtrack (the quieter copy on iPhone, which ignores a page's volume; elsewhere it fades in to the app's level), the gold star seal cracks and falls away, the flap opens (gold star lining), the envelope slides to the bottom of the screen and a rough-edged notecard with a gold line rises out of it. Then "Merry Christmas" fades in, the Bethlehem star rises from the right and lands above it, and the app's bell rings. On the card: Luke 2:11 printed in brown italic, then the sender's message and "with love, Name" handwritten, and a small aSTARinUS link at the foot of the card (kept well away from the button below, so it isn't tapped by mistake). **Short links:** when the sender opens the preview, the card is saved (migration `20270104000000_christmas_cards.sql`: the `christmas_cards` table, `create_christmas_card` and `christmas_card`; only a name and a message, no listing) through `functions/api/card.js`, and Send shares astarinus.com/christmas/<7-letter code>. `functions/christmas/[code].js` serves that address with the card filled in and the sender in the link preview ("Rotimi sent you a Christmas card ✨"). Both read the site's Cloudflare variables VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. If saving fails, the card goes as the longer link. It all fits on one screen with no scrolling (the writing shrinks until it fits). The envelope and card are page elements placed by the script each frame (`place(t)`), so the message is real text. The message is plain text, at most 120 letters, with anything like a web link or code removed. "✦ Make your own card" opens a sheet (name, optional message, "Preview my card"); the preview shows their card as the other person will see it, with Edit and Send, which uses the phone's own share options (no app is named; with none, the card link is copied). A ♪ button turns the music off. With Reduce Motion, the card is shown open straight away. The link preview picture is `og.jpg` (1200×630). `?make=1&name=First` (from Home) skips the envelope and opens the card maker with the name filled in. From 20 to 31 December, Profile's Share aSTARinUS sends the Christmas page, and from 1 to 7 January a New Year message.
- **Scripture**: 129 curated KJV (public domain) verses, matched to milestones and life stage.
- **Spoken blessing**: the browser's speech synthesis reads a personalised blessing, and its word boundaries make the stars pulse in time.
- **Share card**: a 1080×1920 PNG built from a snapshot of your star cluster. It opens the native share sheet where available and downloads otherwise.
- **Circle of Blessings**: saves family birthdates locally, ranks their upcoming milestones, and has a one-tap "Send blessing" (share sheet, or WhatsApp as a fallback).
- **PWA**: installable, works offline.

### Hosting (Cloudflare Pages + Porkbun domain)

Cloudflare Pages builds and serves the app straight from GitHub; every push redeploys it.

**Live now:** https://astarinus.com (also still at https://daystarius.pages.dev), deployed from the `claude/chronos-grace-spec-review-u7y8ft` branch, with the Supabase project `aSTARinUS-app` (us-east-1). Database migrations, anonymous sign-in, the `circle-reminders` and `mosaic-gift` functions, their secrets and the 15-minute reminder schedule are all in place. Sign-in links for the admin point at this address.

1. Cloudflare dashboard → **Workers & Pages** → **Create**. On the new "Create an app" screen, click **Continue to Pages** (the Pages workflow), then **Import an existing Git repository** → pick this repository.
2. Build settings:
   - **Production branch**: `main` (or the feature branch while testing)
   - **Framework preset**: None
   - **Root directory**: `chronos-grace`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - Node version comes from `.nvmrc` (22).
3. For cloud features, under **Settings → Variables and secrets**, add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (the public anon key, never the service-role key) and `VITE_VAPID_PUBLIC_KEY`, then redeploy.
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
- **The aSTARinUS voices for every translation**: the same female and male Fish voices read KJV, WEB and BSB (all 1,189 chapters each, in both voices), verse by verse with exact verse timings, recorded once by `scripts/record-bible.mjs --translation <kjv|web|bsb>` into `bible/<translation>/<voice>/<book>/<chapter>.mp3/.json`; each translation's `recorded.json` lists the finished chapters and the app plays them as they arrive. WEB keeps Winfred W. Henson's human reading, and BSB its human narrators (Bob Souer, Barry Hays, David), as a choice (app: Narrator; /bible: Reading voice → Human) and for chapters not yet recorded. The aSTARinUS voice is the default narrator; the old default (Bob Souer) moves to it once (`chronos-grace:bible-bsb-voice`). Recorded on Fish's free model (non-commercial): see Audio costs before launch.
- **Listening**: the **BSB** has free human narration (Bob Souer, Barry Hays, David) from openbible.com, streamed through AO Lab's Free Use Bible API (`bible.helloao.org`) with no key or cost; verses highlight wherever AO Lab publishes timings. KJV and WEB, and "listen from this verse", use the phone's own voice, verse by verse. Either can carry on into the next chapter.
- Search covers the whole translation; exact phrases rank first, and `"quoted phrase"` searches exactly.
- "Read in the Bible" on the home card opens today's verse.
- **Read | Scroll**: new visitors start in Scroll (people who read before it existed stay in Read until they switch). Scroll shows the chapter as full-screen cards of 1–3 verses that belong together (`src/lib/scrollCards.ts`, `src/components/bible/ScrollCards.tsx`). Swipe up for the next card. Double-tap highlights gold (private, on the device). The rail is Highlight · Like · Share; Share makes the 9:16 image, sends to the Circle, copies the words or changes the highlight colour. With **Hands-free** on, the cards follow the reading aloud. Each chapter ends on a calm card (chapter complete, % of the Bible, chapters today, highlights, today's plan) with "Next" and "That's enough for today".
- **Likes** (migration `20261229000000_verse_likes.sql`, `src/lib/verseLikes.ts`): one like per person per verse, shared across everyone. Only totals are public, never who liked, and a total shows from 10 likes ("Loved by 120"). Likes work offline and are sent later; a chapter's totals are one small read. Each account can add up to 300 likes a day.
- **Bible journey**: a chapter counts as read once you reach its end after a fair reading time (about a second per verse, 8–45 seconds), and as heard once it's listened to from start to end. The percentage is weighted by verses (31,102 in all), shown on the You tab and in the book picker, with finished chapters marked.
- **Psalm titles** (WEB) appear above their psalm in small caps.
- **Send to Circle**: send a verse card ("For Ayo") to someone in your Circle of Blessings.
- **Narration voice**: female or male, using the phone's own voices (free, offline).
- A small **Day badge** sits on the Bible, Circle and You tabs.
- **Journeys**: one combined percentage (a chapter counts once, read or heard, in either translation). "Start a new journey" resets to 0% and keeps past journeys. **Days in the Word** counts days with at least one finished chapter. A thin progress line sits under the Home card.

#### Audio costs: zero by design

No listen ever triggers a paid recording. The Bible uses free human recordings (BSB) or the phone's voice. Fish Audio is reserved for the blessing pieces and approved admin content, each recorded once (on Fish's free model while building) and shared by all users from Cloudflare R2.

**How the recorded blessing works**
- Every piece of a blessing (greetings, day lines, 129 verses, prayers, closings, a line for each milestone up to day 40,000) is recorded once in each voice: 258 pieces, about 26,000 characters, 516 clips. The list is `src/lib/clipLibrary.ts`.
- A clip's file name is a fingerprint, sha256 of [words, model, voice, settings] (`src/lib/clips.ts`). Phones work out the same fingerprint and fetch `clips/<fingerprint>.mp3` from the public R2 bucket. Editing a line, or changing the voice or model, simply means a new recording.
- The phone fetches today's pieces, decodes them and plays them back to back through one analyser, so the stars pulse with the voice. If any piece isn't recorded, it uses the phone's own voice instead. Clips are kept offline after the first listen.
- `voices.json` in the bucket says which Fish model and voices the library uses.
- **iPhone and iPad** play the blessing and the home music through plain `<audio>` elements, not Web Audio: after another app (Instagram, a call) has had the sound, iPhone can keep Web Audio silent for the page, while media elements keep working. The blessing's pieces are joined into one WAV on the phone (the stars pulse from its measured loudness), and the music plays `ambient-quiet.mp3` (the same track at 0.14 volume, since iPhone ignores a page's volume) and pauses, rather than fades, under a blessing, a song or a chapter, and in the background. So the music still sounds softly under a blessing (as it does elsewhere), a 90-second copy of the track (`ambient-bed.mp3`, mono, about 700 KB) is mixed into the joined blessing at the same low level (0.14 × 0.15), only when the music is switched on; if it can't load, the blessing plays voice only. The landing bell of the shooting star is played the same way on iPhone: a small WAV made on the phone (`chimeWav` in `lib/chime.ts`), through its own `<audio>` element that the first tap starts on silence. Under a chapter read aloud, iPhone plays a second, quieter copy of the music (`ambient-under.mp3`, the track at 0.03) on its own element while the chapter plays (`lib/bibleMusic.ts`); tested on a real iPhone with the screen locked, chapter to chapter, lock-screen controls and another app playing. `#test-bible-music-off` turns it off on one phone.
- Pay-once safeguards (migration `20261205000000_audio_clips.sql`): before recording, a clip is checked in R2 and claimed in `audio_clips`, so it is never recorded twice, even by two runs at once. Every attempt is logged in `audio_log`. Each day has a limit (`AUDIO_DAILY_CAP_BYTES`, default 200,000 bytes of text), a clip that fails 3 times is left alone, and at most 4 Fish requests run at once.
- **Recording the library**: `node scripts/record-clips.mjs --dry-run` shows what's missing; run it without `--dry-run` to record. `--set-voices --model s2.1-pro-free --female <id> --male <id>` publishes `voices.json`.
- **Admin content**: approving a blessing line or scheduled verse calls the `record-content` function (admins only), which records it in both voices and marks it recorded.
- R2: bucket `daystarius-audio`, public at `https://audio.astarinus.com` (custom domain; the rate-limited `https://pub-40b9eff41d914c1d9469bf85148a4062.r2.dev` still works), readable by `astarinus.com`, `www.astarinus.com` and `daystarius.pages.dev` (CORS). Supabase secrets: `FISH_API_KEY`, `CLOUDFLARE_API_TOKEN` (R2 edit), `CF_ACCOUNT_ID`, `R2_BUCKET`, `AUDIO_PUBLIC_BASE`, `AUDIO_DAILY_CAP_BYTES`.
- The free model (`s2.1-pro-free`) is for non-commercial use. Before launching publicly or taking tips, switch `voices.json` to a paid model and re-record. The whole library costs about $0.80 once at $15 per million bytes.

**Translations**: KJV and WEB come from npm packages. **BSB** text, Psalm titles and narrator links are downloaded from `https://bible.helloao.org/api/BSB/complete.json` at build time (cached in `node_modules/.cache/daystarius`; if the download fails, the build continues without BSB). Inside a proxied sandbox, run the build with `NODE_USE_ENV_PROXY=1`.

### Circle invites (friends add their own birthday)

"Invite them to add it" in the Circle tab creates a one-use link (valid 30 days, migration `20261202000000_circle_invites.sql`). The friend opens `#/circle-invite/<id>` with no app or sign-in, agrees, and adds their birth date. They get a private `#/circle-remove/<token>` link to take it back at any time.

The full date stays on the server. The inviter's device receives only month, day and whether today is a milestone day (computed server-side with the same rules as the app), never the year, day count or milestone name. Blessings for any Circle member can be sent only on a milestone day or birthday. Your own milestones can be shared only on the day they arrive.

More Circle features (migration `20261204000000_circle_more.sql`):

- **Today and tomorrow**: the top of the Circle tab lists birthdays and milestone days happening today or tomorrow. This works on every phone, with no setup.
- **Day-before reminders** (web push, free to send): "Remind me the day before" sends a notification around 7 pm local time the evening before. The device uploads only a date and a line of text for each upcoming day, never a birth date. For friends who shared through an invite, the server works the days out itself. On iPhone, push works only once aSTARinUS is added to the Home Screen (iOS 16.4+), and the app says so.
- **Joined notices**: when an invited friend adds their birthday, the Circle tab shows "Ayo joined your Circle" with a one-tap thank-you, and a push notification is sent if reminders are on.
- **Invite back**: after a friend shares their birthday, their thank-you page offers "Start and invite Rotimi back". Once they open aSTARinUS, their Circle offers a ready-made invite.
- **Several invites at once**: add as many people as you like (up to 12) and share one message, for example to a family WhatsApp group. Each person has their own link, so each one agrees for themselves.
- **Both ways in one step** (no database change; uses `circle_connect_accept`): the invite form has "Let them see my birthday too", ticked by default (day and month only). The friend's page then says they'll see the inviter's birthday too, and one tap puts each of them in the other's Circle, so nobody sends a second invite. A new person's aSTARinUS is set up from the same form (name and birth date saved as their profile). Someone already using the app on that phone is recognised and doesn't need to sign in; the sign-in box only appears for people who opened the link outside the Home Screen app, with help if their account has no email. "Not you?" (someone else's phone) stays one-way. Untick the box, or old invites, and it works one-way as before.
- **Group blessing for someone in your Circle**: within 30 days of their birthday or milestone day, "Gather a group blessing" creates a Group Audio Mosaic. The organiser shares one link with family and friends. On the morning of the day, the person being celebrated opens a private gift link (`#/gift/<token>`) to hear every blessing. Before then the gift page only says when it opens.

### Admin (the aSTARinUS team)

Open the app's address with **`?admin`** (e.g. `https://<your-domain>/?admin`). Sign-in is by a 6-digit email code, with no passwords: type or paste it on the admin screen (the iPhone keyboard offers it from Mail). The email also has a link, but a link opens the browser, which keeps a separate sign-in from an app on the Home Screen, so on a phone use the code.

- **Layout**: a bottom bar with **Dashboard · Churches · Content · Gifts · More**. Content holds Verse picks, Announcements and Blessings, all for everyone; More holds Team (who can open the admin), Activity, a link to the church site, and Sign out. Pastors no longer use this admin (an old pastor sign-in is sent to the church site).
- **Publishing**: draft → published → retired. Every change is logged under **Activity**, including church changes (added, paused, posts taken down).
- **Churches**: add a church with its city and first leader (you get a ready-made invite message to send them; no email is sent automatically). Each church shows Active (a leader has signed in), Invited or Paused. Pausing hides its posts and stops its leaders posting. **Church posts** lists every church post with **Take down** / **Put it back**.
- **Listen** previews any item with the device voice (free) before approving.
- **Credit**: tick "Show my name" and the app shows the credit line saved for you on Team.
- **Songs on the Dashboard**: *Song listeners per day* (14 days) and *Songs · last 7/30 days* (plays and different people per song). A play counts once a song has actually played for 30 seconds (seeking doesn't count), in the app's Songs tab or on the `/songs` page; each sends one `song_listened` event (`where: "app"` or `"page"`). People are counted by phone/browser. The Songs page gets the Supabase address and public key filled in at build time (`songsPageConfig` in `vite.config.ts`). Song details are kept for 60 days, so the card has no all-time total.
- **Recording**: approving a blessing line or verse pick asks the `record-content` function to record it with Fish (not deployed yet; items show "recording queued").

### Church site (pastors and church leaders)

**astarinus.com/church** is its own page and Home Screen app ("Church"), with its own sign-in (6-digit email code). Only emails added as leaders of a church get in; they never see the admin.

- **Home**: followers and new this week, what is showing now, and **A word from your pastor** (text, up to 200 characters).
- **Posts**: announcements go straight out to that church's followers only (title, message, up to 3 Bible passages, first and last day, up to 60 days). Passages can be typed or pasted together ("John 1:1, James 5:13–16"); each is checked, tidied and shown with its opening words. Edit, end early or post again. The one big "+ New announcement" button sits in the Showing now card on Home; Posts has a small "+ New".
- **Support** tab: gift/support aSTARinUS with the same Stripe links as the app (monthly $3/$5/$10 or once $5/$10/$25/own amount, in CAD), opened in a new page so the church site stays open. Giving is never needed to post.
- **Invites by email:** adding a church, "Email invite" in the admin and "+ Invite a leader" on the church site email the leader a branded invite (Supabase function `church-invite`, through Resend; only to someone already a leader of that church; one per address every 10 minutes; logged as `church:invite_sent`). "Copy" still gives a message to paste.
- **First sign-in:** the code email is aSTARinUS-styled for new emails too, with church wording when the sign-in comes from /church (Supabase Auth email templates, `{{ if eq .RedirectTo ".../church/" }}`). The first time a leader signs in they see a welcome, then a "Get started" checklist on Home (details, word, first post, invite page) that ticks itself off and can be hidden. The admin's Activity log notes "signed in for the first time" (migration `20270103000000_church_welcome.sql`).
- **Church details** (Church tab, optional): address, website and service times, for the church's page in the app once following opens. The admin sees them on the church's page. A post the admin took down can't be edited.
- **Invite**: the church's follow link (`/c/<church>`) and QR code, made on the device. **Following is not switched on in the app yet**: Profile shows a greyed-out "Follow your church · Coming soon" card, and church posts and words don't appear in the app until it is.
- **Church**: name, city, how posts are signed, and other leaders who may post (any leader can add or remove others, but not themselves).
- Tables `churches`, `church_leaders`, `church_posts`, `church_follows` (migrations `20261231000000_churches.sql` and `20270101000000_church_details.sql`): leaders can only read and write their own church; the admin reads all, pauses churches and takes posts down. Text only, so no recording costs.

**One-time setup** (migration `20261203000000_admin_content.sql`):
1. In Supabase, enable the **Email** sign-in provider and add `https://<your-domain>/?admin` to the allowed redirect URLs.
2. Add yourself as admin in the SQL editor: `insert into public.staff (email, role, display_name) values ('<your email>', 'admin', '<your name>');`
3. Invite pastors from **Team** in the admin.

### Following a church (in the app)
Built, but **switched off for everyone** (step 1). To try it on one phone, open `astarinus.com/?churches=on` there (and `?churches=off` to switch it off again). Step 2 sets `FOLLOWING_FOR_EVERYONE = true` in `src/lib/churchFollow.ts`.
- **Finding a church:** the church's link or QR code (`astarinus.com/c/<church>`, forwarded by `public/c/index.html` and `public/_redirects` to `#/c/<church>`), or Profile → Your churches → Add a church (search by name or city; only churches added in the admin, and active). Following is always confirmed in a sheet that says the church only sees how many follow.
- **Up to 3 churches** per person (checked in the database too).
- **Home:** one church card at a time ("1 of 2"; swipe or › for the next, × to hide); tap for the post with up to 3 passages, each opening the Bible tab. While a church card shows, the admin announcement waits.
- **Today's details:** the most recently updated word from a pastor, under the verse.
- **Your churches:** "1 new" badges, Posts on Home on/off (muted posts wait there), About (address with directions, service times, website, the word), Recent posts, Unfollow (the church isn't told).
- No email needed; follows belong to the device's account (an email account keeps them on a new phone), and erasing the account removes them.
- Database: migration `20270102000000_church_following.sql` (`church_public`, `church_search`, `my_church_feed`, the follow limit and guard).

### Bible site (astarinus.com/bible/)
Only the Bible, in white, grey and black, with the aSTARinUS soundtrack softly underneath. Its own page (`bible/index.html`, `src/bible-main.tsx`, `src/components/bibleSite/`) and Home Screen app (`public/bible.webmanifest`). No sign-in: the place you're reading, translation and text size are kept on the phone (`astarinus-bible:place`). Design: `docs/mockups/bible-site-*`.
- **Scroll:** one card of 1–3 verses at a time (the app's `makeCards`); swipe up for the next; the last card offers the next chapter. Tap the chapter name to choose a book and chapter. The verse sits centred above the Highlight · Share · Support row; the soundtrack is turned on and off in Set up only.
- **Listen:** the chapter's recording (KJV and WEB in the aSTARinUS voices, or WEB's human reader; BSB's human narrators), using the app's player (`readChapterHuman`), carrying on through the book. The thin ring fills as the chapter is read and turns slowly while it plays; it stops when paused. The verse being read shows underneath (where the recording has verse timings), and the Scroll cards follow it.
- **Set up:** translation, text size, colours (Day: black on white; Night: the same reversed, white on black — `data-theme="night"` swaps the tokens in `bibleSite.css`, set before first paint from `astarinus-bible:theme`), reading voice (KJV), and soundtrack on or off (the same `ambient` player as the app, lower under the voice; on iPhone the quieter copy).
- **Under each verse:** Highlight, Share, Support.
  - Highlight marks the card's verses in grey, kept on the phone (`astarinus-bible:highlights`, keys `book:chapter:verse`).
  - Share uses the phone's share menu (or copies) with the verse text and a link `astarinus.com/bible/?ref=John%203%3A16` that opens at that verse.
  - Support opens a gift sheet: Monthly (3/5/10, chosen first, as in the app) or Once (5/10/25 or another amount), using the app's Stripe links (`lib/monetization`), plus "Manage a monthly gift".
- Long cards shrink to fit at the larger text sizes (never below 14px).
- **Reading counted** like the app's: a chapter is read once its last card has been on screen 4 seconds, or heard when its recording finishes (`markChapter` in `lib/bibleProgress`, the same on-phone record the app uses, so the same browser shares one record; the iPhone Home Screen app keeps its own). The chapter grid shows a dot on read chapters and a done/total count; the book list shows counts (✓ when finished); Set up shows the % of the Bible.
- **Swipe out with focus blur** (Scroll; design `docs/mockups/bible-swipe-feel*`, idea 1): one verse at a time as plain text. Swiping up, the verse moves with the finger and slides off the top, blurring and fading; the next rises from below, soft at first and sharp as it lands. The swipe is our own (not the page's scroll), so there's no jitter: on letting go it glides one verse on or back in a single eased motion (~0.42 s, ease-out), chosen by distance (15% of the screen) or a flick; mouse wheel, arrow keys and hands-free reading glide the same way (`depth()` and `glide()` in `BibleSite.tsx`). While a chapter is read aloud (Listen), Scroll follows the voice: exact verse timings for the aSTARinUS voices; for human readings without timings (Winfred W. Henson, some BSB narrators) the player estimates each verse's start from its length and the recording's length (`verseLengths` in `readChapterHuman`), so the verses still move along (the main app's highlight follows the same estimate). Highlight · Share · Support is one fixed row under the verses (it stays still while they move) and acts on the verse in the middle. (Replaced the earlier depth-stack cards, `docs/mockups/bible-depth-cards*`.)
- **Reading star** (`ReadingStar.tsx`; design `docs/mockups/bible-star-*`): a small glossy star in the top-right corner that grows with the chapters read — Asleep (0), Waking (1+), Glad (100+), Shining (500+), with warmer colour, a wider smile and a livelier bounce; it blinks every few seconds. Three days or more without a chapter, it looks a little sad ("Missed you") but never goes back to sleep. Tap it for a sheet with the big star, chapters, how many to the next stage, days in a row, today and % of the Bible. When a chapter counts while reading in Scroll, the star jumps for joy in a full-screen moment ("Mark 2, read", with Next or Stay here); while listening it just jumps in the corner. **Tap reactions**: in the sheet the big star greets you, and each tap plays a different reaction (wink, spin, giggle hops, shy blush; asleep it just stirs). **Big moments** (a whole book finished, a new stage, every 100 chapters) get a somersault and gold confetti, "Obadiah, finished", with Next carrying on into the next book. **Sleepy star**: 10 pm–5 am on the phone's clock it wears a nightcap, sways slowly, yawns and dozes ("z z z"), glowing in Night colours; tapping wakes it for a reaction. Concept: `docs/mockups/bible-star-play.mp4`. Respects reduced motion.
- The app's Bible tab links here in small print at the end of each chapter (Scroll's last card and the end of Read): "Just the Bible, nothing else: astarinus.com/bible" (`components/bible/BibleSiteLink.tsx`), opening at the same chapter and translation (`?ref=John%203&t=kjv`).
- The app's service worker never answers `/bible/` with the app's page (`navigateFallbackDenylist`); Bible text is fetched from `/bible/<translation>/<book>.json` at the site root.

### Ambient sound

A very quiet background loop. Drop the track in as **`public/audio/ambient.mp3`** (see `public/audio/README.md`); volume and fades are set in `src/lib/ambient.ts`. Until the file exists, the sound controls stay hidden.

- Starts after the first tap (browsers require it) with a 4-second fade-in, and loops with no gap.
- On iPhone it uses the "ambient" audio session: the silent switch mutes it, and it plays alongside the user's own music instead of stopping it.
- Drops to about 15% while a blessing speaks, then eases back; pauses when the app is in the background.
- On by default; a speaker icon in the header and a switch in Settings turn it off (remembered per device).
- Cached with the app for offline use.

### Support aSTARinUS (tips via Stripe)

One-time tips through **Stripe Payment Links**, with no backend. aSTARinUS is owned by RADARLADE Solutions; tips are business income, not donations.

1. In the Stripe dashboard, create four Payment Links: **$5**, **$10**, **$25**, and one with **"Let customers choose what to pay"**.
2. For each link, under **After payment**, choose **Don't show confirmation page** and redirect to `https://<your-domain>/#thank-you`.
3. Add the URLs as Cloudflare Pages variables `VITE_STRIPE_TIP_5`, `VITE_STRIPE_TIP_10`, `VITE_STRIPE_TIP_25` and `VITE_STRIPE_TIP_CUSTOM`, then redeploy.
   Monthly gifts: three recurring Payment Links (CAD 3/5/10 a month, `VITE_STRIPE_MONTHLY_3/5/10`) and the Stripe customer portal login link (`VITE_STRIPE_PORTAL`, shown as "Manage my monthly gift"). The first monthly payment comes through the same `checkout.session.completed` webhook, so monthly givers get the violet heart too.

Until those are set, Settings → Support aSTARinUS says payments aren't connected yet, and the gentle prompt never appears.

**When people are asked** (`src/lib/monetization.ts`):
- Always available from Settings.
- One quiet line at the foot of the **Sunday letter** (never a separate email): "aSTARinUS is free for everyone. If it blesses you, you can support aSTARinUS." It links to `astarinus.com/#support`, which opens Support (tracked as `tip_modal_opened` with source `email`). Sent by `supabase/functions/email-notify` (`layout({ support: true })`).
- A small, dismissible card after a blessing has been heard to the end, or on a milestone day.
- Never in someone's first week, and at most once every 30 days.

**Events** (`src/lib/events.ts`): `tip_modal_opened`, `tip_checkout_started`, `tip_completed`, `tip_prompt_shown`, `tip_prompt_accepted`, `tip_prompt_dismissed`. They carry no names, dates or messages. They are logged on the device and, when Supabase is connected, written to the insert-only `app_events` table (migration `20261130000000_app_events.sql`).

### Blessed Giver (thanking people who give)

A gift puts a violet heart beside the giver's name on Profile: it pulses for 7 days with "Thank you for your gift ♥", then stays still for good with "Blessed Giver". Tapping it opens a card (date, 2 Corinthians 9:7). The next blessing opens once with a spoken thank-you and Hebrews 6:10 (recorded in both voices). Only the giver sees it; amounts are never shown. Givers aren't asked to give again for 30 days. (`src/lib/gifts.ts`, `src/components/GiverHeart.tsx`, migration `20261222000000_gifts.sql`.)

- **Admin:** Gifts → record a gift by the giver's email (for transfers or cash).
- **Stripe (off until set up):** the app adds `client_reference_id=<account>` to each Payment Link. In Stripe → Developers → Webhooks, add `https://<project-ref>.supabase.co/functions/v1/stripe-webhook` for `checkout.session.completed`, then `supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...`. Until then the function answers 503 and records nothing.

### Cloud features (Supabase)

These switch on automatically when the Supabase settings below are present. Without them, the app runs fully on-device.

- **Group Audio Mosaic**: within 30 days of a milestone, a milestone card offers **Create blessing link**. Friends open `…/#/bless/<id>` in any browser with no install or login, then record a 10-second voice note or share a verse. Everything stays sealed until 6:00 am local time on the milestone date. Postgres row-level security enforces the seal, not the app.
- **Identity**: owners are Supabase *anonymous users* tied to their device, so there's no login screen.

#### One-time setup

1. In the Supabase dashboard, go to **Authentication → Sign In / Providers** and enable **Anonymous sign-ins**.
2. From `chronos-grace/`, using the [Supabase CLI](https://supabase.com/docs/guides/cli):
   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push                        # tables, security rules, storage buckets, events
   ```
3. Copy `.env.example` to `.env.local` and fill in the project URL and **anon** key (Project Settings → API). Then rebuild.
4. **Reminders (web push).** Generate a key pair once with `npx web-push generate-vapid-keys`. Put the **public** key in `.env.local` as `VITE_VAPID_PUBLIC_KEY`. Then set the server secrets and deploy the two functions:
   ```bash
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=https://astarinus.com CRON_SECRET=<any long random text>
   supabase functions deploy circle-reminders
   supabase functions deploy mosaic-gift
   ```
   Then schedule the reminder job every 15 minutes. In the SQL editor, enable the `pg_cron` and `pg_net` extensions and run:
   ```sql
   select cron.schedule('circle-reminders', '*/15 * * * *', $$
     select net.http_post(url := 'https://<project-ref>.supabase.co/functions/v1/circle-reminders',
                          headers := jsonb_build_object('x-cron-secret', '<the same CRON_SECRET>'))
   $$);
   ```

The security rules are tested on plain Postgres with stand-ins for Supabase's `auth` and `storage` schemas (`supabase/tests/`):
```bash
psql -f supabase/tests/stub_supabase.sql -f supabase/migrations/*.sql -f supabase/tests/rls_test.sql
```

Not built yet: syncing the Circle of Blessings between devices.
