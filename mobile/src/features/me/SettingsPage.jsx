import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Redirect } from 'expo-router'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { Alert, Button, Card, Check, ErrorBox, Field, Input, Loading, Page, PageHeader, Select, Stack, T, motion } from '../../ui'
import PushToggle from '../notifications/PushToggle'

// Mirrors app/src/features/me/SettingsPage.jsx. Change it there first, then here.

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

/** Keep a typed time as HH:MM (the web uses <input type=time>). */
const asTime = (v) => {
  const digits = v.replace(/[^0-9]/g, '').slice(0, 4)
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits
}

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
  if (!user) return <Redirect href="/signin" />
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
    <Page>
      <PageHeader eyebrow="Settings" title="Notifications and privacy" />
      <Stack gap={20}>
        {isAnonymous && <Alert icon="user">You’re using PawMap without an account. Settings are saved for this phone’s account.</Alert>}

        <Card style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            Notifications
          </T>
          <PushToggle />
          <Button variant={paused ? 'sun' : 'ghost'} onPress={togglePause}>
            {paused ? `Paused until ${new Date(f.paused_until).toLocaleDateString()}: resume` : 'Pause everything for 2 weeks'}
          </Button>
          <Stack gap={8}>
            <T v="label">Send me</T>
            {CATEGORIES.map(([key, label]) => (
              <Check
                key={key}
                label={label}
                checked={!f.muted_categories?.includes(key)}
                onChange={(on) =>
                  set({
                    muted_categories: on ? (f.muted_categories ?? []).filter((c) => c !== key) : [...(f.muted_categories ?? []), key],
                  })
                }
              />
            ))}
            <T v="bodySm" muted>
              Safety alerts about possible rabies in areas you follow always come through.
            </T>
          </Stack>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Field label="Quiet from" style={{ flex: 1 }}>
              <Input
                value={f.quiet_start ?? ''}
                onChangeText={(v) => set({ quiet_start: asTime(v) })}
                placeholder="22:00"
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                accessibilityLabel="Quiet from"
              />
            </Field>
            <Field label="until" style={{ flex: 1 }}>
              <Input
                value={f.quiet_end ?? ''}
                onChangeText={(v) => set({ quiet_end: asTime(v) })}
                placeholder="07:00"
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                accessibilityLabel="Quiet until"
              />
            </Field>
          </View>
          <Field label="Weekly summary day">
            <Select
              title="Weekly summary day"
              value={Number(f.weekly_digest_dow)}
              onChange={(v) => set({ weekly_digest_dow: v })}
              options={DAYS.map((d, i) => ({ value: i, label: d }))}
            />
          </Field>
          <Field label="Time zone" help="Used for quiet hours and summaries.">
            <Input value={f.timezone ?? ''} onChangeText={(v) => set({ timezone: v })} autoCapitalize="none" autoCorrect={false} />
          </Field>
          <Check label="Monthly impact email" checked={f.email_digest} onChange={(v) => set({ email_digest: v })} />
        </Card>

        <Card style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            You
          </T>
          <Field label="Your name" optional help="Only you and partner teams you join see it.">
            <Input maxLength={60} value={f.display_name ?? ''} onChangeText={(v) => set({ display_name: v })} autoComplete="name" />
          </Field>
          <Check label="Show me on leaderboards" checked={f.leaderboard_opt_in} onChange={(v) => set({ leaderboard_opt_in: v })} />
          {f.leaderboard_opt_in && (
            <Field label="Name on leaderboards" help="Use a nickname if you like.">
              <Input maxLength={40} value={f.public_name ?? ''} onChangeText={(v) => set({ public_name: v })} />
            </Field>
          )}
          <Check label="Blur photos that may be upsetting until I tap them" checked={f.hide_graphic} onChange={(v) => set({ hide_graphic: v })} />
        </Card>

        <ErrorBox error={error} />
        <Button busy={saving} onPress={() => save()}>
          Save settings
        </Button>
      </Stack>
    </Page>
  )
}
