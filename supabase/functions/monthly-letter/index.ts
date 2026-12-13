// PawMap monthly impact letter.
//
// Called on the 2nd of each month by pg_cron through
// public.kick_monthly_letter(), which only fires when a Resend API key is in
// Vault and sends the shared secret in the `x-dispatch-secret` header.
// Deployed with verify_jwt = false because it checks that secret itself.
//
// Flow: read secret + Resend key from Vault (get_push_config, service role
// only) -> monthly_letters() returns one row per recipient -> send each via
// Resend. Email addresses are never logged.
import { createClient } from 'npm:@supabase/supabase-js@2'

type LetterRow = {
  user_id: string
  email: string
  subject: string
  body_text: string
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
  if (cfgErr || !cfg) return json({ error: 'Could not read config' }, 500)

  const given = req.headers.get('x-dispatch-secret') ?? ''
  if (!cfg.dispatch_secret || !safeEqual(given, cfg.dispatch_secret)) {
    return json({ error: 'Unauthorized' }, 401)
  }

  const key: string | null = cfg.resend_api_key ?? null
  if (!key) return json({ sent: 0, reason: 'no key' })

  const { data: rows, error: rowsErr } = await supabase.rpc('monthly_letters')
  if (rowsErr) return json({ error: rowsErr.message }, 500)

  const letters = (rows ?? []) as LetterRow[]
  let sent = 0
  let failed = 0

  // Sequential to stay well inside Resend's rate limit.
  for (const row of letters) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'PawMap <onboarding@resend.dev>',
          to: [row.email],
          subject: row.subject,
          text: row.body_text,
        }),
      })
      if (res.ok) {
        sent++
      } else {
        failed++
        console.error('letter failed', res.status)
      }
      await res.body?.cancel()
    } catch (err) {
      failed++
      console.error('letter failed', (err as Error)?.message)
    }
  }

  return json({ total: letters.length, sent, failed })
})
