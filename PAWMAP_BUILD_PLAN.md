# PawMap: Rebuild Plan (React + Supabase)

*The technical plan that follows [PAWMAP_PURPOSE_PLAN.md](PAWMAP_PURPOSE_PLAN.md) and [PAWMAP_ENGAGEMENT_PLAN.md](PAWMAP_ENGAGEMENT_PLAN.md), built on the design system in [frontend/styleguide.html](frontend/styleguide.html). Written 13 December 2026.*

**The rule for every build decision:** a screen, table or job must do one of three things: produce **useful evidence**, get **help to an animal**, or **show a contributor their impact**. If it doesn't, it waits.

---

## 0. Before writing any code

1. **`.env` is still tracked in git** (`git ls-files` lists it), with the old Appwrite key and Flask secret. Rotate or delete that Appwrite key and project, then `git rm --cached .env` and add `.env*` to `.gitignore`. The key stays in history, so rotation is the real fix.
2. **Start fresh on a branch** (`rebuild`). Delete `backend/` and the old `frontend/js`, `index.html`, `login.html`, `register.html`, `main.css`, `map.css`. Git history keeps them.
3. **Keep the design work.** These move into the new app unchanged: `pawmap-tokens.css`, `pawmap-components.css`, `pawmap-icons.svg`, `brand/icons-extra.svg`, `logo.svg`, `favicon.svg`, the Caveat font, and `styleguide.html` (as a reference page).
4. **Move the three plan docs into `docs/`.**

---

## 1. The stack (all free to start)

| Layer | Choice | Why |
|---|---|---|
| App | **React 19 + Vite, plain JavaScript** (JSDoc comments where types help) | Fast builds, small output, no TypeScript step |
| Routing | **React Router 7** | Nested layouts per role (public, volunteer, org, official) |
| Server state | **TanStack Query** | Caching, retries, offline-friendly refetch |
| Forms | **react-hook-form + zod** | Small, fast on cheap phones, same schemas validate the offline outbox |
| Styling | **The existing `pm-` design system** (CSS variables + component CSS), wrapped in thin React components | It's already built and matches the logo. No Tailwind, no UI kit |
| Map | **MapLibre GL JS** with **OpenFreeMap** vector tiles (free, no key) and a custom PawMap map style | Vector tiles can be restyled in brand colours (cream day map, teal night map). Hex heatmaps render on the GPU. Fallback: Protomaps PMTiles on Cloudflare R2 |
| Place search | **Photon** (OSM, allows search-as-you-type) with Nominatim as fallback | Free; Nominatim's policy forbids autocomplete |
| Backend | **Supabase**: Postgres + **PostGIS**, Auth, Storage, Realtime, Edge Functions, `pg_cron` | One free service covers it all. PostGIS makes area stats, distance and privacy blurring simple SQL |
| Offline | **vite-plugin-pwa** (Workbox) + **Dexie** (IndexedDB) outbox | Reports and survey walks save on the phone and send when there's signal |
| Translation | **i18next**: English, Urdu (right-to-left), Roman Urdu | Pakistan launch languages; nothing baked into images |
| Push | **Web Push** (VAPID) sent from an Edge Function | Free. On iPhone it only works once the app is installed to the home screen |
| Email | **Resend** free tier (3,000 a month) | Monthly impact letter, partner reports |
| PDFs | **@react-pdf/renderer** | Donor reports, compliance reports, certificates |
| Charts | **Recharts** | Dashboards only, loaded only on those routes |
| Hosting | **Cloudflare Pages** (or Netlify/Vercel) | Free, global, fast in Pakistan |
| Tests | **Vitest** + React Testing Library, **Playwright**, **pgTAP** for database rules | Privacy rules get the most tests |
| CI | **GitHub Actions** | Lint, test, build, run database tests on every PR |

**Supabase free-tier limits to design around** (check current numbers before launch): about 500 MB database, 1 GB file storage, 50,000 monthly users, and **free projects pause after a week with no activity**. So: photos are compressed to about 150 KB on the phone, and a daily `pg_cron` job keeps the project awake. Moving to the paid plan is the first thing to budget once a partner signs.

---

## 2. Architecture

