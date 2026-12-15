import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { fromGeo } from '../../lib/geo'
import {
  AGES,
  dateTime,
  familyOf,
  HELPED,
  MARKS,
  OUTCOMES,
  REPORT_TYPES,
  SPECIES,
  timeAgo,
  typeLabel,
} from '../../lib/format'
import { motion } from '../../lib/motion'
import {
  Alert,
  Button,
  Card,
  Check,
  Chip,
  Empty,
  ErrorBox,
  Field,
  Icon,
  Input,
  Loading,
  Page,
  PageHeader,
  Photo,
  Select,
  Textarea,
} from '../../ui'
import PinsMap from './PinsMap'
import { CaseStateChip } from './OrgBits'
import { ACTIONABLE_STATES, friendly, uploadPhoto } from './shared'
import './org.css'

const EVENT = {
  reported: { icon: 'paw', text: 'Reported' },
  confirmed: { icon: 'check', text: 'Confirmed by someone else' },
  merged: { icon: 'users', text: 'Merged with another report' },
  routed: { icon: 'route', text: 'Sent to', org: true },
  accepted: { icon: 'check', text: 'Accepted by', org: true, tone: 'good' },
  declined: { icon: 'arrow', text: 'Passed on by', org: true },
  forwarded: { icon: 'route', text: 'Passed to', org: true },
  escalated: { icon: 'alert', text: 'Escalated: no reply in time' },
  no_responder: { icon: 'clock', text: 'No responder nearby yet', tone: 'wait' },
  update: { icon: 'chat', text: 'Update' },
  outcome: { icon: 'heart', text: 'Outcome' },
  thanks: { icon: 'heart', text: 'Thank-you sent' },
  follow_up: { icon: 'clock', text: 'Follow-up' },
}

const THANKS_DEFAULT = 'Thank you for reporting this. Because you spoke up, an animal got help.'

