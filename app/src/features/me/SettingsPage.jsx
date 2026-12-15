import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Check, ErrorBox, Field, Input, Loading, Page, PageHeader, Select } from '../../ui'
import PushToggle from '../notifications/PushToggle'

const CATEGORIES = [
  ['case_update', 'Updates on my reports'],
  ['good_news', 'Good news about animals I helped'],
  ['thanks', 'Thank-yous'],
  ['new_case', 'New cases for my team'],
  ['milestone', 'Badges, levels and area milestones'],
  ['digest_weekly', '“Your patch this week” summary'],
  ['reengage', 'Occasional news about my first report'],
]
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function SettingsPage() {
  const { ready, user, profile, refreshProfile, isAnonymous } = useAuth()
  const [f, setF] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (profile && !f) {
      setF({
        ...profile,
        timezone: profile.timezone === 'UTC' ? Intl.DateTimeFormat().resolvedOptions().timeZone : profile.timezone,
        quiet_start: profile.quiet_start?.slice(0, 5),
        quiet_end: profile.quiet_end?.slice(0, 5),
      })
    }
  }, [profile, f])

  if (!ready) return <Loading />
  if (!user) return <Navigate to="/signin" replace />
  if (!f) return <Loading />
  const set = (patch) => setF((x) => ({ ...x, ...patch }))
  const paused = f.paused_until && new Date(f.paused_until) > new Date()

  const save = async (extra = {}) => {
    setSaving(true)
    setError(null)
    const patch = {
      display_name: f.display_name || null,
      public_name: f.public_name || null,
      leaderboard_opt_in: f.leaderboard_opt_in,
      timezone: f.timezone,
      quiet_start: f.quiet_start,
      quiet_end: f.quiet_end,
      muted_categories: f.muted_categories,
      hide_graphic: f.hide_graphic,
      email_digest: f.email_digest,
      weekly_digest_dow: Number(f.weekly_digest_dow),
      paused_until: f.paused_until,
      ...extra,
    }
    const { error: e } = await supabase.from('profiles').update(patch).eq('id', user.id)
    setSaving(false)
    if (e) setError(e)
    else {
      motion.toast('Saved')
      refreshProfile()
    }
  }

  const togglePause = () => {
    const until = paused ? null : new Date(Date.now() + 14 * 86400000).toISOString()
    set({ paused_until: until })
    save({ paused_until: until })
  }

  return (
    <Page narrow>
      <PageHeader eyebrow="Settings" title="Notifications and privacy" />
      <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-5)' }}>
        {isAnonymous && <Alert icon="user">You’re using PawMap without an account. Settings are saved for this phone’s account.</Alert>}

        <Card className="pm-stack">
          <h2 className="pm-h4">Notifications</h2>
          <PushToggle />
          <Button variant={paused ? 'sun' : 'ghost'} onClick={togglePause}>
            {paused ? `Paused until ${new Date(f.paused_until).toLocaleDateString()}: resume` : 'Pause everything for 2 weeks'}
          </Button>
          <fieldset className="pm-stack" style={{ border: 0, padding: 0, '--pm-stack-gap': 'var(--pm-space-2)' }}>
            <legend className="pm-label">Send me</legend>
            {CATEGORIES.map(([key, label]) => (
              <Check
                key={key}
                label={label}
                checked={!f.muted_categories?.includes(key)}
                onChange={(e) =>
                  set({
                    muted_categories: e.target.checked ? f.muted_categories.filter((c) => c !== key) : [...(f.muted_categories ?? []), key],
                  })
                }
              />
            ))}
            <p className="pm-help">Safety alerts about possible rabies in areas you follow always come through.</p>
          </fieldset>
          <div className="pm-cluster">
            <Field label="Quiet from" htmlFor="qs">
              <Input id="qs" type="time" value={f.quiet_start} onChange={(e) => set({ quiet_start: e.target.value })} />
            </Field>
            <Field label="until" htmlFor="qe">
              <Input id="qe" type="time" value={f.quiet_end} onChange={(e) => set({ quiet_end: e.target.value })} />
            </Field>
          </div>
          <Field label="Weekly summary day" htmlFor="dow">
            <Select id="dow" value={f.weekly_digest_dow} onChange={(e) => set({ weekly_digest_dow: e.target.value })}>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Time zone" htmlFor="tz" help="Used for quiet hours and summaries.">
            <Input id="tz" value={f.timezone} onChange={(e) => set({ timezone: e.target.value })} />
          </Field>
          <Check label="Monthly impact email" checked={f.email_digest} onChange={(e) => set({ email_digest: e.target.checked })} />
        </Card>

        <Card className="pm-stack">
          <h2 className="pm-h4">You</h2>
          <Field label="Your name" optional help="Only you and partner teams you join see it." htmlFor="dn">
            <Input id="dn" maxLength={60} value={f.display_name ?? ''} onChange={(e) => set({ display_name: e.target.value })} />
          </Field>
          <Check label="Show me on leaderboards" checked={f.leaderboard_opt_in} onChange={(e) => set({ leaderboard_opt_in: e.target.checked })} />
          {f.leaderboard_opt_in && (
            <Field label="Name on leaderboards" help="Use a nickname if you like." htmlFor="pn">
              <Input id="pn" maxLength={40} value={f.public_name ?? ''} onChange={(e) => set({ public_name: e.target.value })} />
            </Field>
          )}
          <Check label="Blur photos that may be upsetting until I tap them" checked={f.hide_graphic} onChange={(e) => set({ hide_graphic: e.target.checked })} />
        </Card>

        <ErrorBox error={error} />
        <Button busy={saving} onClick={() => save()}>
          Save settings
        </Button>
      </div>
    </Page>
  )
}
