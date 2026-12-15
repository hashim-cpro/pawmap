import { View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { num } from '../../lib/format'
import { fonts, palette, text, useTheme } from '../../theme'
import { ErrorBox, Skeleton, Stack, Stat, Stats, T } from '../../ui'

// The health measures from the build plan (section 9), with their targets.
const MEASURES = [
  {
    key: 'loop_closure',
    label: 'Loop closure',
    help: 'Reports that got an outcome, acceptance or honest “no responder” within 7 days (last 90 days).',
    unit: '%',
    target: 60,
    better: 'higher',
  },
  {
    key: 'median_accept_h',
    label: 'Median time to accept',
    help: 'Hours from report to a responder accepting the case (last 90 days).',
    unit: ' h',
    target: 2,
    better: 'lower',
  },
  {
    key: 'return_rate',
    label: 'Return rate',
    help: 'First-time reporters who reported again within 60 days.',
    unit: '%',
    target: 25,
    better: 'higher',
  },
  {
    key: 'confirmed_share',
    label: 'Confirmed share',
    help: 'Reports confirmed by a second person or a verifier, or resolved (last 90 days).',
    unit: '%',
    target: 70,
    better: 'higher',
  },
]

const COUNTS = [
  { key: 'pending_orgs', label: 'Organisations waiting', icon: 'building' },
  { key: 'pending_places', label: 'Places waiting', icon: 'hospital' },
  { key: 'pending_surveys', label: 'Survey walks to review', icon: 'route' },
  { key: 'reports_7d', label: 'Reports, last 7 days', icon: 'paw-pin' },
  { key: 'people', label: 'People', icon: 'users' },
  { key: 'push_devices', label: 'Devices with push on', icon: 'megaphone' },
  { key: 'areas_with_coverage', label: 'Areas with survey data', icon: 'map' },
]

function verdict(m, v) {
  if (v == null) return null
  return m.better === 'higher' ? Number(v) > m.target : Number(v) < m.target
}

export default function HealthTab() {
  const { c, isNight } = useTheme()
  const q = useQuery({ queryKey: ['admin_overview'], queryFn: () => rpc('admin_overview'), staleTime: 0 })
  if (q.isLoading) return <Skeleton lines={4} />
  if (q.error) return <ErrorBox error={q.error} retry={q.refetch} />
  const d = q.data ?? {}
  // `.pm-admin-target.is-good / .is-low` (mint-700 / coral-700; lighter shades by night).
  const good = isNight ? palette.mint400 : palette.mint700
  const low = isNight ? palette.coral400 : palette.coral700

  return (
    <Stack gap={24}>
      <Stack>
        <T v="h3" accessibilityRole="header">
          Is it working?
        </T>
        {/* `.pm-admin-tiles`: auto-fit, min 170 */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {MEASURES.map((m) => {
            const v = d[m.key]
            const ok = verdict(m, v)
            return (
              <View key={m.key} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 170, gap: 4 }} accessibilityHint={m.help}>
                <Stat value={v == null ? '—' : `${num(v)}${m.unit}`} label={m.label} style={{ flexBasis: 'auto' }} />
                <T style={{ fontSize: text.xs, fontFamily: fonts.bodyBold, color: ok === true ? good : ok === false ? low : c.textMuted }}>
                  Healthy: {m.better === 'higher' ? '>' : '<'} {m.target}
                  {m.unit}
                  {ok === true && ' · on track'}
                  {ok === false && ' · below target'}
                  {ok == null && ' · not enough data yet'}
                </T>
                <T v="caption">{m.help}</T>
              </View>
            )
          })}
        </View>
      </Stack>

      <Stack>
        <T v="h3" accessibilityRole="header">
          Waiting and activity
        </T>
        <Stats>
          {COUNTS.map((x) => (
            <Stat key={x.key} value={num(d[x.key])} label={x.label} icon={x.icon} />
          ))}
        </Stats>
        <T v="caption">Open this tab again for fresh numbers. No third-party trackers: all from PawMap’s own tables.</T>
      </Stack>
    </Stack>
  )
}
