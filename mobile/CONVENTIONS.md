# PawMap mobile: how the code is put together

Expo SDK 58 + React Native 0.88, **plain JavaScript**, Expo Router, Supabase (same project as the web app).
This app is a **screen-for-screen port of the web app in `../app`**. The web app is the source of truth for
behaviour, copy and data; the design system in `../frontend` is the source of truth for looks.
Read `../app/CONVENTIONS.md` first: every product rule there (privacy, vetting, emotional safety, honest copy,
no hard-coded city) applies here unchanged.

## Porting rule

For a web screen `app/src/features/<f>/<Name>.jsx` write `mobile/src/features/<f>/<Name>.jsx` with:

- **The same copy, word for word**, the same sections in the same order, the same queries/RPCs/mutations with
  the same arguments, the same query keys, the same states (loading, empty, error, signed-out).
- Web layout → phone layout: everything single-column (the web's mobile breakpoint is what we match).
  Multi-column grids become stacks or 2-column wraps the way the web looks at 375 px wide.
- A route file in `mobile/src/app/` at the **same path as the web route** (`app/src/app/routes.jsx`),
  containing only `export { default } from '../features/<f>/<Name>'`.
  Dynamic segments: `r/[code].jsx`, `area/[id].jsx`, `org/[orgId]/_layout.jsx` etc.
  Nested layouts (web `OrgLayout` with `<Outlet/>`) become an Expo Router `_layout.jsx` rendering `<Slot />`
  (or `<Stack screenOptions={{ headerShown: false }} />`) inside the shared chrome.

## Web → React Native mapping

| Web | Mobile |
| --- | --- |
| `react-router` `Link`, `useNavigate`, `Navigate` | `router.push()/replace()/back()` from `expo-router`, `<Redirect href>` |
| `useParams()` / `useSearchParams()` | `useLocalSearchParams()` |
| `<div className="pm-stack">` | `<Stack gap={16}>` (or a `View` with `gap`) |
| `pm-cluster` | `<Cluster>` |
| `pm-h1..h4`, `pm-caption`, `pm-muted`, `pm-note`, `pm-body-sm` | `<T v="h1".."h4" / "caption" / "note" / "bodySm">`, `<T muted>` |
| text with an inline link | `<T>… <TextLink to="/x">link</TextLink></T>` |
| `<Button to variant size icon busy block>` | same props; `onClick` → `onPress`; the hero sunset button is `<SunsetButton>` |
| `Chip`, `Card` (`variant`, `interactive`), `Alert`, `Empty`, `Loading`, `Skeleton`, `ErrorBox`, `Meter`, `Stat`, `Photo`, `PageHeader`, `Page`, `Sheet`, `Segmented`, `Check`, `Field`, `Input`, `Textarea`, `Select` | same names in `src/ui`. Inputs take `value` + `onChangeText`. `Select` takes `options=[{value,label}]` + `onChange(value)`. `Check` takes `checked` + `onChange(bool)`. `Card` takes `to` or `onPress` instead of being an `<a>`. |
| `pm-stats` / `pm-stat` | `<Stats><Stat …/></Stats>` |
| `pm-row` (`__icon __title __meta`, `.is-unread`) | `<Row icon title meta right unread to/onPress>` |
| `pm-tabs` | `<Tabs items value onChange>` |
| `pm-kv` (`<dl>`) | `<KV items={[[k, v], …]}>` |
| `pm-section` + title | `<Section title caption>` |
| `pm-progress` | `<Progress value>` |
| `pm-marker` | `<Marker family icon>` |
| `pm-stepper` | `<Stepper value onChange>` |
| `pm-avatar` | `<Avatar name>` |
| sunset fill (`--pm-signature`) | `<Signature style>` (`horizontal` for `-x`) |
| `pm-sunset-text` | `<SunsetText>` |
| `pm-sticky-actions` | `<Page footer={…}>`: a bar under the scroll view (see report flow) |
| `motion.toast/celebrate` | `motion.toast/celebrate` from `src/ui` (or `useToast()`) |
| `<input type=file accept=image/*>` + `preparePhoto(file)` | `expo-image-picker` (camera or library) → `preparePhoto(asset)` from `src/lib/image` → `{ uri, type }`; pass those as `photos` to `enqueue()` / `uploadPhoto()` |
| `navigator.share` / `shareLink` / `downloadCsv` | `shareLink`, `downloadCsv` from `src/lib/format` (share sheet) |
| `window.open(url)` / `<a href=tel: / https:>` | `Linking.openURL(url)` from `expo-linking` |
| `window.confirm` | `Alert.alert` from `react-native` (title, message, buttons) |
| `localStorage` | `AsyncStorage` |
| `window.location.origin + path` (share/receipt links) | `webUrl(path)` from `src/lib/config` |
| `@react-pdf/renderer` | `expo-print` `printToFileAsync({ html })` + `expo-sharing` `shareAsync(uri)` |
| `useBaseMap` + maplibre-gl layers / `pinElement` markers | `<BaseMap>` from `src/lib/map` + `GeoJSONSource`/`Layer`/`ViewAnnotation` from `@maplibre/maplibre-react-native` (v11 API: `Map`, `Camera`, `GeoJSONSource data=`, `Layer type= paint= layout= filter=`, `ViewAnnotation lngLat=[lng,lat]`). Read `node_modules/@maplibre/maplibre-react-native/src` for exact props. Colours come from `useTheme().c` (re-render switches theme). |
| CSS colour vars `var(--pm-x)` | `const { c } = useTheme()` → `c.accent`, `c.text`, `c.textMuted`, `c.outline`, `c.outlineSoft`, `c.surface`, `c.surfaceSunk`, `c.bg`, `c.accentSoft`, `c.accent2`, `c.accent2Strong`, `c.status[family].bg/fg/solid`… and fixed brand colours from `palette` (`palette.teal600`, `palette.ink`, `palette.sun300`…). Never hard-code hex values that the tokens have. |
| sticker drop `box-shadow: var(--pm-lift-2)` | `lift(c.outline, 5)` from `src/theme` (lift-1 = 3, lift-2 = 5, lift-3 = 8) |
| fonts | `fonts.display` (Fredoka 600), `fonts.displayBold`, `fonts.body` (Nunito), `fonts.bodyBold`, `fonts.bodyBlack`, `fonts.note` (Caveat) |
| sizes | `text.xs…4xl`, `space[1..16]`, `radius.md/lg/pill/stickerUneven`, `border.thick/thin`, `tap` (44) |

Shared modules (do not edit; if you need something they lack, write it in your feature folder and say so):

- `src/lib/supabase.js`: `supabase`, `rpc`, `unwrap`, `pointWkt`, `signedUrl`, `uploadPhoto(photo)`.
- `src/lib/auth.jsx`: `useAuth()` (same fields as the web, plus `verifyEmailCode`), `levelAtLeast`.
- `src/lib/geo.js`: same exports as the web (`useGeolocation`, `getPosition`, `watchPosition`, `reverseGeocode`, `searchPlaces`, `distanceLabel`, `circlePolygon`, `polygonWkt`, `lineWkt`, `metresBetween`, `fromGeo`, `lastPosition`).
- `src/lib/outbox.js`: `enqueue`, `flush`, `pendingCount`, `getItem` (async), `onOutboxChange`, `cachePut`, `cacheGet`.
- `src/lib/format.js`: same as the web.
- `src/lib/map.jsx`: `BaseMap`, `brandStyle`, `useBrandStyle`.
- `src/lib/push.js`: `pushState`, `enablePush`, `disablePush`.
- `src/lib/config.js`: `webUrl(path)`, `WEB_URL`.
- `src/ui`: the kit above. `src/theme`: tokens, `useTheme`, `lift`, `float`.

## Rules

- JavaScript only, JSDoc where useful. Functional components, hooks.
- `@tanstack/react-query` for reads/writes exactly like the web. Pull-to-refresh: `<Page onRefresh={refetch} refreshing={isRefetching}>`.
- Every touch target ≥ 44 pt; inputs 16 pt; `accessibilityRole`/`accessibilityLabel` on custom pressables.
- Keyboard: forms live in `<Page>` (it sets `keyboardShouldPersistTaps`).
- Long lists: `FlatList` only when a list can exceed ~50 rows; otherwise map inside `<Page>`.
- Nothing hard-coded to a city, country, phone number or language.
