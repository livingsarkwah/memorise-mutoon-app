# Memorise

Learn classical texts (mutoon) by ear: the app plays one segment at a time,
pauses so you can repeat it, plays each verse several times, and tracks your
streak and listening time.

One codebase, three ways to ship it:

| Target | How |
| --- | --- |
| **Android app** (Play Store) | Capacitor wraps the web build (without the CMS) in a native app: `android/` |
| **iPhone** (for now) | Installable PWA: open the site in Safari → Share → *Add to Home Screen* |
| **Website** | The `dist/` folder, on any static host |
| **CMS** for editors | `cms.html` in the same `dist/` folder |

Online features (sign-in and sync, new texts, the CMS, text requests) use
[Supabase](https://supabase.com). The app ships without any texts: they are all
published from the CMS, so the first launch needs the internet. After that the
wording is kept on the device.

## Run it

Needs Node 24 or newer (the Capacitor CLI requires it).

```bash
npm install
```

```bash
npm run dev
```

`npm run build` type-checks and writes the website and the CMS to
`dist/`. `npm run build:android` writes only the learner app, to `dist-android/`.

## How the code is organised

```
src/
  main.tsx              start-up: render the app, register the service worker
  App.tsx               picks the screen for the URL, applies light/dark mode
  router.ts             tiny hash router (#/, #/stats, #/settings, #/play/<id>)
  config.ts             contact email and version

  screens/              one file per screen in the design
    Home.tsx  Statistics.tsx  Settings.tsx  Player.tsx
  components/           small shared pieces (nav, icons, toggle, sheet, reciter list, download)
    brand/              the sun mark, the name, and the mark as progress

  player/
    Recitation.ts       the memorisation loop (segment → pause → repeat → next verse)
    clock.ts            <audio> wrapper, plus a silent clock for samples without audio
    ticker.ts           a timer that keeps its pace in the background
    background.ts       lock-screen controls and playing with the screen off
    useRecitation.ts    connects the loop to React and saves progress/stats

  state/
    store.ts            everything the learner does, saved in localStorage
    stats.ts            streaks, minutes per day, totals
    sync.ts             optional sign-in; merges progress between devices

  data/
    types.ts            the shape of a text package (content.json)
    catalog.ts          all texts: bundled, imported, and published from the CMS
    supabase.ts         the Supabase client (null when not configured)
    importZip.ts        "Import your own text" (.zip → IndexedDB)
    downloads.ts        audio of online texts, downloaded for offline use
    fileStore.ts        tiny IndexedDB wrapper for imported and downloaded files

  cms/                  the editors' CMS (cms.html): texts list, text editor, requests
    api.ts              every Supabase call the CMS makes
    validate.ts         reading uploaded files + the "Before you publish" checks
    align.ts            automatic alignment: fits the segments between the pauses
    AlignmentReview.tsx listen to each segment and correct its times
    Waveform.tsx        the recording as a sound wave to zoom into
    recording.ts        downloads a recording once, to play, draw and align it

  reminders.ts          daily reminder + streak warning (Android app only)
  styles/brand.css      the Memorise brand tokens: colours and fonts, light and dark
  styles/tokens.css     the app's other colours, built on the brand tokens
  styles/app.css        all styling; phones get a tab bar, wide screens a sidebar

public/
  texts/                texts shipped inside the app (none at the moment)
  fonts/                self-hosted Figtree, Bricolage Grotesque, Amiri (OFL)
  icons/                favicon and PWA icons (from the brand kit)
  memorise-sample.zip   example for "Import a zip" (made by scripts/make-sample.mjs)
  manifest.webmanifest  PWA install info
  sw.js                 service worker: offline support

android/                the native Android project (Capacitor); PlaybackService.java
                        keeps a text playing with the screen off
supabase/schema.sql     the database, its access rules and audio storage
```

Progress always lives on the device first. Signing in is optional: it backs
progress up and merges it between devices (furthest verse, every learned verse,
and minutes listened added up across devices).

**Dependencies**: React; Capacitor (`core`, `android`, `local-notifications`) for the
Android app and its reminders; `fflate` to unzip imported texts; `@supabase/supabase-js`
for the online features. Dev only: Vite, TypeScript, the Capacitor CLI.

## Supabase setup (once)

1. Create a project at supabase.com.
2. **Database:** in the dashboard, open *SQL Editor*, paste all of
   `supabase/schema.sql` and run it. It creates the tables, the access rules and
   the `text-files` storage bucket for audio. It is safe to run again.
3. **Sign-in emails send a code, not a link** (links can't open the Android
   app). In *Authentication → Emails*, edit both the **Magic Link** and the
   **Confirm signup** templates: paste in `supabase/emails/magic-link.html` and
   `supabase/emails/confirm-signup.html`. The suggested subject is at the top of
   each file. New learners get *Confirm signup*, returning ones *Magic Link*.
4. **Email sending:** Supabase's built-in mailer only sends a few emails an hour
   and is meant for testing. Before launch, add your own SMTP provider in
   *Authentication → Emails → SMTP Settings* (Resend, Postmark, Brevo, …).
5. **App settings:** copy `.env.example` to `.env.local` and fill in the
   project URL and the *anon / publishable* key from *Project Settings → API*.
   That key is meant to be public; the rules in `schema.sql` decide what it may do.
   Never put the *service_role / secret* key in the app.
6. **Editors:** sign in once at `cms.html` with your email, then in the SQL
   Editor run:

   ```sql
   insert into public.editors (user_id)
   select id from auth.users where email = 'you@example.com';
   ```

Rebuild after changing `.env.local` (`npm run build`, and `npm run android:sync`
for the Android app): the settings are baked into the build.

### Who can do what

| | Anyone | Signed-in learner | Editor |
| --- | --- | --- | --- |
| Read published texts and audio | ✓ | ✓ | ✓ |
| Send a text request | ✓ | ✓ | ✓ |
| Read and write their own progress | | ✓ | ✓ |
| Drafts, publishing, uploading audio, reading requests | | | ✓ |

## The CMS

Open `cms.html` (e.g. `https://your-site/cms.html`, or `http://localhost:5173/cms.html`
with `npm run dev`). For each text an editor:

1. sets the English and Arabic titles and uploads the **base wording** (a
   `content.json`, format below);
2. adds **reciters**: each gets an audio file (max 50 MB) and its **alignment**:
   made in the CMS (see below), or uploaded as an alignment JSON with the start
   and end of every segment, `[[0, 3.2], [3.2, 6.8], …]` (`null` for a segment that
   isn't timed). A reciter who words some verses differently
   gets their own `content.json`; only the verses that differ are kept;
3. checks *Before you publish*, then **Save draft** (learners don't see it) or
   **Publish**. Apps pick the new version up the next time they check for texts
   (at launch, or *Settings → Check for new texts*).

*Requests* lists what learners asked for with *Settings → Request a text*.

Old audio files stay in storage when replaced, so apps still on the previous
version keep working. You can delete old ones in *Storage* in the dashboard.

### Automatic alignment

*Align automatically* (later *Regenerate the alignment*) on a reciter works out
the start and end of every segment in the browser; the audio isn't sent anywhere.
It finds the pauses in the recording and fits the segments between them. It does
not recognise words, so **always check the result by ear**:

1. The segments it is unsure about are listed, along with the start of every
   section. Press *Play* on each, then *Looks right*, or correct it.
2. If a segment plays the wrong line, find its place in the player and press
   *Starts here*, then *Fit again around my changes*: the lines around it follow.
   Times you set or confirmed are never moved.
3. To be exact, *Zoom in* on the sound wave under the player and click or drag to the
   spot. The − / + buttons and the arrow keys move 0.05 s, Shift + arrow 0.01 s.
   Shaded bands show where each segment starts and ends.

Section headings get the speech found between two sections. One the reciter doesn't
say stays without a time.

It works best on poems recited with a breath between segments. Spoken titles and
repeated lines can make it slip by a line until the next clear pause. Measured on a
real recording (Tuhfatul Atfaal, 122 segments timed by hand): 100 were within about
half a second straight away, and correcting 7 segments put the rest right. The
slipped lines are not all marked, so play through the text once before publishing.

## Offline audio

The wording of online texts is always kept on the device; their audio streams. In
the player, under the list of reciters, *Download* keeps that reciter's recording
for offline use. When a new recording is published, a downloaded one is replaced at
the next check for new texts. *Settings → Remove downloaded audio* frees the space.

## The format of a text

Texts are added in the CMS, which takes a `content.json` in this format. A zip of a
`content.json` and its audio can also be imported in the app. To ship a text inside
the app instead, put its folder in `public/texts/<id>/` and its id in
`public/texts/index.json`; a published text with the same id replaces it.

```jsonc
{
  "id": "tuhfatul-atfaal",
  "title": "Tuhfatul Atfaal",
  "titleAr": "تحفة الأطفال",
  "short": "تحفة",               // label on the home-screen tile
  "tone": "teal",                // tile colour: "teal" or "amber"
  "isNew": false,
  "sections": [
    { "title": "Introduction", "verses": [
      { "segments": [ { "ar": "…", "en": "…" }, { "ar": "…", "en": "…" } ] }
    ] },
    { "title": "Kinds of madd", "titleAr": "…",
      "heading": { "id": "h7", "text": "…" },     // optional: read aloud before the section's verses
      "verses": [ … ] }
  ],
  "reciters": [
    {
      "id": "ahmad", "name": "Sheikh Ahmad", "description": "Slow, clear",
      "audio": "ahmad.mp3",                       // file in the same folder
      "timings": [[0, 3.2], [3.2, 6.9]],          // [start, end] seconds per segment, in order
      "wording": { "31": [ { "ar": "…" }, { "ar": "…" } ] }  // optional: verse 31 as this reciter says it
    }
  ]
}
```

Verses are numbered across the whole text. `timings` has one entry per segment,
in reading order. A section's `heading` is a segment too: it comes just before the
section's first verse, is repeated on its own as often as a verse (*Repeat verse*), and shows
the section's `title` as its translation. It isn't a verse, so it doesn't change the
verse numbers. Timings without any entries for the headings still work: the headings
are then played from the end of the line before to the start of the line after. A `wording` override must keep the verse's number of segments;
headings always use the base wording.
A reciter with `"audio": null` plays silently on a 4-second-per-segment clock.

## Android: build and publish on Google Play

You need Android Studio (it brings the Android SDK and Java).

1. **Check the package name.** It is `app.memorise.mutoon` and can never change after
   the first upload. To use another one, change it in `capacitor.config.ts`,
   `android/app/build.gradle`, `res/values/strings.xml` and the `package` line (and
   folder) of the Java files.
2. Copy the web build into the Android project:

   ```bash
   npm run android:sync
   ```

3. Make an upload key once, and keep it safe (losing it means you can't update the app):

   ```bash
   keytool -genkey -v -keystore android/memorise-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```

   Then create `android/keystore.properties` (git-ignored):

   ```properties
   storeFile=../memorise-upload.jks
   storePassword=…
   keyAlias=upload
   keyPassword=…
   ```

4. Build the bundle Google Play wants:

   ```bash
   cd android && ./gradlew bundleRelease
   ```

   The file is `android/app/build/outputs/bundle/release/app-release.aab`.
   Or open the project with `npm run android:open` and use *Build → Generate Signed Bundle*.
5. In the Play Console: create the app, upload the `.aab` to *Internal testing*
   first, then fill in the store listing, content rating, the Data safety form
   and a privacy policy URL. With sync on, the app collects an **email
   address** (for sign-in) and **app activity** (learning progress), both
   optional, used only for app functionality, not shared, and deletable on request.
   Text requests may include an email the learner chooses to give. Play also asks
   for an account-deletion link: point it to your site's `#/settings` page, where
   signed-in learners find *Delete account* (also in the app).
   The app also uses a **foreground service** of type *media playback*, which Play
   asks you to declare (*App content → Foreground service permissions*): it keeps
   the recitation playing, with controls, when the screen is off. Play asks for a
   short video showing it.
6. For every update: raise `versionCode` (and `versionName`) in
   `android/app/build.gradle`, then repeat steps 2 and 4.

The project targets the current Android SDK (minSdk 26), uses the app icon and a
teal launch screen, and drops the exact-alarm permission, which reminders don't need.

## iPhone (PWA) and the website

Upload `dist/` to any static host (Netlify, Vercel, GitHub Pages, Cloudflare
Pages…). It works from a sub-folder too. To let the host build it from the repo:

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Output folder | `dist` |
| Node version | 24 |
| Environment variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

`.env.local` is not in the repo, so without those variables the site is built with
no texts, sign-in or CMS. On an iPhone, open it in Safari, tap
Share → *Add to Home Screen*: it opens full-screen with its own icon and works
offline after the first visit.

Limits of the PWA on iPhone: no daily reminders (the Settings rows are hidden
there), playback may stop when the screen turns off, and iOS may clear its storage if the app goes unused for weeks. A native
iOS app can later be added from the same code with `npx cap add ios` (needs a Mac).

After changing files in `public/sw.js` or anything cached, bump `VERSION` in it.

## Icons

These come straight from the brand kit: the favicon and PWA icons in `public/icons/`
(`apple-touch-icon.png` is the maskable icon at 180 px), and the Android
`ic_launcher.png` and `ic_launcher_round.png`.

`npm run icons` draws the other Android artwork with `scripts/make-icons.mjs`: the
adaptive icon layers, the notification icon and the launch screens. It uses
Playwright's Chromium, which isn't a project dependency: run
`npx playwright install chromium` first if needed.

## Background playback

In the Android app a text keeps playing with the screen off, with controls on the
lock screen, in the notification and on headsets. The loop itself still runs in the
web code; a native foreground service keeps the app awake, also during the silent
pauses, and ends after 10 minutes on pause. On the website the browser shows the
controls and decides how long a page may play in the background.

**Test this on a real phone before release**: play with the screen locked for at
least 10 minutes, use the lock-screen buttons, take a call, and unplug headphones.
Some brands (Xiaomi, Huawei, Samsung…) also stop apps on their own; if so, allow
Memorise to run in the background in the phone's battery settings.