```
 Phone / laptop (PWA)                         Supabase
 ┌──────────────────────────┐                ┌───────────────────────────────────┐
 │ React app                │   HTTPS/RLS    │ Postgres + PostGIS                │
 │  • routes per role       │ ─────────────► │  • tables (exact data, locked)    │
 │  • MapLibre map          │                │  • RLS policies per role          │
 │  • Dexie outbox ─────────┼── when online ►│  • public RPCs: area-level only   │
 │  • photo strip+compress  │                │  • triggers: area, dedupe, credit │
 │  • service worker cache  │ ◄── realtime ──│ Storage: private photo bucket     │
 └──────────────────────────┘                │ Edge Functions: push, email, PDF, │
                                             │   share cards, digests            │
                                             │ pg_cron: digests, escalation,     │
                                             │   stats refresh, keep-alive       │
                                             └───────────────────────────────────┘
```

**Principles**

- **The database enforces privacy, not the app.** Exact locations sit in tables the public can't read at all. The public only gets data through functions that return area-level numbers. A bug in React can't leak a dog's location.
- **Business rules live in Postgres** (triggers and functions), so the phone app, the team app and future integrations all behave the same. Edge Functions only do what SQL can't: send push and email, render PDFs and share images.
- **No sign-up needed to report.** Supabase **anonymous sign-in** gives every visitor a private user ID on first report, so they still get their impact receipt and notifications. They can add an email later and keep their history.
- **Offline first for the field.** Every write goes through the outbox. The UI shows "Saved on your phone, will send when online" rather than an error.

---

## 3. Project layout

```
pawmap/
├─ app/                          React PWA
│  ├─ public/                    icons, manifest, fonts, logo
│  └─ src/
│     ├─ app/                    router, providers, layouts per role
│     ├─ design/                 tokens.css, components.css, icons.svg,
│     │                          React primitives (Button, Chip, Card, Sheet,
│     │                          Field, Segmented, Meter, Marker, Toast, Empty)
│     ├─ features/
│     │  ├─ map/                 base map, hex layer, area sheet, map style
│     │  ├─ report/              quick-report flow, outbox, confirmation
│     │  ├─ bitten/              first-aid screen (works offline), centre finder
│     │  ├─ receipt/             impact receipt + share card
│     │  ├─ areas/               Safe Streets meter, area page
│     │  ├─ cases/               responder inbox and case page
│     │  ├─ verify/              confirmation queue
│     │  ├─ patch/               guardian patch and dog profiles
│     │  ├─ survey/              training, live walk, results
│     │  ├─ me/                  my impact, hours, badges, settings
│     │  ├─ notifications/       inbox, push subscription, preferences
│     │  ├─ org/                 NGO coverage, capacity, team, donor report
│     │  ├─ team/                vaccination/neuter logging (offline)
│     │  ├─ gov/                 ward dashboard, planner, compliance, exports
│     │  └─ admin/               org vetting, moderation, areas, centres
│     ├─ lib/                    supabase client, i18n, geo, image, outbox
│     └─ locales/                en, ur, ur-Latn
├─ supabase/
│  ├─ migrations/                SQL, one file per change
│  ├─ functions/                 Edge Functions
│  ├─ tests/                     pgTAP: RLS and privacy tests
│  └─ seed.sql                   pilot city, hex grid, centres, demo org
├─ docs/                         the three plans + this one
└─ .github/workflows/            CI
```

---

## 4. Data model

Grouped by purpose. All locations are PostGIS `geography(Point)`; all areas are `geography(MultiPolygon)`.

### 4.1 Places

| Table | Holds | Notes |
|---|---|---|
| `regions` | Country and city settings: languages, species list, local rules page, emergency numbers | Pakistan is just the first row. Nothing in code assumes Pakistan |
| `areas` | Wards, union councils, or hexagons, with a parent area | **Pilot uses a hex grid** (`ST_HexagonGrid`, about 500 m) because open union-council boundaries for Lahore may not exist. Real wards are added when a partner provides them |
| `vaccine_centres` | Rabies vaccine centres: hours, phone, backup contacts, "in stock" (later) | Cached on the phone for the offline Bitten screen |

### 4.2 People and organisations

