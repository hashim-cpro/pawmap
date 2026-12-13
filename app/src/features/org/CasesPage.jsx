import { useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { fromGeo } from '../../lib/geo'
import { familyOf, OUTCOMES, REPORT_TYPES, timeAgo, typeLabel } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Chip, Empty, ErrorBox, Icon, Segmented, Sheet, Skeleton, Textarea } from '../../ui'
import PinsMap from './PinsMap'
import { CaseStateChip } from './OrgBits'
import { ACTIONABLE_STATES, friendly, OPEN_STATES, useOrgRole } from './shared'

const FILTERS = [
  { value: 'open', label: 'Open' },
  { value: 'mine', label: 'Mine' },
  { value: 'resolved', label: 'Resolved' },
]

const SELECT = 'id, report_id, org_id, assignee_id, state, outcome, urgency, created_at, accepted_at, resolved_at, report:reports(id, type, species, count, severe, behaviour, place_label, location, observed_at, receipt_code, report_media(id, graphic))'

export default function CasesPage() {
  const { org } = useOutletContext()
  const { canRespond, userId } = useOrgRole(org.id)
  const [filter, setFilter] = useState('open')
  const [notice, setNotice] = useState(null)
  const [declining, setDeclining] = useState(null)
  const [reason, setReason] = useState('')
  const navigate = useNavigate()
  const qc = useQueryClient()
  const active = org.status === 'verified' || org.status === 'demo'

  const q = useQuery({
    queryKey: ['org-cases', org.id, filter, userId],
    enabled: active,
    queryFn: async () => {
      let query = supabase.from('cases').select(SELECT)
      if (filter === 'resolved') {
        query = query.eq('org_id', org.id).eq('state', 'resolved').order('resolved_at', { ascending: false }).limit(100)
      } else {
        query = query.or(`org_id.eq.${org.id},org_id.is.null`)
        query = filter === 'mine' ? query.eq('assignee_id', userId).eq('state', 'accepted') : query.in('state', OPEN_STATES)
        query = query.order('urgency', { ascending: false }).order('created_at', { ascending: true }).limit(300)
      }
      return unwrap(await query)
    },
  })

  const act = useMutation({
    mutationFn: ({ kind, id, why }) =>
      kind === 'accept' ? rpc('accept_case', { cid: id }) : rpc('decline_case', { cid: id, reason: why || null }),
    onSuccess: (_d, v) => {
      setNotice(null)
      if (v.kind === 'accept') motion.toast('Accepted. Thank you.')
      else motion.toast('Passed on. Thank you for being honest about your time.')
      setDeclining(null)
      setReason('')
      qc.invalidateQueries({ queryKey: ['org-cases', org.id] })
    },
    onError: (e) => setNotice(friendly(e)),
  })

  const rows = useMemo(() => q.data ?? [], [q.data])
  const points = useMemo(
    () =>
      filter === 'resolved'
        ? []
        : rows
            .filter((c) => c.report?.location)
            .map((c) => {
              const p = fromGeo(c.report.location)
              return {
                id: c.id,
                ...p,
                family: familyOf(c.report.type),
                icon: REPORT_TYPES[c.report.type]?.icon ?? 'paw',
                label: `${typeLabel(c.report.type, c.report.species, c.report.count)}, ${timeAgo(c.created_at)}`,
                onClick: () => navigate(`/org/cases/${c.id}`),
              }
            }),
    [rows, filter, navigate],
  )

  if (!active) {
    return (
      <Empty title="Cases start once you’re vetted" icon="clock">
        While you wait, set up your coverage area and capacity so cases can reach you from day one.
      </Empty>
    )
  }

  return (
    <div className="pm-stack">
      <Segmented legend="Show" name="case-filter" value={filter} onChange={setFilter} options={FILTERS} />

      {notice && (
        <Alert kind="warning" icon="heart">
          {notice.message}
        </Alert>
      )}

      {filter !== 'resolved' && rows.length > 0 && <PinsMap points={points} label="Open cases on the map" />}

      {q.isLoading && <Skeleton lines={4} />}
      <ErrorBox error={friendly(q.error)} retry={q.refetch} />

      {q.isSuccess && rows.length === 0 && (
        <Empty
          title={filter === 'resolved' ? 'No resolved cases yet' : filter === 'mine' ? 'Nothing on your plate' : 'No open cases right now'}
          icon={filter === 'resolved' ? 'heart' : 'paw'}
          note={filter === 'open' ? 'A quiet inbox is a good thing.' : undefined}
        >
          {filter === 'open'
            ? 'New reports in your coverage area will appear here, most urgent first.'
            : filter === 'mine'
              ? 'Cases you accept show here until you record an outcome.'
              : 'Every case you close with an outcome shows here, and the reporter is told what happened.'}
        </Empty>
      )}

      {rows.length > 0 && (
        <ul className="pm-list" aria-label="Cases">
          {rows.map((c) => (
            <CaseRow
              key={c.id}
              c={c}
              mine={c.assignee_id === userId}
              canRespond={canRespond}
              busy={act.isPending && act.variables?.id === c.id}
              onAccept={() => act.mutate({ kind: 'accept', id: c.id })}
              onDecline={() => setDeclining(c)}
            />
          ))}
        </ul>
      )}

      <Sheet
        open={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title="Pass it on"
        labelledBy="decline-title"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeclining(null)}>
              Keep it
            </Button>
            <Button
              variant="sun"
              busy={act.isPending}
              onClick={() => act.mutate({ kind: 'decline', id: declining.id, why: reason.trim() })}
            >
              Pass it on
            </Button>
          </>
        }
      >
        <p>
          That’s okay. We’ll offer this case to the next team that covers the area. If nobody can take it, the reporter
          is told kindly so they can look for other help.
        </p>
        <Textarea
          aria-label="Reason (optional)"
          placeholder="Reason, if you want to share one (only your team sees it)"
          rows={3}
          maxLength={600}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Sheet>
    </div>
  )
}

