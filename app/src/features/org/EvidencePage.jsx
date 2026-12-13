import { useMemo, useState } from 'react'
import { useOutletContext } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { fromGeo } from '../../lib/geo'
import { CASE_STATES, dateTime, downloadCsv, OUTCOMES, SPECIES } from '../../lib/format'
import { Alert, Button, Card, Chip, Empty, ErrorBox, Photo, Skeleton } from '../../ui'
import PinsMap from './PinsMap'
import { friendly, slug } from './shared'

const EVENT_LABEL = {
  reported: 'Reported',
  confirmed: 'Confirmed by another person',
  merged: 'Merged',
  routed: 'Routed to a team',
  accepted: 'Accepted',
  declined: 'Passed on',
  forwarded: 'Forwarded',
  escalated: 'Escalated',
  no_responder: 'No responder',
  update: 'Update',
  outcome: 'Outcome',
  thanks: 'Thanks sent',
  follow_up: 'Follow-up',
}

export default function EvidencePage() {
  const { org } = useOutletContext()
  const [openId, setOpenId] = useState(null)

  const q = useQuery({
    queryKey: ['evidence', org.id],
    enabled: org.legal_partner,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('reports')
          .select(
            'id, receipt_code, species, count, note, place_label, country_code, location, accuracy_m, observed_at, created_at, status, report_media(id, path, graphic, created_at), cases(id, state, outcome, outcome_note, accepted_at, resolved_at)',
          )
          .eq('type', 'cruelty')
          .neq('status', 'merged')
          .order('observed_at', { ascending: false })
          .limit(500),
      ),
  })
  const rows = useMemo(() => q.data ?? [], [q.data])
  const points = useMemo(
    () =>
      rows
        .map((r) => ({ r, p: fromGeo(r.location) }))
        .filter((x) => x.p)
        .map(({ r, p }) => ({
          id: r.id,
          ...p,
          family: 'evidence',
          icon: 'shield',
          label: `Cruelty report, ${dateTime(r.observed_at)}`,
          onClick: () => setOpenId(r.id),
        })),
    [rows],
  )

  const exportCsv = () => {
    downloadCsv(
      `pawmap-${slug(org.name)}-evidence-${new Date().toISOString().slice(0, 10)}.csv`,
      rows.map((r) => {
        const p = fromGeo(r.location)
        const c = Array.isArray(r.cases) ? r.cases[0] : r.cases
        return {
          reference: r.receipt_code,
          observed_at_utc: r.observed_at,
          reported_at_utc: r.created_at,
          latitude: p?.lat?.toFixed(6),
          longitude: p?.lng?.toFixed(6),
          accuracy_m: r.accuracy_m ?? '',
          place: r.place_label ?? '',
          country: r.country_code ?? '',
          species: SPECIES[r.species]?.label ?? r.species,
          count: r.count,
          description: r.note ?? '',
          photos: r.report_media?.length ?? 0,
          case_state: c ? (CASE_STATES[c.state] ?? c.state) : 'No case',
          outcome: c?.outcome ? OUTCOMES[c.outcome] : '',
          outcome_note: c?.outcome_note ?? '',
        }
      }),
    )
  }

  if (!org.legal_partner) {
    return (
      <Empty title="The evidence locker is for legal partners" icon="shield">
        PawMap admins can mark an organisation as a legal partner once a data-sharing agreement is signed.
      </Empty>
    )
  }

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
      <Alert kind="warning" icon="shield" className="pm-evidence-banner">
        <b>This is evidence.</b> Cruelty, poisoning and culling reports in your coverage, with exact times, coordinates
        and photos. Handle it only under your data-sharing agreement: keep it confidential, use it for legal action and
        animal protection only, and never share reporters’ details (PawMap never gives them out). Times are recorded by
        the server.
      </Alert>

      <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
        <p className="pm-muted">
          {rows.length} report{rows.length === 1 ? '' : 's'}
        </p>
        <Button icon="arrow" disabled={!rows.length} onClick={exportCsv}>
          Export CSV
        </Button>
      </div>

      {q.isLoading && <Skeleton lines={4} />}
      <ErrorBox error={friendly(q.error)} retry={q.refetch} />

      {q.isSuccess && rows.length === 0 && (
        <Empty title="No cruelty reports in your coverage" icon="shield" sleepy={false}>
          When someone reports cruelty, poisoning or culling inside your coverage area, it is logged here with a
          timestamp.
        </Empty>
      )}

      {points.length > 0 && <PinsMap points={points} label="Cruelty reports on the map" />}

      {rows.length > 0 && (
        <ul className="pm-list">
          {rows.map((r) => (
            <EvidenceItem key={r.id} r={r} open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)} />
          ))}
        </ul>
      )}
    </div>
  )
}

