import { useMemo } from 'react'
import { useOutletContext } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { dateOnly, pct } from '../../lib/format'
import { Card, Empty, ErrorBox, Skeleton } from '../../ui'
import PinsMap from './PinsMap'
import { friendly } from './shared'

function rankElement(rank, name) {
  const el = document.createElement('div')
  el.className = 'pm-rank-pin'
  el.dataset.top = rank <= 3 ? 'true' : 'false'
  el.textContent = String(rank)
  el.setAttribute('role', 'img')
  el.setAttribute('aria-label', `Rank ${rank}${name ? `: ${name}` : ''}`)
  return el
}

export default function PlannerPage() {
  const { org } = useOutletContext()
  const active = org.status === 'verified' || org.status === 'demo'
  const q = useQuery({
    queryKey: ['drive-planner', org.id],
    enabled: active,
    queryFn: () => rpc('drive_planner', { o: org.id }),
  })
  const rows = useMemo(() => q.data ?? [], [q.data])
  const points = useMemo(
    () =>
      rows.slice(0, 20).map((r, i) => ({
        id: String(r.area_id),
        lng: Number(r.lng),
        lat: Number(r.lat),
        element: rankElement(i + 1, r.name),
      })),
    [rows],
  )

  if (!active) {
    return <Empty title="The planner opens once you’re vetted" icon="clock" />
  }

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
      <Card className="pm-stack">
        <h2 className="pm-h3">Where to work next</h2>
        <p>
          Areas are ranked by how much a vaccination or neutering drive would help, using the last 90 days. An area
          scores higher when:
        </p>
        <ul>
          <li>fewer dogs carry a vaccination mark (the further below 70%, the higher; unmeasured areas count as 35%),</li>
          <li>litters were reported (5 points each: neutering there prevents the most suffering),</li>
          <li>bites were reported (3 points each),</li>
          <li>nursing mothers were seen on survey walks (2 points each),</li>
          <li>and nobody has walked a survey there yet (5 points).</li>
        </ul>
        <p className="pm-caption pm-muted">The score guides planning; your team’s local knowledge always comes first.</p>
      </Card>

      {q.isLoading && <Skeleton lines={5} />}
      <ErrorBox error={friendly(q.error)} retry={q.refetch} />

      {q.isSuccess && rows.length === 0 && (
        <Empty title="Nothing to rank yet" icon="map">
          Once there are reports or survey walks inside your coverage area, the areas that need you most appear here.
        </Empty>
      )}

      {rows.length > 0 && (
        <>
          <PinsMap points={points} tall label="Top areas for the next drive, numbered by rank" />
          <ol className="pm-list" aria-label="Areas ranked">
            {rows.map((r, i) => (
              <li key={r.area_id} className="pm-row">
                <span className="pm-rank" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="pm-row__main">
                  <div className="pm-row__title">{r.name || `Area near ${Number(r.lat).toFixed(3)}, ${Number(r.lng).toFixed(3)}`}</div>
                  <div className="pm-row__meta">{r.reason || 'Some activity recorded'}</div>
                  <div className="pm-row__meta">
                    Coverage {pct(r.coverage)} · {r.dogs_per_km != null ? `${r.dogs_per_km} dogs/km · ` : ''}
                    {r.last_survey_at ? `last surveyed ${dateOnly(r.last_survey_at)}` : 'never surveyed'}
                  </div>
                </div>
                <b className="pm-stat__value" title="Priority score">
                  {Math.round(Number(r.score))}
                </b>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
