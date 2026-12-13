import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { num, pct } from '../../lib/format'
import { Alert, Card, Check, Empty, ErrorBox, Meter, Skeleton, Stat } from '../../ui'
import { friendly, monthName, token, useOrgRole } from './shared'

/** Chart colours from the design tokens, refreshed when the theme changes. */
function useChartColours() {
  const read = () => ({
    a: token('--pm-accent-strong') || token('--pm-accent'),
    b: token('--pm-accent-2'),
    c: token('--pm-teal-600'),
    d: token('--pm-status-urgent-solid'),
    grid: token('--pm-outline-soft'),
    text: token('--pm-text-muted'),
    surface: token('--pm-surface'),
    outline: token('--pm-outline'),
  })
  const [c, setC] = useState(read)
  useEffect(() => {
    const obs = new MutationObserver(() => setC(read()))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  return c
}

export default function DashboardPage() {
  const { org } = useOutletContext()
  const active = org.status === 'verified' || org.status === 'demo'
  const q = useQuery({
    queryKey: ['org-dashboard', org.id],
    enabled: active,
    queryFn: () => rpc('org_dashboard', { o: org.id, months: 6 }),
  })
  const colours = useChartColours()
  const { isOrgAdmin } = useOrgRole(org.id)

  if (!active) {
    return (
      <Empty title="The dashboard opens once you’re vetted" icon="clock">
        Add your coverage area now so the numbers are ready from day one.
      </Empty>
    )
  }
  if (q.isLoading) return <Skeleton lines={6} />
  if (q.error) return <ErrorBox error={friendly(q.error)} retry={q.refetch} />
  const d = q.data
  if (!d) return null
  const f = d.five ?? {}
  const series = (d.series ?? []).map((s) => ({ ...s, label: monthName(s.month) }))
  const ch = d.cruelty_handling ?? {}

  if (!d.areas) {
    return (
      <Empty title="No coverage area yet" icon="map">
        The dashboard counts everything inside your coverage area. Add one on the Coverage tab and the five numbers will
        start filling in.
      </Empty>
    )
  }

  const axis = { stroke: colours.text, tick: { fill: colours.text, fontSize: 12 } }
  const tooltip = {
    contentStyle: { background: colours.surface, border: `2px solid ${colours.outline}`, borderRadius: 12 },
  }

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-8)' }}>
      <section>
        <h2 className="pm-h3 pm-section__title">The five numbers</h2>
        <p className="pm-muted" style={{ marginBottom: 'var(--pm-space-4)' }}>
          Across the {d.areas} area{d.areas > 1 ? 's' : ''} your coverage touches. Survey numbers use the last 12 months;
          reports and cases use the last 30 days.
        </p>
        <Card className="pm-stack">
          <Meter
            label="Dogs vaccinated (ear-notch or collar seen)"
            value={f.coverage}
            target={70}
            caption={
              f.coverage == null
                ? 'Not enough survey sightings yet. Ten dogs checked for a mark gives a first figure.'
                : f.coverage >= 70
                  ? 'Above the 70% level that stops rabies spreading. Keep it there.'
                  : `${Math.round(70 - f.coverage)} points below the 70% target.`
            }
          />
        </Card>
        <div className="pm-stats" style={{ marginTop: 'var(--pm-space-4)' }}>
          <Stat icon="route" value={f.dogs_per_km ?? '—'} label="Dogs per km walked" />
          <Stat icon="syringe" value={num(f.vaccinated_12m)} label="Vaccinated (12 months)" />
          <Stat icon="heart" value={num(f.neutered_12m)} label="Neutered (12 months)" />
          <Stat icon="alert" value={num(f.bites_30d)} label="Bites (30 days)" />
          <Stat icon="alert" value={num(f.rabies_30d)} label="Possible rabies (30 days)" />
          <Stat icon="clock" value={f.median_accept_h == null ? '—' : `${f.median_accept_h} h`} label="Median time to accept" />
          <Stat icon="check" value={pct(f.resolution_rate)} label={`Cases resolved (of ${num(f.cases_30d ?? 0)})`} />
          <Stat icon="paw" value={num(f.litters_30d)} label="Litters (30 days)" />
          <Stat icon="list" value={num(f.open_cases)} label="Open cases now" />
        </div>
      </section>

      {isOrgAdmin && <PublishToggle org={org} />}

      <section>
        <h2 className="pm-h3 pm-section__title">Cruelty and culling reports (90 days)</h2>
        <div className="pm-stats">
          <Stat icon="shield" value={num(ch.reported)} label="Reported" />
          <Stat icon="check" value={num(ch.accepted)} label="Taken up by a team" />
          <Stat icon="heart" value={num(ch.resolved)} label="Closed with an outcome" />
        </div>
        {ch.reported > 0 && ch.accepted < ch.reported && (
          <Alert kind="warning" icon="shield" className="pm-section">
            {ch.reported - ch.accepted} cruelty report{ch.reported - ch.accepted > 1 ? 's have' : ' has'} not been taken up
            yet. Officials and courts look at how these are handled.
          </Alert>
        )}
      </section>

      <section className="pm-stack">
        <h2 className="pm-h3">The last six months</h2>
        <Card className="pm-chart-card">
          <h3 className="pm-h4">Vaccination coverage (%)</h3>
          <div className="pm-chart" role="img" aria-label={`Coverage by month: ${series.map((s) => `${s.label} ${s.coverage ?? 'not measured'}`).join(', ')}`}>
            <ResponsiveContainer>
              <LineChart data={series} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={colours.grid} strokeDasharray="3 3" />
                <XAxis dataKey="label" {...axis} />
                <YAxis domain={[0, 100]} {...axis} />
                <Tooltip {...tooltip} />
                <ReferenceLine y={70} stroke={colours.d} strokeDasharray="6 4" label={{ value: '70% target', fill: colours.text, fontSize: 12, position: 'insideTopLeft' }} />
                <Line type="monotone" dataKey="coverage" name="Coverage %" stroke={colours.c} strokeWidth={3} connectNulls dot />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="pm-chart-card">
          <h3 className="pm-h4">Vaccinations and neuterings logged</h3>
          <div className="pm-chart" role="img" aria-label={`Vaccinated and neutered by month: ${series.map((s) => `${s.label} ${s.vaccinated} vaccinated, ${s.neutered} neutered`).join('; ')}`}>
            <ResponsiveContainer>
              <BarChart data={series} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={colours.grid} strokeDasharray="3 3" />
                <XAxis dataKey="label" {...axis} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip {...tooltip} />
                <Legend />
                <Bar dataKey="vaccinated" name="Vaccinated" fill={colours.c} stroke={colours.outline} radius={[6, 6, 0, 0]} />
                <Bar dataKey="neutered" name="Neutered" fill={colours.b} stroke={colours.outline} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="pm-chart-card">
          <h3 className="pm-h4">Bites, possible rabies and cruelty reports</h3>
          <div className="pm-chart" role="img" aria-label={`Reports by month: ${series.map((s) => `${s.label} ${s.bites} bites, ${s.rabies} possible rabies, ${s.cruelty} cruelty`).join('; ')}`}>
            <ResponsiveContainer>
              <LineChart data={series} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={colours.grid} strokeDasharray="3 3" />
                <XAxis dataKey="label" {...axis} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip {...tooltip} />
                <Legend />
                <Line type="monotone" dataKey="bites" name="Bites" stroke={colours.d} strokeWidth={3} />
                <Line type="monotone" dataKey="rabies" name="Possible rabies" stroke={colours.b} strokeWidth={3} strokeDasharray="6 3" />
                <Line type="monotone" dataKey="cruelty" name="Cruelty" stroke={colours.c} strokeWidth={3} strokeDasharray="2 3" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="pm-chart-card">
          <h3 className="pm-h4">Cases resolved and time to accept</h3>
          <div className="pm-chart" role="img" aria-label={`Cases by month: ${series.map((s) => `${s.label} ${s.resolved} resolved, median ${s.median_accept_h ?? 'no'} hours to accept`).join('; ')}`}>
            <ResponsiveContainer>
              <BarChart data={series} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={colours.grid} strokeDasharray="3 3" />
                <XAxis dataKey="label" {...axis} />
                <YAxis yAxisId="n" allowDecimals={false} {...axis} />
                <YAxis yAxisId="h" orientation="right" {...axis} />
                <Tooltip {...tooltip} />
                <Legend />
                <Bar yAxisId="n" dataKey="resolved" name="Resolved" fill={colours.a} stroke={colours.outline} radius={[6, 6, 0, 0]} />
                <Bar yAxisId="h" dataKey="median_accept_h" name="Median hours to accept" fill={colours.c} stroke={colours.outline} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </section>
    </div>
  )
}

/** Org admins choose whether to publish an area-level public progress page. */
function PublishToggle({ org }) {
  const qc = useQueryClient()
  const m = useMutation({
    mutationFn: async (value) => {
      const rows = unwrap(await supabase.from('orgs').update({ public_progress: value }).eq('id', org.id).select('id'))
      if (!rows?.length) throw new Error('Only admins of this organisation can change this.')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['org', org.id] }),
  })
  return (
    <Card className="pm-stack">
      <Check
        label="Publish a public progress page"
        checked={Boolean(org.public_progress)}
        disabled={m.isPending}
        onChange={(e) => m.mutate(e.target.checked)}
      />
      <p className="pm-caption pm-muted">
        It shows only area-level coverage, vaccinations, neuterings and animals helped, never locations or people. It can
        help show residents that the humane approach works. You can switch it off at any time.
        {org.public_progress && (
          <>
            {' '}
            <Link to={`/progress/${org.id}`}>See the page</Link>.
          </>
        )}
      </p>
      <ErrorBox error={friendly(m.error)} />
    </Card>
  )
}