| Table | Holds |
|---|---|
| `profiles` | Display name, anonymous display option, level (spotter → steward), language, quiet hours, paused-until, muted categories, leaderboard opt-in |
| `orgs` | NGOs, rescuers, vets, municipal teams, hospitals, universities. `verified` flag |
| `org_members` | Who belongs to which org, with a role (admin, responder, team, viewer) |
| `org_coverage` | Polygon the org covers, open-case capacity, response-time promise |
| `agreements` | Signed partner or data-sharing agreement per org (unlocks exact data) |

### 4.3 Reports and the impact chain

| Table | Holds | Notes |
|---|---|---|
| `reports` | Type (the 9 report types), species, count, mark seen / not seen / can't tell, age, behaviour, injury, exact location, `area_id`, status, anonymous flag, `merged_into` | A trigger fills `area_id`, flags likely duplicates (same type within 150 m and 6 hours), and rate-limits each user |
| `report_media` | Photo path in a **private** bucket, `graphic` flag, `public_ok` flag | Photos are stripped of location data and compressed on the phone before upload |
| `confirmations` | "I see it too" or a Verifier's verdict | Unconfirmed reports earn no credit |
| `cases` | One per actionable report: assigned org, assignee, state (open → accepted → resolved / declined / forwarded / escalated), outcome | Outcomes: treated, vaccinated, neutered, rehomed, reunited, released, not found, died |
| `case_events` | Every step with time, actor, note, photo | **This table is the impact receipt timeline** |
| `contributions` | Who played which part in a case: reporter, confirmer, responder, guardian, surveyor, inviter | Powers "you helped" without double-counting animals |
| `thanks` | Thank-you notes between people | Shown in Caveat handwriting on the receipt |

### 4.4 Known animals and survey data

| Table | Holds |
|---|---|
| `patches` | A guardian's patch (polygon, never public) |
| `animals` | Named community dogs: photo, marks, sex, guardian, patch |
| `animal_events` | Vaccinated, neutered, treated, seen: from guardians, teams or cases. **Feeds coverage** |
| `survey_routes` | Fixed routes, so repeat walks are comparable |
| `surveys` | One walk: route, GPS track (`LineString`), start/end, weather, walker, mentor check |
| `survey_observations` | One tap per animal: species, marked, age, sex, nursing, body condition 1–5, skin/injury, owned |

### 4.5 Recognition and notifications

| Table | Holds |
|---|---|
| `badges`, `user_badges` | Skill and impact badges only (Mark Reader, First Rescue, Litter Finder, 70% Club, Route Keeper) |
| `volunteer_hours` | Verified hours from surveys, drives, talks; signed off by an org |
| `notifications` | Every message: tier 1–4, category, channel, status, bundle key |
| `push_subscriptions` | Web Push endpoints per device |

### 4.6 Derived numbers (refreshed by `pg_cron`)

- `area_stats_monthly`: dogs per km (from surveys only), % marked (coverage), % neutered, nursing share, open/resolved cases, bites, possible rabies, culling reports, median response time.
- `org_stats_monthly`: cases handled, outcomes, response times (donor and compliance reports).
- `user_impact`: animals helped, areas measured, km walked, hours.

**Coverage is computed only from survey walks and team records, never from quick reports.** Quick reports feed hotspots and cases. The app says so wherever a number appears.

---

## 5. Privacy and access (built into the database)

Matches section 7 of the purpose plan and B6 of the engagement plan.

| Who | How they read data | What they get |
|---|---|---|
| **Public** (signed out) | Only `get_area_stats()`, `get_area()`, `get_receipt()` | Area-level numbers. Cells with fewer than 3 reports are hidden. Delayed by 24 hours. Cruelty and culling as counts only |
| **Reporter** | RLS: own rows | Their own reports, exact, and their receipts |
| **Volunteer** (Verifier and up) | `get_nearby_reports()` | Locations snapped to a ~300 m grid. No cruelty reports. No reporter or guardian names |
| **Responder / org** | RLS: inside their `org_coverage`, org verified, agreement signed | Exact locations, photos via short-lived signed links, evidence locker for legal partners |
| **Official** | RLS: their own areas, agreement signed | Dashboard, exports, exact locations for their own teams' work |
| **Admin** | Service role, every action written to `audit_log` | Vetting and moderation |

