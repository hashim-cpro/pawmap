# PawMap app: how the code is put together

React 19 + Vite, **plain JavaScript** (JSDoc where it helps), Supabase backend.
Read `../PAWMAP_PURPOSE_PLAN.md`, `../PAWMAP_ENGAGEMENT_PLAN.md` and `../PAWMAP_BUILD_PLAN.md` for the why.

## Product rules that shape the code

- **Global and decentralized.** No hub city. Never hard-code a city, country, phone number or language. The map opens at the user's location.
- **Privacy is enforced by the database.** Never try to show exact report locations to the public or to volunteers; use the RPCs, which return area-level or snapped data. Reporter and guardian identities are never shown.
- **Clinics and partners are vetted.** Only `verified` or `demo` places/orgs show publicly. Demo ones must always be labelled "(sample)" / a Demo chip.
- **Emotional safety.** Graphic photos use `<Photo graphic>` (blurred until tapped). Offer "I can't help right now, pass it on" without guilt. Show good outcomes alongside open cases.
- **Never reward finding suffering.** Leaderboards only count verified sightings, survey km, resolved cases, invites.
- **Honest copy.** Every report gets a visible next step; if nothing is happening, say so kindly. Plain English, short sentences.

## Files

- `src/lib/supabase.js`: `supabase` client, `rpc(name, args)` (throws), `unwrap()`, `pointWkt(lng, lat)`, `signedUrl(path)`.
- `src/lib/auth.jsx`: `useAuth()` → `{ ready, user, isAnonymous, isMember, profile, impact, orgs, isAdmin, level, refreshProfile, ensureSession, signInWithEmail, signOut }`; `levelAtLeast(level, min)`.
  `orgs` = `[{id, name, kind, status, role, legal_partner}]` for orgs the user belongs to.
- `src/lib/geo.js`: `useGeolocation()`, `getPosition()`, `watchPosition()`, `reverseGeocode()`, `searchPlaces()`, `distanceLabel(m)`, `circlePolygon(lng, lat, m)`, `polygonWkt(ring)`, `lineWkt(points)`, `metresBetween(a, b)`, `fromGeo(geojson)`, `lastPosition()`.
- `src/lib/map.js`: `useBaseMap(containerRef, { center, zoom, interactive, onStyle })` → `{ mapRef, ready }`. Add your sources/layers inside `onStyle(map)`: it re-runs after a theme switch. `pinElement({ family, icon, label, approx })` builds a design-system pin for `new maplibregl.Marker({ element })`. `maplibregl` is re-exported.
- `src/lib/outbox.js`: offline queue. `enqueue('report' | 'survey' | 'animal_event', payload, photos)`, `flush()`, `cachePut/cacheGet`. Field writes go through it.
- `src/lib/image.js`: `preparePhoto(file)` strips metadata and compresses. Always use it before uploading.
- `src/lib/format.js`: `REPORT_TYPES`, `SPECIES`, `MARKS`, `OUTCOMES`, `HELPED`, `CASE_STATES`, `PLACE_KINDS`, `ORG_KINDS`, `LEVELS`, `familyOf(type)`, `typeLabel(type, species, count)`, `timeAgo`, `dateTime`, `dateOnly`, `pct`, `num`, `downloadCsv(filename, rows, cols)`, `shareLink`, `whatsappUrl`.
- `src/lib/motion.js`: `motion.toast(msg)`, `motion.celebrate(msg)`, `motion.shake(el)`, `motion.bump(el)`, `motion.countTo(el, n)`, `motion.pinDrop(el)`.
- `src/ui/index.jsx`: `Icon`, `Button` (`variant`: sun | pink | teal | ghost | danger | sunset | alt; `size`: sm | lg; `block`, `icon`, `iconOnly`, `busy`, `to`), `Chip` (`status`: urgent | sighting | litter | resolved | evidence | lost | found | injured; `solid`), `Card`, `Field`, `Input`, `Textarea`, `Select`, `Check`, `Segmented`, `Sheet`, `Alert` (`kind`: success | warning | error), `Empty`, `Loading`, `Skeleton`, `ErrorBox`, `Meter` (Safe Streets bar with `target`), `Stat`, `Photo`, `PageHeader`, `Page` (`narrow`), `cx`.
- Icons: `paw paw-pin pin map dog cat bird bone search plus close check camera locate menu user heart alert clock list moon sun whoosh shield building syringe users megaphone hospital chat arrow eye-off star spark route`.
- `src/styles/app.css`: app-level classes on top of the design system: `pm-page`, `pm-section`, `pm-stats`, `pm-stat`, `pm-list`, `pm-row` (+ `__main __title __meta __icon`, `.is-unread`), `pm-table`/`pm-table-wrap`, `pm-tabs`, `pm-two-col`, `pm-kv`, `pm-timeline`, `pm-quote`, `pm-photo-grid`, `pm-mini-map` (+`--tall`, `__pin`, `__hint`), `pm-type-tile`, `pm-stepper`, `pm-tally`, `pm-sticky-actions`, `pm-badge-tile`.
- Design system classes (from `public/design/css`, synced from `../frontend`): `pm-btn`, `pm-card`, `pm-chip`, `pm-stack`, `pm-cluster`, `pm-grid`, `pm-h1..h4`, `pm-display`, `pm-body-sm`, `pm-caption`, `pm-muted`, `pm-note` (handwritten), `pm-container`, `pm-progress`, `pm-skeleton`, `pm-marker`, `pm-sheet`… Open `../frontend/styleguide.html` to see them.

## Styling rules

- Use only `--pm-*` tokens (e.g. `var(--pm-accent)`, `var(--pm-text-muted)`, `var(--pm-space-4)`), never raw colours, so day and night themes both work.
- Put feature-specific CSS in a `<feature>.css` next to the screen and import it there. Prefix classes `pm-`.
- 44 px minimum tap targets; inputs are 16 px; mobile first.

## Data

- Read with `useQuery` (`@tanstack/react-query`), write with `useMutation` + `queryClient.invalidateQueries`.
- The database is the source of truth for rules. The schema and every function (with exact argument names) are in `../supabase/migrations/*.sql`. Call functions with `rpc('name', { arg: value })` using the SQL argument names.
- PostGIS geometry columns come back from PostgREST as GeoJSON; send them as EWKT (`pointWkt`, `polygonWkt`, `lineWkt`).
- Errors: show `<ErrorBox error={...} />`. Loading: `<Loading />` or `<Skeleton />`.
- Copy: plain English. i18next is set up but English is written inline for now.
