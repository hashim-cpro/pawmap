# PawMap mobile (iOS + Android)

React Native + Expo SDK 58, plain JavaScript, Expo Router. A screen-for-screen port of the web app in `../app`,
talking to the same Supabase project and following the design system in `../frontend`.
How the code is organised: [CONVENTIONS.md](CONVENTIONS.md).

## Run it

```bash
cp .env.example .env        # then fill in the Google client ids (see below)
npm install
npm run ios                 # builds the dev client and opens the iOS Simulator
npm run android             # needs Android Studio + an emulator
```

After the first native build, `npm start` is enough for JS changes. The app needs a development build
(not Expo Go) because it uses MapLibre, native Google Sign-In and Sign in with Apple.

`npm run design` re-generates the icon set (`src/theme/icons.js`), logo and Caveat font from `../frontend`
and `../brand`, so design-system updates flow into the app. It runs before `start`, `ios` and `android`.

## Sign-in

| Method | How it works on the phone | Supabase call |
| --- | --- | --- |
| Google | Native Google account sheet (`@react-native-google-signin/google-signin`) → ID token | `signInWithIdToken({ provider: 'google' })`, or `linkIdentity` for an anonymous reporter |
| Apple | Native Sign in with Apple sheet on iOS (`expo-apple-authentication`, hashed nonce); browser fallback on Android | `signInWithIdToken({ provider: 'apple', nonce })` / OAuth + PKCE on Android |
| Email | Magic link that opens the app (`pawmap://auth/callback`), plus a 6-digit code field for reading email on another device | `signInWithOtp` → `exchangeCodeForSession` or `verifyOtp` |

Reporting still needs no account: the first report signs in anonymously, and any of the three methods later
keeps that person's reports (same as the web).

## One-time setup (owner)

### Supabase (Dashboard → Authentication)
1. **URL Configuration → Redirect URLs**: add `pawmap://**` (and `exp+pawmap://**` for dev builds).
2. **Providers → Google**: add the **iOS client id** and **Android client id** to "Authorized Client IDs"
   (comma-separated, alongside the web client id), and turn on **Skip nonce check** (the iOS Google SDK adds a
   nonce Supabase can't see).
3. **Providers → Apple**: add the bundle id `app.pawmap.mobile` to "Authorized Client IDs" (the Services ID used
   by the web stays). Native iOS sign-in needs no secret; the Android browser fallback uses the existing web setup.
4. **Email Templates → Magic Link** (and **Change Email Address**): include `{{ .Token }}` so the email also shows
   the 6-digit code, e.g. "Or enter this code in the app: {{ .Token }}".
5. Deploy the updated `dispatch` Edge Function (`supabase functions deploy dispatch`) so notifications also go
   to phones through Expo push. No database change is needed: phone tokens are stored in `push_subscriptions`.

### Google Cloud Console (same project as the web OAuth client)
- Create an **iOS OAuth client** for bundle id `app.pawmap.mobile` → put its id in `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`
  and its reversed id in `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`.
- Create an **Android OAuth client** for package `app.pawmap.mobile` with the SHA-1 of the debug keystore and,
  later, of the EAS / Play signing key.
- Put the existing **web client id** in `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.

### Apple Developer account
- App ID `app.pawmap.mobile` with the **Sign in with Apple** and **Push Notifications** capabilities.

### Expo / EAS
- `npx eas-cli@latest init` to create the EAS project, then set `EAS_PROJECT_ID` (needed for push tokens).
- `npx eas-cli@latest build --profile development` for device builds; `eas submit` for the stores.
- Upload the APNs key and FCM credentials with `eas credentials` so push reaches real phones.

## Notifications

The phone registers an Expo push token and saves it in `push_subscriptions` (endpoint = `ExponentPushToken[…]`).
The `dispatch` function sends those through `https://exp.host/--/api/v2/push/send` and drops tokens Expo reports as
`DeviceNotRegistered`; browser subscriptions keep going through Web Push. Tapping a notification opens its `link`
(the same paths as the web, e.g. `/inbox`, `/r/abc123`).

### Links that open the app (optional, for receipts and invites shared from the web)
- iOS: add `associatedDomains: ['applinks:<your web domain>']` to `app.config.js` and serve
  `/.well-known/apple-app-site-association` from the web app with your Apple Team ID.
- Android: the intent filter for `/r/…` is in `app.config.js`; serve `/.well-known/assetlinks.json` with the
  signing key's SHA-256. Invite links (`/?invite=…`) are picked up when they open the app.

## Status

- All 38 web routes are ported (`src/app` mirrors `app/src/app/routes.jsx`), and the whole app bundles.
- Checked in the iOS Simulator (both themes): home, map, report step 1, bitten, clinics, survey, open data,
  leaderboards, the org landing page and the signed-out Me page.
- Not yet checked: every signed-in screen (org dashboards, admin, verify, patch, inbox), sign-in itself (needs the
  setup above), Android (no Android SDK on the build machine yet) and real-device push.