function EvidenceItem({ r, open, onToggle }) {
  const p = fromGeo(r.location)
  const c = Array.isArray(r.cases) ? r.cases[0] : r.cases
  const events = useQuery({
    queryKey: ['evidence-events', r.id],
    enabled: open,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('case_events')
          .select('id, kind, note, photo_path, created_at, data')
          .eq('report_id', r.id)
          .order('created_at', { ascending: true }),
      ),
  })
  return (
    <li>
      <Card className="pm-stack">
        <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
          <div>
            <b>{dateTime(r.observed_at)}</b>
            <div className="pm-caption pm-muted">
              {r.place_label || 'Place not named'} · {SPECIES[r.species]?.label ?? r.species}
              {r.count > 1 ? ` × ${r.count}` : ''}
            </div>
          </div>
          <div className="pm-cluster" style={{ '--pm-cluster-gap': '6px' }}>
            <Chip status="evidence" icon="shield">
              Evidence
            </Chip>
            {c && <Chip status={c.state === 'resolved' ? 'resolved' : undefined}>{CASE_STATES[c.state] ?? c.state}</Chip>}
          </div>
        </div>
        <dl className="pm-kv">
          <dt>Reference</dt>
          <dd className="pm-mono">{r.receipt_code}</dd>
          <dt>Seen (exact)</dt>
          <dd>{new Date(r.observed_at).toISOString().replace('T', ' ').slice(0, 19)} UTC</dd>
          <dt>Logged (exact)</dt>
          <dd>{new Date(r.created_at).toISOString().replace('T', ' ').slice(0, 19)} UTC</dd>
          <dt>Coordinates</dt>
          <dd className="pm-mono">
            {p ? `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}` : '—'}
            {r.accuracy_m ? ` (±${r.accuracy_m} m)` : ''}
          </dd>
          {c?.outcome && (
            <>
              <dt>Outcome</dt>
              <dd>
                {OUTCOMES[c.outcome]}
                {c.outcome_note ? `: ${c.outcome_note}` : ''}
              </dd>
            </>
          )}
        </dl>
        {r.note && <p className="pm-quote">“{r.note}”</p>}
        <div className="pm-cluster">
          <Button size="sm" variant="ghost" onClick={onToggle} aria-expanded={open}>
            {open ? 'Hide photos and history' : `Show photos (${r.report_media?.length ?? 0}) and history`}
          </Button>
          {c && (
            <Button size="sm" variant="ghost" to={`/org/cases/${c.id}`}>
              Open case
            </Button>
          )}
        </div>
        {open && (
          <>
            {r.report_media?.length > 0 && (
              <div className="pm-photo-grid">
                {r.report_media.map((m) => (
                  <Photo key={m.id} path={m.path} graphic onReveal={() => rpc('note_hard_case').catch(() => {})} alt="Evidence photo" />
                ))}
              </div>
            )}
            {events.isLoading && <Skeleton lines={2} />}
            <ErrorBox error={friendly(events.error)} />
            {events.data && (
              <div className="pm-table-wrap">
                <table className="pm-table">
                  <thead>
                    <tr>
                      <th scope="col">Time (UTC)</th>
                      <th scope="col">Event</th>
                      <th scope="col">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.data.map((e) => (
                      <tr key={e.id}>
                        <td className="pm-mono">{new Date(e.created_at).toISOString().replace('T', ' ').slice(0, 19)}</td>
                        <td>
                          {e.kind === 'outcome' && e.data?.outcome ? `Outcome: ${OUTCOMES[e.data.outcome]}` : (EVENT_LABEL[e.kind] ?? e.kind)}
                        </td>
                        <td>
                          {e.note}
                          {e.photo_path ? ' (photo attached)' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Card>
    </li>
  )
}