Other rules:
- **Reporter and guardian identity is never returned** by any public or volunteer function.
- **The impact receipt link** (`/r/<random id>`) shows area name, rounded time and only photos a responder marked `public_ok`.
- **Photos:** re-drawn through a canvas on the phone (removes all EXIF/GPS data), resized to 1280 px, WebP. Graphic photos are blurred until tapped.
- **No live location** of any person is ever stored or shown.
- **Abuse:** anonymous sign-in protected by Cloudflare Turnstile; per-user rate limits in a trigger; admins can hide reports.
- **pgTAP tests for every rule above** run in CI. A failing privacy test blocks the merge.

---

## 6. Screens

The design is mobile-first and thumb-first, then roomy on desktop, as the styleguide sets out. Bottom tab bar on phones (Map · Report · Bitten? · Me), top nav from 1024 px.

### Everyone (no account)

| Route | Screen | Key design notes |
|---|---|---|
| `/` | **Map**: hexagons coloured by area numbers, toggle between "Vaccinated", "Dogs seen" and "Open cases". Tap a hex → bottom sheet with the **Safe Streets meter** | Meters use the sunset bands (`--pm-sunset-x`) with a marker at 70%. Resolved cases shown alongside open ones so the map isn't only suffering. Cream map by day, teal "night map" with `data-theme="night"` |
| `/report` | **Quick report**, 3 steps in a bottom sheet: **What?** (big icon tiles: Injured, Bite, Possible rabies, Sighting, Litter, More…) → **Where?** (GPS pin, drag to fix) → **Details** (species, count stepper, mark seen/not seen/can't tell, optional photo) → Send | Target under 20 seconds. Choosing **Bite** shows first-aid steps *before* anything else. Big 44 px targets, 16 px inputs |
| `/report/sent` | "What happens next", stated honestly ("JFK Rescue covers this area, they've been told" or "No rescuer here yet. Here are numbers to call") | Never a silent dead end |
| `/bitten` | **Bitten? What to do now**: wash 15 minutes, go today, nearest centres with call buttons, "Report the dog" | Works fully offline; cached centres; no login; reachable from the home screen in one tap |
| `/r/:id` | **Impact receipt**: the timeline from the engagement plan, partner's thank-you in Caveat, Share and Say-thank-you buttons | The screen people screenshot. Sticker card, solid shadow |
| `/area/:id` | Area page: meter, trend, recent good outcomes, next drive, "Share with your WhatsApp group" | |
| `/learn/marks` | "Is this dog vaccinated?" (ear-notch and collar guide) | |

### Signed-in volunteers

| Route | Screen |
|---|---|
| `/me` | My impact: animals helped, receipts, areas measured, hours, badges, level progress |
| `/me/settings` | Language, channels, quiet hours, prayer-time hold, mute categories, "Pause for 2 weeks", leaderboard opt-in, anonymous name |
| `/inbox` | Notification inbox (bundled) |
| `/verify` | Confirmation queue for Verifiers (approximate locations) |
| `/patch`, `/animals/:id` | Guardian's patch and dog profiles with vaccination history |
| `/survey/learn` | Short training with a quiz on reading marks |
| `/survey/walk` | **Live survey walk**: big tap counter per animal, GPS track, works offline, "End walk" summary | 
| `/leaderboards` | Area and team boards, monthly seasons, 5 above / 5 below you |

### Organisations

| Route | Screen |
|---|---|
| `/org/cases` | **Case inbox**: urgency-sorted (rabies/bite > severe injury > litter > mild > sighting), exact map, Accept / Decline / Forward |
| `/org/cases/:id` | Case page: timeline, add update with photo, record outcome (required to close), mark photos public, send thanks |
| `/org/coverage` | Draw coverage area, set capacity and response promise |
| `/org/team` | Members, volunteer pool, hour sign-off |
| `/org/report` | Monthly donor report (PDF) |
| `/team/log` | **Team app**: log each vaccination or neuter with GPS, offline, bulk mode |

### Officials and admins

| Route | Screen |
|---|---|
| `/gov` | **Ward dashboard: the five numbers** with trends against the 70% target |
| `/gov/planner` | Drive planner: wards ranked by low coverage, litters and bites |
| `/gov/reports` | Monthly compliance PDF |
| `/gov/exports` | CSV, GARC bulletin format, DHIS2 format |
| `/admin/*` | Org vetting, agreements, moderation queue, areas, centres, audit log |

### Design carried over from the styleguide

- **Sticker look everywhere:** 3 px teal outline, solid offset shadows (`--pm-lift-*`), hand-cut corners (`--pm-radius-sticker`), never blurry shadows except `--pm-float` over the map.
- **Type:** Fredoka for headings, Nunito for UI, Caveat only for human notes (thank-yous, guardian notes).
- **Report-type colours need extending.** The current four status colours (lost, found, sighting, injured) become five families so the map stays readable: **urgent** coral (injured, bite, possible rabies, working animal), **sighting** sun, **litter** pink, **resolved** mint, **evidence** teal (only shown to orgs). Lost and found keep pink and mint. These go into `pawmap-tokens.css` and the styleguide.
- **Map markers** reuse `.pm-marker` (paw inside a pin) as MapLibre HTML markers for volunteers and orgs. The public map has hexagons only, no pins.
- **Urdu:** Fredoka and Nunito have no Urdu letters. Add **Noto Nastaliq Urdu** for headings and **Noto Naskh Arabic** for body text, loaded only when Urdu is chosen. The component CSS needs a pass to use logical properties (`margin-inline-start` instead of `margin-left`) so right-to-left works.
- **Emotional safety in the UI:** graphic photos blurred until tapped, an "I can't help right now, pass it on" button with no guilt, good outcomes shown first after hard weeks.
- **Calm motion:** keep the existing durations, respect reduced-motion, and the bounce only for celebrations (70% Club, First Rescue).
- **Performance budget:** under 200 KB of JavaScript (gzipped) for the map and report routes; dashboards and PDFs load separately. Test on a cheap Android phone over slow 3G.

---

## 7. Notifications engine

Implements A3 of the engagement plan.

1. Triggers on `case_events`, `confirmations`, `thanks` and area milestones insert rows into `notifications` with a tier and category.
2. An Edge Function, `dispatch`, runs every 5 minutes (`pg_cron` + `pg_net`):
   - **Tier 1** sends now (push + in-app). Respects quiet hours, except safety alerts.
   - **Tier 2** bundles into one daily message.
   - **Tier 3** builds "Your patch this week" on Friday afternoon (or the user's chosen time). **Skipped if nothing happened.**
   - **Tier 4** monthly email and the yearly summary.
   - Enforces the caps: at most 1 non-urgent push a day and 3 a week; mutes and pauses always win.
3. Bad-news messages (animal died) are **in-app only**, never pushed, using the wording in A4.
4. **Escalation job:** cases unaccepted after 2 hours get "No rescuer yet, here are numbers"; after 48 hours they're forwarded to the next org with capacity.
5. **WhatsApp and SMS** cost money, so v1 uses **share links** (`wa.me` with a prepared message and a share card image) instead. Paid channels come with the first funded partner.

---

## 8. Build phases

Sizes assume one developer full-time; double them for part-time. Each phase ends with something real people can use.

### Phase 1: Foundations (about 2 weeks)

- Vite + React app, router, layouts, providers, ESLint, Prettier, Vitest.
- Design system ported: tokens, components, icon sprite, React primitives, the 5 report-type colour families, RTL pass, Urdu fonts, night theme.
- Supabase project + local dev (`supabase start`), first migrations: regions, areas (Lahore hex grid), profiles, orgs, reports, report_media.
- Anonymous sign-in, email magic-link sign-in.
- PWA shell: manifest, install prompt, offline app shell.
- i18n with English, plus Urdu and Roman Urdu stubs.
- CI on GitHub Actions, deploy previews on Cloudflare Pages.

**Done when:** the app installs on an Android phone, shows the styled map, and the privacy tests run in CI.

### Phase 2: The core loop (about 4 weeks) — *pilot-ready*

Matches rollout step 1: one area, one NGO, about 20 volunteers.

- Quick report flow with outbox, photo strip and compress, duplicate merge.
- Public hex map + area sheet (cases and sightings only for now).
- Bitten? screen with offline vaccine centres.
- Org setup: coverage, capacity; **case inbox** with accept/decline/forward and **required outcome** to close.
- Confirmations ("I see it too").
- Impact receipt page and `case_events` timeline; thank-you notes.
- Tier 1 notifications (push + in-app), the 2-hour and 48-hour escalation.
- Admin: org vetting, moderation.
- All privacy functions and their pgTAP tests.

**Done when:** a stranger can report an injured dog in under 20 seconds without signing up, a partner NGO gets it, accepts and resolves it, and the reporter's phone shows the outcome with a photo.

### Phase 3: Survey walks and the Safe Streets meter (about 3 weeks)

Matches rollout step 2.

- Survey training and quiz, mentor sign-off, Surveyor level.
- Live survey walk (offline, GPS track, tap per animal), fixed routes.
- `area_stats_monthly`: dogs per km, coverage, neutered share, nursing share.
- Safe Streets meter on the map and area pages; 70% celebration.
- Guardian patches and dog profiles; `animal_events` feeding coverage.
- Volunteer hours log.

**Done when:** one pilot area shows a real coverage figure from at least two survey walks.

### Phase 4: Recognition and morale (about 3 weeks)

Matches rollout step 4 and Part A of the engagement plan.

- Levels (Spotter → Steward) and what each unlocks; Verifier queue.
- Badges, area and team leaderboards (opt-in, verified only, seasonal).
- Tier 2 and 3 digests, monthly email, notification settings (quiet hours, pause, mute).
- Share cards (Edge Function renders a PNG) and WhatsApp share links.
- Certificates (PDF) co-signed by an org.
- Bad-news handling and burnout features (case caps, hard-week note, peer-support link).
- Re-engagement messages at 14, 30 and 60 days, then stop.

### Phase 5: Institutions (about 4 weeks)

Matches rollout step 3 and Part B of the engagement plan. Can start earlier if a council meeting gets booked.

- Team app for vaccination and neuter logging.
- Ward dashboard (the five numbers), drive planner.
- Monthly compliance PDF, donor report PDF.
- Exports: CSV, GARC bulletin, DHIS2.
- Complaint routing to a named municipal contact.
- Evidence locker for cruelty and culling reports (legal partners only).
- Optional public progress page per city.

### Phase 6: Global-ready (ongoing)

- Region settings screens, more languages, ward boundary import tool.
- Open data: area-by-month CSV under CC BY 4.0.
- "Is this the same dog?" photo suggestions (person confirms), only once there's enough data.

---

## 9. Measuring whether it works

All from PawMap's own tables. **No third-party trackers.**

- Loop closure: % of reports with an outcome notification within 7 days (target > 60%).
- Median time to accept an injured-animal case (target < 2 hours in pilot areas).
- Return rate: first-time reporters who report again within 60 days (target > 25%).
- Areas with a recent survey and known coverage (the main measure).
- Notification opt-out rate per category (target < 5% a month).

An internal `/admin/health` page shows these. Errors go to Sentry's free tier, with personal data scrubbed.

---

## 10. Risks and how the build handles them

| Risk | Handled by |
|---|---|
| Map used as a hit list | Database-level privacy, area-only public data, pgTAP tests, `audit_log`, agreements that forbid culling use |
| Responders don't record outcomes | Outcome required to close a case; escalation; weekly review with the pilot NGO |
| Supabase free project pauses or fills up | Keep-alive job, photo compression, storage alerts; budget for Pro once a partner signs |
| Patchy internet, cheap phones | Outbox, offline Bitten screen, JS budget, test on a real low-end phone |
| Spam or fake reports from anonymous users | Turnstile, rate limits, duplicate merge, no credit until confirmed |
| Push doesn't reach iPhones | In-app inbox always works; email fallback; install prompt explains why |
| Urdu layout breaks | RTL pass in Phase 1, Urdu screenshots in Playwright |

---

## 11. Decisions needed from you

1. **Pilot area and city.** The hex grid and seed data depend on it (Lahore was the old map's default).
2. **First NGO partner** to set up in Phase 2.
3. **Map tiles:** OpenFreeMap (free, no key) as proposed, or a keyed provider like MapTiler.
4. **Urdu at launch, or English first** with Urdu in Phase 4.
5. **Who is building** (you alone, or with hashim-cpro), which sets the timeline and how PRs are reviewed.
