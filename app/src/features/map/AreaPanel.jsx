import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { rpc } from '../../lib/supabase'
import { dateOnly } from '../../lib/format'
import { Button, Card, ErrorBox, Loading, Meter } from '../../ui'

/** The Safe Streets meter for one area, as a panel over the map. */
export default function AreaPanel({ areaId, onClose }) {
  const q = useQuery({ queryKey: ['area', areaId], queryFn: () => rpc('get_area', { aid: areaId }) })
  const a = q.data
  const s = a?.stats ?? {}
  return (
    <Card className="pm-area-panel pm-stack" role="dialog" aria-label="Area details">
      <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
        <div>
          <span className="pm-caption">Safe Streets meter</span>
          <h2 className="pm-h3">{a?.name || 'This area'}</h2>
        </div>
        <Button variant="ghost" iconOnly size="sm" icon="close" aria-label="Close" onClick={onClose} />
      </div>
      {q.isLoading && <Loading />}
      <ErrorBox error={q.error} />
      {a && (
        <>
          <Meter
            label="Vaccinated"
            value={s.coverage}
            target={70}
            caption={
              s.coverage == null
                ? 'Not measured yet. A survey walk here would give the first figure.'
                : `Target 70%. ${s.coverage >= 70 ? 'This area has reached it!' : `${Math.round(70 - s.coverage)} points to go.`}`
            }
          />
          <ul className="pm-kv" style={{ listStyle: 'none', padding: 0 }}>
            <li style={{ display: 'contents' }}>
              <dt>Last survey</dt>
              <dd>{s.last_survey_at ? dateOnly(s.last_survey_at) : 'Never'}</dd>
            </li>
            <li style={{ display: 'contents' }}>
              <dt>Dogs per km</dt>
              <dd>{s.dogs_per_km ?? '—'}</dd>
            </li>
            <li style={{ display: 'contents' }}>
              <dt>Open cases</dt>
              <dd>{s.open_cases ?? 0}</dd>
            </li>
            <li style={{ display: 'contents' }}>
              <dt>Helped (30 days)</dt>
              <dd>{a.outcomes?.helped ?? 0}</dd>
            </li>
            {s.bites > 0 && (
              <li style={{ display: 'contents' }}>
                <dt>Bites (30 days)</dt>
                <dd>{s.bites}</dd>
              </li>
            )}
          </ul>
          <div className="pm-cluster">
            <Button to={`/area/${areaId}`} size="sm">
              More about this area
            </Button>
            <Link to="/report" className="pm-body-sm">
              Report here
            </Link>
          </div>
        </>
      )}
    </Card>
  )
}
