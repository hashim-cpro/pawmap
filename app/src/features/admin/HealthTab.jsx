import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { num } from '../../lib/format'
import { ErrorBox, Skeleton, Stat, cx } from '../../ui'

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
  const q = useQuery({ queryKey: ['admin_overview'], queryFn: () => rpc('admin_overview'), staleTime: 0 })
  if (q.isLoading) return <Skeleton lines={4} />
  if (q.error) return <ErrorBox error={q.error} retry={q.refetch} />
  const d = q.data ?? {}

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
      <section className="pm-stack">
        <h2 className="pm-h3">Is it working?</h2>
        <div className="pm-admin-tiles">
          {MEASURES.map((m) => {
            const v = d[m.key]
            const ok = verdict(m, v)
            return (
              <div key={m.key} className="pm-admin-tile" title={m.help}>
                <Stat value={v == null ? '—' : `${num(v)}${m.unit}`} label={m.label} />
                <span className={cx('pm-admin-target', ok === true && 'is-good', ok === false && 'is-low')}>
                  Healthy: {m.better === 'higher' ? '>' : '<'} {m.target}
                  {m.unit}
                  {ok === true && ' · on track'}
                  {ok === false && ' · below target'}
                  {ok == null && ' · not enough data yet'}
                </span>
                <span className="pm-caption pm-muted">{m.help}</span>
              </div>
            )
          })}
        </div>
      </section>

      <section className="pm-stack">
        <h2 className="pm-h3">Waiting and activity</h2>
        <div className="pm-stats">
          {COUNTS.map((c) => (
            <Stat key={c.key} value={num(d[c.key])} label={c.label} icon={c.icon} />
          ))}
        </div>
        <p className="pm-caption pm-muted">Open this tab again for fresh numbers. No third-party trackers: all from PawMap’s own tables.</p>
      </section>
    </div>
  )
}