export default function CasePage() {
  const { caseId } = useParams()
  const { ready, user, orgs, isAdmin } = useAuth()
  const qc = useQueryClient()
  const [lastOrg, setLastOrg] = useState(null)
  const [notice, setNotice] = useState(null)

  const q = useQuery({
    queryKey: ['case', caseId],
    enabled: Boolean(user),
    queryFn: async () =>
      unwrap(
        await supabase
          .from('cases')
          .select('*, report:reports(*, report_media(*))')
          .eq('id', caseId)
          .maybeSingle(),
      ),
  })
  const c = q.data
  // Remember the team while the case is visible, so we can point back after it moves on.
  if (c?.org_id && c.org_id !== lastOrg) setLastOrg(c.org_id)
  const r = c?.report

  const events = useQuery({
    queryKey: ['case-events', c?.report_id],
    enabled: Boolean(c?.report_id),
    queryFn: async () =>
      unwrap(
        await supabase.from('case_events').select('*').eq('report_id', c.report_id).order('created_at', { ascending: true }),
      ),
  })

  const orgList = useQuery({ queryKey: ['public-orgs'], queryFn: () => rpc('list_public_orgs'), staleTime: 300_000 })
  const orgName = useMemo(() => {
    const m = new Map((orgList.data ?? []).map((o) => [o.id, o.name]))
    orgs.forEach((o) => m.set(o.id, o.name))
    return (id) => m.get(id) ?? 'another team'
  }, [orgList.data, orgs])

  const myOrg = orgs.find((o) => o.id === c?.org_id)
  const canRespond =
    isAdmin ||
    (c?.org_id
      ? myOrg && (myOrg.role === 'admin' || myOrg.role === 'responder')
      : orgs.some((o) => o.role === 'admin' || o.role === 'responder'))
  const inMyOrg = Boolean(myOrg)

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['case', caseId] })
    qc.invalidateQueries({ queryKey: ['case-events'] })
    qc.invalidateQueries({ queryKey: ['org-cases'] })
  }

  const hardCase = () => rpc('note_hard_case').catch(() => {})

  const accept = useMutation({
    mutationFn: () => rpc('accept_case', { cid: caseId }),
    onSuccess: () => {
      setNotice(null)
      motion.toast('Accepted. Thank you.')
      refresh()
    },
    onError: (e) => setNotice(friendly(e)),
  })

  const points = useMemo(() => {
    const p = fromGeo(r?.location)
    return p ? [{ id: 'here', ...p, family: familyOf(r.type), icon: REPORT_TYPES[r.type]?.icon ?? 'paw', label: 'Reported location' }] : []
  }, [r])

  if (!ready || (user && q.isLoading)) return <Loading />
  if (!user) {
    return (
      <Page narrow>
        <Empty title="Sign in to see this case" icon="user" action={<Button to="/signin">Sign in</Button>} />
      </Page>
    )
  }
  if (q.error) {
    return (
      <Page narrow>
        <ErrorBox error={friendly(q.error)} retry={q.refetch} />
      </Page>
    )
  }
  if (!c) {
    return (
      <Page narrow>
        <Empty
          title={lastOrg ? 'This case has moved on' : 'We couldn’t find this case'}
          icon="route"
          action={<Button to={lastOrg ? `/org/${lastOrg}` : '/org'}>Back to cases</Button>}
        >
          {lastOrg
            ? 'It has been passed to another team, so it no longer shows in your inbox. Thank you for handing it over.'
            : 'It may have been passed to another team, or you may not have access to it.'}
        </Empty>
      </Page>
    )
  }

  const backTo = c.org_id ? `/org/${c.org_id}` : '/org'
  const open = ACTIONABLE_STATES.includes(c.state)
  const resolved = c.state === 'resolved'

  return (
    <Page>
      <PageHeader
        eyebrow={<Link to={backTo}>{c.org_id ? `${orgName(c.org_id)}: cases` : 'Your organisations'}</Link>}
        title={r ? typeLabel(r.type, r.species, r.count) : 'Case'}
        actions={
          r?.receipt_code && (
            <Button variant="ghost" size="sm" icon="arrow" to={`/r/${r.receipt_code}`}>
              Public receipt
            </Button>
          )
        }
      >
        {r?.place_label || 'Place not named'} · reported {timeAgo(c.created_at)}
      </PageHeader>

      <div className="pm-cluster" style={{ marginBottom: 'var(--pm-space-4)' }}>
        {r && <Chip status={familyOf(r.type)}>{REPORT_TYPES[r.type]?.label}</Chip>}
        <CaseStateChip state={c.state} />
        {c.outcome && <Chip status={HELPED.includes(c.outcome) ? 'resolved' : undefined}>{OUTCOMES[c.outcome]}</Chip>}
        {c.assignee_id === user.id && c.state === 'accepted' && <Chip status="found">You accepted this</Chip>}
        {!c.org_id && <Chip>Unassigned, in your area</Chip>}
      </div>

      {notice && (
        <Alert kind="warning" icon="heart">
          {notice.message}
        </Alert>
      )}

      {canRespond && open && (
        <Card className="pm-stack pm-no-print" style={{ marginBottom: 'var(--pm-space-6)' }}>
          <p>
            <b>Can your team help?</b> If not, that’s fine. Passing it on quickly is the kindest thing to do.
          </p>
          <div className="pm-cluster">
            <Button variant="sun" icon="check" busy={accept.isPending} onClick={() => accept.mutate()}>
              Accept
            </Button>
            <DeclineButton caseId={caseId} onDone={refresh} />
          </div>
        </Card>
      )}

      <div className="pm-two-col">
        <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
          {r ? <ReportDetails r={r} /> : <Alert icon="eye-off">The report’s details aren’t visible to you.</Alert>}

          {points.length > 0 && (
            <section>
              <h2 className="pm-h4 pm-section__title">Exact location</h2>
              <PinsMap points={points} label="Exact report location" />
              <p className="pm-caption pm-muted" style={{ marginTop: 6 }}>
                {points[0].lat.toFixed(5)}, {points[0].lng.toFixed(5)}
                {r.accuracy_m ? ` · accurate to about ${r.accuracy_m} m` : ''} ·{' '}
                <a
                  href={`https://www.openstreetmap.org/?mlat=${points[0].lat}&mlon=${points[0].lng}#map=18/${points[0].lat}/${points[0].lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in a map app
                </a>
                . For animal care only: never share it publicly.
              </p>
            </section>
          )}

          {r?.report_media?.length > 0 && (
            <ReportPhotos media={r.report_media} canEdit={inMyOrg || isAdmin} onHard={hardCase} onChanged={refresh} />
          )}

          <section>
            <h2 className="pm-h4 pm-section__title">Timeline</h2>
            {events.isLoading && <Loading />}
            <ErrorBox error={friendly(events.error)} retry={events.refetch} />
            {events.data && <Timeline events={events.data} orgName={orgName} onHard={hardCase} />}
          </section>
        </div>

        <div className="pm-stack pm-no-print" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
          {canRespond && !resolved && (
            <ResolveForm caseId={caseId} userId={user.id} onDone={refresh} onHard={hardCase} />
          )}
          {canRespond && !resolved && <UpdateForm caseId={caseId} userId={user.id} onDone={refresh} />}
          {resolved && inMyOrg && r && <ThanksForm reportId={r.id} onDone={refresh} />}
          {canRespond && !resolved && (
            <ForwardForm caseId={caseId} currentOrg={c.org_id} orgs={orgList.data ?? []} onDone={refresh} />
          )}
          {!canRespond && !resolved && (
            <Alert icon="users">Only responders and admins of the assigned team can act on this case.</Alert>
          )}
        </div>
      </div>
    </Page>
  )
}

function ReportDetails({ r }) {
  return (
    <section>
      <h2 className="pm-h4 pm-section__title">What was reported</h2>
      <Card className="pm-stack">
        <dl className="pm-kv">
          <dt>Type</dt>
          <dd>{REPORT_TYPES[r.type]?.label ?? r.type}</dd>
          <dt>Animal</dt>
          <dd>
            {SPECIES[r.species]?.label ?? r.species}
            {r.count > 1 ? ` × ${r.count}` : ''}
          </dd>
          <dt>Age</dt>
          <dd>{AGES[r.age] ?? r.age}</dd>
          <dt>Ear-notch or collar</dt>
          <dd>{MARKS[r.mark] ?? r.mark}</dd>
          {r.behaviour && (
            <>
              <dt>Behaviour</dt>
              <dd>{r.behaviour === 'aggressive' ? 'Aggressive' : r.behaviour === 'fearful' ? 'Fearful' : 'Calm'}</dd>
            </>
          )}
          <dt>Severe</dt>
          <dd>{r.severe ? 'Yes' : 'No'}</dd>
          <dt>Seen</dt>
          <dd>{dateTime(r.observed_at)}</dd>
          <dt>Reported</dt>
          <dd>{dateTime(r.created_at)}</dd>
          <dt>Place</dt>
          <dd>{r.place_label || 'Not named'}</dd>
          <dt>Reference</dt>
          <dd className="pm-mono">{r.receipt_code}</dd>
        </dl>
        {r.note && <p className="pm-quote">“{r.note}”</p>}
        <p className="pm-caption pm-muted">
          The reporter’s identity is never shown. Use “Send thanks” to reach them through PawMap.
        </p>
      </Card>
    </section>
  )
}

function ReportPhotos({ media, canEdit, onHard, onChanged }) {
  const [err, setErr] = useState(null)
  const toggle = useMutation({
    mutationFn: async ({ id, value }) => {
      const rows = unwrap(await supabase.from('report_media').update({ public_ok: value }).eq('id', id).select('id'))
      if (!rows?.length) throw new Error('You can only change photos on cases your team holds.')
    },
    onSuccess: () => {
      setErr(null)
      onChanged()
    },
    onError: (e) => setErr(friendly(e)),
  })
  return (
    <section>
      <h2 className="pm-h4 pm-section__title">Photos</h2>
      <div className="pm-photo-grid">
        {media.map((m) => (
          <div key={m.id} className="pm-stack" style={{ '--pm-stack-gap': '6px' }}>
            <Photo path={m.path} graphic={m.graphic} onReveal={onHard} />
            {canEdit && (
              <Check
                label={m.graphic ? 'Graphic photos stay private' : 'Show on the public receipt'}
                checked={Boolean(m.public_ok)}
                disabled={m.graphic || toggle.isPending}
                onChange={(e) => toggle.mutate({ id: m.id, value: e.target.checked })}
              />
            )}
          </div>
        ))}
      </div>
      <ErrorBox error={err} />
    </section>
  )
}

function Timeline({ events, orgName, onHard }) {
  if (!events.length) return <p className="pm-muted">Nothing yet.</p>
  return (
    <ol className="pm-timeline">
      {events.map((e) => {
        const def = EVENT[e.kind] ?? { icon: 'paw', text: e.kind }
        const outcome = e.data?.outcome
        const tone =
          e.kind === 'outcome' ? (outcome === 'died' || outcome === 'not_found' ? 'sad' : 'good') : def.tone
        return (
          <li key={e.id} data-tone={tone}>
            <span className="pm-timeline__dot">
              <Icon name={def.icon} />
            </span>
            <div className="pm-stack" style={{ '--pm-stack-gap': '4px' }}>
              <b>
                {e.kind === 'outcome' && outcome ? OUTCOMES[outcome] : def.text}
                {def.org && e.org_id ? ` ${orgName(e.org_id)}` : ''}
              </b>
              <span className="pm-timeline__when">
                {dateTime(e.created_at)}
                {(e.kind === 'update' || e.kind === 'outcome') && !e.public_ok ? ' · team only' : ''}
              </span>
              {e.note && <p>{e.note}</p>}
              {e.photo_path && (
                <div style={{ maxWidth: 280 }}>
                  <Photo path={e.photo_path} graphic={outcome === 'died'} onReveal={onHard} alt="Case update photo" />
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function DeclineButton({ caseId, onDone }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const m = useMutation({
    mutationFn: () => rpc('decline_case', { cid: caseId, reason: reason.trim() || null }),
    onSuccess: () => {
      motion.toast('Passed on. Thank you for being honest about your time.')
      setOpen(false)
      onDone()
    },
  })
  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        I can’t help right now, pass it on
      </Button>
    )
  }
  return (
    <div className="pm-stack" style={{ width: '100%' }}>
      <Textarea
        aria-label="Reason (optional)"
        placeholder="Reason, if you want to share one (only teams see it)"
        rows={2}
        maxLength={600}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <ErrorBox error={friendly(m.error)} />
      <div className="pm-cluster">
        <Button variant="sun" busy={m.isPending} onClick={() => m.mutate()}>
          Pass it on
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Keep it
        </Button>
      </div>
    </div>
  )
}

function PhotoInput({ file, onChange, id }) {
  return (
    <Field label="Photo" optional htmlFor={id} help={file ? file.name : 'Location data is removed before upload.'}>
      <Input id={id} type="file" accept="image/*" onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
    </Field>
  )
}

function UpdateForm({ caseId, userId, onDone }) {
  const [note, setNote] = useState('')
  const [file, setFile] = useState(null)
  const [isPublic, setPublic] = useState(true)
  const [key, setKey] = useState(0)
  const m = useMutation({
    mutationFn: async () => {
      if (!note.trim()) throw new Error('Write a short update first.')
      const photo = file ? await uploadPhoto(userId, file) : null
      await rpc('add_case_update', { cid: caseId, note: note.trim(), photo, is_public: isPublic })
    },
    onSuccess: () => {
      motion.toast('Update added.')
      setNote('')
      setFile(null)
      setKey((k) => k + 1)
      onDone()
    },
  })
  return (
    <Card
      as="form"
      className="pm-stack"
      onSubmit={(e) => {
        e.preventDefault()
        m.mutate()
      }}
    >
      <h2 className="pm-h4">Add an update</h2>
      <Textarea
        aria-label="Update"
        placeholder="For example: “Picked up, at the clinic now.”"
        rows={3}
        maxLength={600}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <PhotoInput key={key} id="update-photo" file={file} onChange={setFile} />
      <Check
        label="Show on the public receipt (the reporter sees it)"
        checked={isPublic}
        onChange={(e) => setPublic(e.target.checked)}
      />
      <ErrorBox error={friendly(m.error)} />
      <Button type="submit" busy={m.isPending} icon="chat">
        Add update
      </Button>
    </Card>
  )
}

function ResolveForm({ caseId, userId, onDone, onHard }) {
  const [outcome, setOutcome] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState(null)
  const [share, setShare] = useState(true)
  const m = useMutation({
    mutationFn: async () => {
      if (!outcome) throw new Error('Choose what happened. This is what tells the reporter.')
      const photo = file ? await uploadPhoto(userId, file) : null
      await rpc('resolve_case', { cid: caseId, result: outcome, note: note.trim() || null, photo, is_public: share })
      return outcome
    },
    onSuccess: (o) => {
      if (o === 'died') {
        onHard()
        motion.toast('Recorded. Thank you for trying. Please look after yourself too.')
      } else if (HELPED.includes(o)) motion.celebrate('Case closed. An animal got help.')
      else motion.toast('Case closed. The reporter has been told.')
      onDone()
    },
  })
  return (
    <Card
      as="form"
      className="pm-stack"
      onSubmit={(e) => {
        e.preventDefault()
        m.mutate()
      }}
    >
      <h2 className="pm-h4">Record the outcome</h2>
      <p className="pm-caption pm-muted">Closing a case always needs an outcome. It’s how the reporter learns what happened.</p>
      <Field label="What happened?" htmlFor="outcome">
        <Select id="outcome" required value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          <option value="">Choose one</option>
          {Object.entries(OUTCOMES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      {outcome === 'died' && (
        <Alert icon="heart">
          We’re sorry. The reporter will get a gentle message, and this outcome is never shown publicly with a photo.
        </Alert>
      )}
      <Field label="Note" optional htmlFor="outcome-note">
        <Textarea
          id="outcome-note"
          rows={3}
          maxLength={600}
          placeholder="For example: “Vaccinated, ear-notched and released where she was found.”"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <PhotoInput id="outcome-photo" file={file} onChange={setFile} />
      <Check
        label="Share the note and photo on the public receipt"
        checked={share && outcome !== 'died'}
        disabled={outcome === 'died'}
        onChange={(e) => setShare(e.target.checked)}
      />
      <ErrorBox error={friendly(m.error)} />
      <Button type="submit" variant="sun" icon="check" busy={m.isPending}>
        Resolve case
      </Button>
    </Card>
  )
}

function ThanksForm({ reportId, onDone }) {
  const [msg, setMsg] = useState(THANKS_DEFAULT)
  const [sent, setSent] = useState(false)
  const m = useMutation({
    mutationFn: () => rpc('send_thanks', { rid: reportId, msg: msg.trim() }),
    onSuccess: () => {
      setSent(true)
      motion.toast('Thank-you sent.')
      onDone()
    },
  })
  return (
    <Card className="pm-stack">
      <h2 className="pm-h4">Send thanks to the reporter</h2>
      {sent ? (
        <Alert kind="success" icon="heart">
          Sent. A short thank-you keeps people reporting.
        </Alert>
      ) : (
        <>
          <p className="pm-caption pm-muted">They won’t see who you are, only your organisation’s name.</p>
          <Textarea aria-label="Message" rows={3} maxLength={280} value={msg} onChange={(e) => setMsg(e.target.value)} />
          <ErrorBox error={friendly(m.error)} />
          <Button variant="pink" icon="heart" busy={m.isPending} disabled={!msg.trim()} onClick={() => m.mutate()}>
            Send thanks
          </Button>
        </>
      )}
    </Card>
  )
}

function ForwardForm({ caseId, currentOrg, orgs, onDone }) {
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const options = orgs.filter((o) => o.id !== currentOrg)
  const m = useMutation({
    mutationFn: () => rpc('forward_case', { cid: caseId, to_org: to, note: note.trim() || null }),
    onSuccess: () => {
      motion.toast('Forwarded. Thank you for finding the right team.')
      onDone()
    },
  })
  return (
    <Card className="pm-stack">
      <h2 className="pm-h4">Forward to another organisation</h2>
      <p className="pm-caption pm-muted">Know a team better placed to help? Send it to them directly.</p>
      <Field label="Organisation" htmlFor="fwd-org">
        <Select id="fwd-org" value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Choose one</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
              {o.status === 'demo' ? ' (sample)' : ''}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Note for them" optional htmlFor="fwd-note">
        <Textarea id="fwd-note" rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <ErrorBox error={friendly(m.error)} />
      <Button variant="ghost" icon="route" disabled={!to} busy={m.isPending} onClick={() => m.mutate()}>
        Forward case
      </Button>
    </Card>
  )
}