function CaseRow({ c, mine, canRespond, busy, onAccept, onDecline }) {
  const r = c.report
  const family = r ? familyOf(r.type) : 'sighting'
  const canAct = canRespond && ACTIONABLE_STATES.includes(c.state)
  return (
    <li className="pm-row pm-case-row">
      <span className="pm-row__icon" data-family={c.state === 'resolved' ? 'resolved' : family}>
        <Icon name={r ? (REPORT_TYPES[r.type]?.icon ?? 'paw') : 'paw'} />
      </span>
      <div className="pm-row__main">
        <div className="pm-row__title">
          <Link to={`/org/cases/${c.id}`}>{r ? typeLabel(r.type, r.species, r.count) : 'Report details hidden'}</Link>
        </div>
        <div className="pm-row__meta pm-cluster" style={{ '--pm-cluster-gap': '6px' }}>
          {r && <Chip status={family}>{REPORT_TYPES[r.type]?.short ?? r.type}</Chip>}
          {r?.severe && <Chip status="urgent" solid>Severe</Chip>}
          {r?.behaviour === 'aggressive' && <Chip status="urgent">Aggressive</Chip>}
          <CaseStateChip state={c.state} />
          {c.outcome && <span>{OUTCOMES[c.outcome]}</span>}
          {mine && c.state === 'accepted' && <Chip status="found">Yours</Chip>}
          {!c.org_id && <Chip>Unassigned, in your area</Chip>}
        </div>
        <div className="pm-row__meta">
          {r?.place_label || 'Place not named'} · {timeAgo(c.state === 'resolved' ? c.resolved_at : c.created_at)}
          {r?.report_media?.length ? ` · ${r.report_media.length} photo${r.report_media.length > 1 ? 's' : ''}` : ''}
        </div>
      </div>
      <div className="pm-case-row__actions">
        {canAct ? (
          <>
            <Button size="sm" variant="sun" icon="check" busy={busy} onClick={onAccept}>
              Accept
            </Button>
            <Button size="sm" variant="ghost" onClick={onDecline} disabled={busy}>
              I can’t help right now, pass it on
            </Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" to={`/org/cases/${c.id}`}>
            Open
          </Button>
        )}
      </div>
    </li>
  )
}
