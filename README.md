# Tabiyui

**旅結 (tabi + yui): "bound together by travel."** Post a trip, swipe on other people's trips, pick your crew, and chat.

## Run it
```
npm install
npm run dev
```
Open http://localhost:5173. On your phone (same Wi-Fi), open http://YOUR-PC-IP:5173.

## Turn on Google sign-in (the only way to sign in)
1. Create a free project at https://supabase.com.
2. Authentication → Sign In / Providers → **Google** → enable it. Paste a Google OAuth Client ID and Secret
   (Google Cloud Console → APIs & Services → Credentials → OAuth client ID → Web application).
   Add the callback URL Supabase shows you to the Google client's "Authorized redirect URIs".
3. Authentication → URL Configuration: add `http://localhost:5173` (and your live URL later) as a redirect URL.
4. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (Project Settings → API). Restart `npm run dev`.

Without keys, the sign-in screen explains that Google isn't connected yet. While developing locally
there's a "Preview without signing in" link; it is removed from production builds (`npm run build`).

## What works
- Google-only sign-in, then a traveler profile (photo, age 18+, city, bio, travel vibes)
- Post a trip: destination, country, dates, crew size (2–10), budget, vibes, cover color or photo
- Discover: swipe deck sorted by vibe match (drag, buttons, or arrow keys)
- **Near me first:** trips whose host or crew live in your city, then your country, then a short flight away,
  come first. Faraway trips still show further down, or switch to "Best match". Home city is picked from
  a real place search (Open-Meteo geocoding, free, no key).
- Hosts swipe on people who ask to join, and see how far away each one lives
- **Crew chat opens as soon as the first person joins**, and the trip closes when it's full
- **Getting there** tab in every trip: the crew grouped by departure airport, with flight searches pre-filled
  (airport codes, dates, number of travelers) on Google Flights and Skyscanner. Members log their flight and
  landing time, people landing within 2 hours are told to share a ride, and locals are shown as "already there".
  Stay links (Booking.com, Airbnb) search for the whole crew, plus tours (GetYourGuide, Viator).
  Searches can be shared to the chat, and links in chat show as buttons.
- **Affiliate IDs:** put yours in `AFFILIATE` in `src/links.js` (Booking.com `aid`, GetYourGuide `partner_id`,
  Skyscanner associate ID). Payment always happens on the partner's site.
- Light and dark mode, sidebar on desktop, bottom bar on phones, installable as an app

### Safety
- **Verification gate:** nobody uses the app until they pass Google sign-in, a live selfie doing a random pose,
  and a photo of a passport, national ID or driver's licence. A person reviews it (`src/screens/Verify.jsx`).
  Verified people get a blue tick. In this local preview a pretend reviewer approves after about 9 seconds.
- Report (people, trips, messages) and block (hides each other's trips, profiles and messages)
- Women-only trips (needs gender on the profile) and an age range per trip
- Safety section on your profile: verification status, emergency contact, blocked list, tips

### Community
- **Travelers** tab: photo albums from past trips, people you might travel with, follow buttons
- Profiles with trip albums, upcoming hosted trips, followers and following
- Following a host means you're notified when they post a new trip
- **Invite links:** share `/?trip=<id>` or `/?u=<id>`. The link survives the Google sign-in redirect

### In each trip
- Tabs: **Chat**, **Plan** (shared day-by-day itinerary anyone in the crew can edit), **Getting there**, **Photos**
- Chat: photos, voice notes (up to 60s), polls, clickable links, report a message
- Voice and video calls: the call screen uses your real camera and mic

### Discover
- Swipe or **Map** view (Leaflet + OpenStreetMap, free), **Filters** (dates, region, budget, crew size, vibes,
  people you follow, women-only), and **Saved** trips (bookmark on any trip, listed in My trips)
- Notifications page with a bell badge, plus device alerts when the app is in the background

## Backend (Supabase)
Signed in with Google, all data lives in Supabase: Postgres tables with row level security, Realtime for
live chat and updates, and Storage for photos, voice notes and ID checks. `src/sync.js` loads the data,
writes each change, and applies other people's changes live. The tables, security rules, server functions
and storage buckets are all in `supabase/schema.sql` (run it in the SQL Editor; it is safe to run again).

Without signing in, `npm run dev` offers a local-only preview with demo travelers.

### Setup checklist
1. `.env` (and the same two variables in Vercel → Project → Settings → Environment Variables):
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Supabase → Project Settings → API keys).
   The anon key is public by design; never put the service_role key in the app.
