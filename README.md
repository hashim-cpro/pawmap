# PawMap

PawMap turns ordinary people's sightings of street animals into the evidence cities need to make streets safe for people and animals, and shows every contributor what their report changed.

- **Why and for whom:** [PAWMAP_PURPOSE_PLAN.md](PAWMAP_PURPOSE_PLAN.md), [PAWMAP_ENGAGEMENT_PLAN.md](PAWMAP_ENGAGEMENT_PLAN.md)
- **How it's built:** [PAWMAP_BUILD_PLAN.md](PAWMAP_BUILD_PLAN.md)
- **Design system:** [frontend/styleguide.html](frontend/styleguide.html) (tokens, components, motion, icons)

## Layout

| Folder | What it is |
|---|---|
| `app/` | The PawMap web app: React 19 + Vite, plain JavaScript, installable PWA that works offline. See [app/CONVENTIONS.md](app/CONVENTIONS.md). |
| `supabase/migrations/` | The whole database: tables, privacy rules (RLS), workflow functions, notifications, scheduled jobs. Applied to the Supabase project `pawmap`. |
| `supabase/functions/` | Edge Functions (push notification sender). |
| `supabase/tests/` | Privacy tests that prove the public can't see exact locations or identities. |
| `frontend/` | The design system source (tokens, components, motion, icons, styleguide). The app copies it in on every `dev`/`build`. |
| `brand/` | Social and brand assets. |

## Run it

```bash
cd app
cp .env.example .env.local   # Supabase URL, publishable key, push public key
npm install
npm run dev
```

`npm run dev` and `npm run build` first run `scripts/sync-design.mjs`, which copies the latest design system from `frontend/` into `app/public/design/`.

## Supabase settings that live in the dashboard

These can't be set from SQL, so set them once in the Supabase dashboard for project `pawmap`:

1. **Authentication → Sign In / Providers → Allow anonymous sign-ins: on.** Reporting needs no sign-up; the first report creates a private anonymous account so the person still gets their receipt and updates.
2. **Authentication → URL Configuration:** Site URL = where the app is hosted; add `http://localhost:5180/**` (and your deployed URL) to Redirect URLs, so email sign-in links come back to the app.
3. Optional, for the monthly impact email: create a Resend API key and store it with `select vault.create_secret('<key>', 'resend_api_key');`.

## Principles the code enforces

- **No hub city.** The map opens wherever the volunteer is; areas are a global ~500 m hex grid created on demand.
- **Privacy in the database.** The public only ever gets area-level numbers, delayed a day, with small counts hidden. Exact locations go only to verified (or clearly labelled demo) organisations inside their coverage area.
- **Vetted places and partners.** Clinics and vaccine centres are suggested by anyone and appear after community or admin verification. Demo data is always labelled "(sample)".
- **Every report gets a visible result**, told honestly, including when nobody can help yet.
