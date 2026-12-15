// PawMap push dispatcher.
//
// Called every minute by pg_cron through public.kick_dispatch(), which only
// fires when there is something to push and sends the shared secret in the
// `x-dispatch-secret` header. Deployed with verify_jwt = false because it
// checks that secret itself.
//
// Flow: read VAPID keys + secret from Vault (get_push_config, service role
// only) -> claim_push_batch() marks notifications as pushed and returns one
// row per device -> send each with web-push (browsers) or the Expo push API
// (the iOS/Android app, whose endpoint is an "ExponentPushToken[...]") ->
// drop subscriptions the push service says are gone (404/410, DeviceNotRegistered).
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

type PushRow = {
  notification_id: number
  user_id: string
  title: string
  body: string | null
  link: string | null
  endpoint: string
  p256dh: string
  auth: string
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Constant-time string compare so the secret can't be guessed by timing. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') return json({ error: 'Method not allowed' }, 405)

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: cfg, error: cfgErr } = await supabase.rpc('get_push_config')
  if (cfgErr || !cfg) return json({ error: 'Could not read push config' }, 500)

  const given = req.headers.get('x-dispatch-secret') ?? ''
  if (!cfg.dispatch_secret || !safeEqual(given, cfg.dispatch_secret)) {
    return json({ error: 'Unauthorized' }, 401)
  }
  if (!cfg.vapid_public || !cfg.vapid_private) return json({ error: 'VAPID keys are not configured' }, 500)

  webpush.setVapidDetails('mailto:noreply@pawmap.app', cfg.vapid_public, cfg.vapid_private)

  const { data: rows, error: batchErr } = await supabase.rpc('claim_push_batch', { max_rows: 200 })
  if (batchErr) return json({ error: batchErr.message }, 500)

  const batch = (rows ?? []) as PushRow[]
  let sent = 0
  let gone = 0
  let failed = 0

  const isExpo = (r: PushRow) => r.endpoint.startsWith('ExponentPushToken[') || r.endpoint.startsWith('ExpoPushToken[')
  const web = batch.filter((r) => !isExpo(r))
  const phones = batch.filter(isExpo)

  await Promise.all(
    web.map(async (r) => {
      const payload = JSON.stringify({
        title: r.title,
        body: r.body ?? '',
        link: r.link ?? '/inbox',
        tag: 'n' + r.notification_id,
      })
      try {
        await webpush.sendNotification(
          { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
          payload,
          { TTL: 60 * 60 * 24 },
        )
        sent++
      } catch (err) {
        const status = (err as { statusCode?: number })?.statusCode
        if (status === 404 || status === 410) {
          gone++
          await supabase.rpc('drop_push_subscription', { ep: r.endpoint })
        } else {
          failed++
          console.error('push failed', status, (err as Error)?.message)
        }
      }
    }),
  )

  // Expo accepts up to 100 messages per request.
  for (let i = 0; i < phones.length; i += 100) {
    const chunk = phones.slice(i, i + 100)
    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(
          chunk.map((r) => ({
            to: r.endpoint,
            title: r.title,
            body: r.body ?? '',
            data: { link: r.link ?? '/inbox' },
            ttl: 60 * 60 * 24,
            channelId: 'default',
          })),
        ),
      })
      const out = await res.json()
      const tickets = (out?.data ?? []) as { status: string; details?: { error?: string }; message?: string }[]
      await Promise.all(
        chunk.map(async (r, j) => {
          const t = tickets[j]
          if (t?.status === 'ok') sent++
          else if (t?.details?.error === 'DeviceNotRegistered') {
            gone++
            await supabase.rpc('drop_push_subscription', { ep: r.endpoint })
          } else {
            failed++
            console.error('expo push failed', t?.details?.error, t?.message)
          }
        }),
      )
    } catch (err) {
      failed += chunk.length
      console.error('expo push request failed', (err as Error)?.message)
    }
  }

  // The notification stays in the in-app inbox either way; a failed push is not retried.
  return json({ claimed: batch.length, sent, gone, failed })
})