2. Supabase → Authentication → Sign In / Providers → **Google**: paste the Client ID and Client Secret
   from Google Cloud (APIs & Services → Credentials → OAuth client ID, type Web application,
   authorized redirect URI `https://<project>.supabase.co/auth/v1/callback`). Email sign-up is turned off.
3. Supabase → Authentication → URL Configuration: set Site URL to the live address and keep
   `http://localhost:5173/**` and `https://tabiyui*.vercel.app/**` (plus any custom domain) as redirect URLs.
4. Make yourself an admin after signing in once (SQL Editor):
   `insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';`
   Admins see a **Safety team** panel on their profile to approve identity checks and read reports.

### Calls
Voice and video calls connect phones directly (WebRTC; `src/rtc.js`). Supabase Realtime only carries the
setup messages and who is on the call; audio and video never pass through it. Only members of the trip's
crew are connected. Up to about 6 people per call works well. Most networks connect with the free STUN
servers built in; strict networks (some mobile carriers, offices) also need a TURN relay. Add
`VITE_TURN_URLS`, `VITE_TURN_USERNAME` and `VITE_TURN_CREDENTIAL` in Vercel (for example from Metered or
Cloudflare) and redeploy.

### Push notifications
Alerts reach phones even when Tabiyui is closed. People turn them on in **Notifications → Turn on**
(on iPhone, Tabiyui must first be added to the Home Screen; iOS 16.4 or later).
- New rows in `notifications` and `messages` fire database triggers (`supabase/schema.sql`) that call the
  `push` Edge Function (`supabase/functions/push`), which sends to every phone saved in `push_subscriptions`.
- Pushed: chat messages (to the crew), incoming calls, join requests, accepted/declined, new followers,
  new trips from people you follow, verification results. Blocked people's messages are not pushed.
- Setup: Edge Functions → Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; Vercel:
  `VITE_VAPID_PUBLIC_KEY` (same public key). Make a key pair with `npx web-push generate-vapid-keys`.
  Keep "Verify JWT" on for the function; the triggers send the public anon key.

### Not built yet
- **Automatic ID checks:** a KYC provider (Smile ID, Persona, Veriff; paid) can replace manual review.

## Code map
- `src/sync.js`: Supabase load, write and live updates
- `supabase/schema.sql`: database tables, security rules, storage
- `src/config.js`: app name, vibes, budgets, countries, cover colors
- `src/auth.js`: Google sign-in via Supabase
- `src/store.js`: data and actions
- `src/geo.js`: distances and the near-you ranking
- `src/components/ui.jsx`: buttons, badges, avatars, cards (shadcn-style)
- `src/screens/`: SignIn, ProfileForm, Discover, PostTrip, MyTrips, Chats, Profile

## Visa info, reviews, reminders

- **Visa rules** come from the [Passport Index dataset](https://github.com/ilyankou/passport-index-dataset) (built from passportindex.org, MIT licence).
  The `visa-sync` Edge Function copies it into `visa_rules` every Monday (pg_cron job `tabiyui-visa-sync`), logs each change in
  `visa_changes` and alerts people whose passport is affected. Run it by hand any time:
  `curl -X POST https://<project>.supabase.co/functions/v1/visa-sync -H "Authorization: Bearer <anon key>"`.
- **Trip reminders** (a week and a day before) and **"rate your crew"** alerts (the day after a trip) come from
  `daily_trip_alerts()`, run every morning by pg_cron (`tabiyui-trip-alerts`).
- **Dream places**: posting a trip alerts everyone who picked that country (trigger `dream_on_trip`).
- **Reviews** live in the `reviews` table. Checklists and expenses are stored on the trip itself.
- SQL for all of this: `supabase/features.sql` (also appended to `schema.sql`).
- **Trip ideas** (`ideas`, `idea_interest`): a post with no dates ("Zanzibar in March, anyone?"). People tap "I'm in";
  the poster can turn it into a trip, which alerts everyone interested.
- **Safety check-ins** (`checkins`): a timer you set before a meetup. `checkin_alerts()` runs every minute (pg_cron
  `tabiyui-checkins`) and alerts you when it runs out, then again 20 minutes later.
- SQL for ideas and check-ins: `supabase/ideas-safety.sql` (also appended to `schema.sql`).
