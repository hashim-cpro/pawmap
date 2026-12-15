// Mirrors app/src/features/org/CasePage.jsx. Change it there first, then here.
// The web's two columns stack at phone width: details, map, photos and
// timeline first, then the forms.
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import * as Linking from 'expo-linking'
import { useLocalSearchParams } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { fromGeo } from '../../lib/geo'
import { AGES, dateTime, familyOf, HELPED, MARKS, OUTCOMES, REPORT_TYPES, SPECIES, timeAgo, typeLabel } from '../../lib/format'
import { border, fonts, text, useTheme } from '../../theme'
import {
  Alert,
  Button,
  Card,
  Check,
  Chip,
  Cluster,
  Empty,
  ErrorBox,
  Field,
  Icon,
  KV,
  Loading,
  Page,
  PageHeader,
  Photo,
  Select,
  T,
  Textarea,
  TextLink,
  motion,
} from '../../ui'
import PinsMap from './PinsMap'
import { B, CaseStateChip, H, Mono, PhotoCell, PhotoField, PhotoGrid, Quote } from './OrgBits'
import { ACTIONABLE_STATES, friendly, uploadPhoto } from './shared'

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
const OUTCOME_OPTIONS = Object.entries(OUTCOMES).map(([value, label]) => ({ value, label }))

export default function CasePage() {
  const { caseId } = useLocalSearchParams()
  const { ready, user, orgs, isAdmin } = useAuth()
  const qc = useQueryClient()
  const [lastOrg, setLastOrg] = useState(null)
  const [notice, setNotice] = useState(null)

  const q = useQuery({
    queryKey: ['case', caseId],
    enabled: Boolean(user),
    queryFn: async () =>
      unwrap(await supabase.from('cases').select('*, report:reports(*, report_media(*))').eq('id', caseId).maybeSingle()),
  })
  const c = q.data
  // Remember the team while the case is visible, so we can point back after it moves on.
  if (c?.org_id && c.org_id !== lastOrg) setLastOrg(c.org_id)
  const r = c?.report

  const events = useQuery({
    queryKey: ['case-events', c?.report_id],
    enabled: Boolean(c?.report_id),
    queryFn: async () =>
      unwrap(await supabase.from('case_events').select('*').eq('report_id', c.report_id).order('created_at', { ascending: true })),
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
    (c?.org_id ? myOrg && (myOrg.role === 'admin' || myOrg.role === 'responder') : orgs.some((o) => o.role === 'admin' || o.role === 'responder'))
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
      <Page>
        <Empty title="Sign in to see this case" icon="user" action={<Button to="/signin">Sign in</Button>} />
      </Page>
    )
  }
  if (q.error) {
    return (
      <Page>
        <ErrorBox error={friendly(q.error)} retry={q.refetch} />
      </Page>
    )
  }
  if (!c) {
    return (
      <Page>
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
  const osm = points[0]
    ? `https://www.openstreetmap.org/?mlat=${points[0].lat}&mlon=${points[0].lng}#map=18/${points[0].lat}/${points[0].lng}`
    : null

  return (
    <Page onRefresh={() => Promise.all([q.refetch(), events.refetch()])} refreshing={q.isRefetching}>
      <PageHeader
        eyebrow={
          <TextLink to={backTo} caption>
            {c.org_id ? `${orgName(c.org_id)}: cases` : 'Your organisations'}
          </TextLink>
        }
        title={r ? typeLabel(r.type, r.species, r.count) : 'Case'}
        actions={
          r?.receipt_code && (
            <Button variant="ghost" size="sm" icon="arrow" to={`/r/${r.receipt_code}`}>
              Public receipt
            </Button>
          )
        }
      >
        {`${r?.place_label || 'Place not named'} · reported ${timeAgo(c.created_at)}`}
      </PageHeader>

      <Cluster gap={8} style={{ marginBottom: 16 }}>
        {r && <Chip status={familyOf(r.type)}>{REPORT_TYPES[r.type]?.label}</Chip>}
        <CaseStateChip state={c.state} />
        {c.outcome && <Chip status={HELPED.includes(c.outcome) ? 'resolved' : undefined}>{OUTCOMES[c.outcome]}</Chip>}
        {c.assignee_id === user.id && c.state === 'accepted' && <Chip status="found">You accepted this</Chip>}
        {!c.org_id && <Chip>Unassigned, in your area</Chip>}
      </Cluster>

      {notice && (
        <Alert kind="warning" icon="heart" style={{ marginBottom: 16 }}>
          {notice.message}
        </Alert>
      )}

      {canRespond && open && (
        <Card style={{ gap: 16, marginBottom: 24 }}>
          <T>
            <B>Can your team help?</B> If not, that’s fine. Passing it on quickly is the kindest thing to do.
          </T>
          <Cluster gap={12}>
            <Button variant="sun" icon="check" busy={accept.isPending} onPress={() => accept.mutate()}>
              Accept
            </Button>
            <DeclineButton caseId={caseId} onDone={refresh} />
          </Cluster>
        </Card>
      )}

      <View style={{ gap: 24 }}>
        {r ? (
          <ReportDetails r={r} />
        ) : (
          <Alert icon="eye-off">The report’s details aren’t visible to you.</Alert>
        )}

        {points.length > 0 && (
          <View style={{ gap: 16 }}>
            <H>Exact location</H>
            <View style={{ gap: 6 }}>
              <PinsMap points={points} label="Exact report location" />
              <T v="caption">
                {points[0].lat.toFixed(5)}, {points[0].lng.toFixed(5)}
                {r.accuracy_m ? ` · accurate to about ${r.accuracy_m} m` : ''} ·{' '}
                <TextLink caption onPress={() => Linking.openURL(osm)}>
                  Open in a map app
                </TextLink>. For animal care only: never share it
                publicly.
              </T>
            </View>
          </View>
        )}

        {r?.report_media?.length > 0 && (
          <ReportPhotos media={r.report_media} canEdit={inMyOrg || isAdmin} onHard={hardCase} onChanged={refresh} />
        )}

        <View style={{ gap: 16 }}>
          <H>Timeline</H>
          {events.isLoading && <Loading />}
          <ErrorBox error={friendly(events.error)} retry={events.refetch} />
          {events.data && <Timeline events={events.data} orgName={orgName} onHard={hardCase} />}
        </View>

        {canRespond && !resolved && <ResolveForm caseId={caseId} userId={user.id} onDone={refresh} onHard={hardCase} />}
        {canRespond && !resolved && <UpdateForm caseId={caseId} userId={user.id} onDone={refresh} />}
        {resolved && inMyOrg && r && <ThanksForm reportId={r.id} onDone={refresh} />}
        {canRespond && !resolved && <ForwardForm caseId={caseId} currentOrg={c.org_id} orgs={orgList.data ?? []} onDone={refresh} />}
        {!canRespond && !resolved && <Alert icon="users">Only responders and admins of the assigned team can act on this case.</Alert>}
      </View>
    </Page>
  )
}

function ReportDetails({ r }) {
  return (
    <View style={{ gap: 16 }}>
      <H>What was reported</H>
      <Card style={{ gap: 16 }}>
        <KV
          items={[
            ['Type', REPORT_TYPES[r.type]?.label ?? r.type],
            ['Animal', `${SPECIES[r.species]?.label ?? r.species}${r.count > 1 ? ` × ${r.count}` : ''}`],
            ['Age', AGES[r.age] ?? r.age],
            ['Ear-notch or collar', MARKS[r.mark] ?? r.mark],
            r.behaviour && ['Behaviour', r.behaviour === 'aggressive' ? 'Aggressive' : r.behaviour === 'fearful' ? 'Fearful' : 'Calm'],
            ['Severe', r.severe ? 'Yes' : 'No'],
            ['Seen', dateTime(r.observed_at)],
            ['Reported', dateTime(r.created_at)],
            ['Place', r.place_label || 'Not named'],
            ['Reference', <Mono key="ref">{r.receipt_code}</Mono>],
          ]}
        />
        {r.note && <Quote>“{r.note}”</Quote>}
        <T v="caption">The reporter’s identity is never shown. Use “Send thanks” to reach them through PawMap.</T>
      </Card>
    </View>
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
    <View style={{ gap: 16 }}>
      <H>Photos</H>
      <PhotoGrid>
        {media.map((m) => (
          <PhotoCell key={m.id}>
            <Photo path={m.path} graphic={m.graphic} onReveal={onHard} />
            {canEdit && (
              <Check
                label={m.graphic ? 'Graphic photos stay private' : 'Show on the public receipt'}
                checked={Boolean(m.public_ok)}
                disabled={m.graphic || toggle.isPending}
                onChange={(v) => toggle.mutate({ id: m.id, value: v })}
              />
            )}
          </PhotoCell>
        ))}
      </PhotoGrid>
      <ErrorBox error={err} />
    </View>
  )
}

/** `pm-timeline`: dots joined by a soft line, tinted by tone. */
function Timeline({ events, orgName, onHard }) {
  const { c } = useTheme()
  if (!events.length) return <T muted>Nothing yet.</T>
  return (
    <View>
      {events.map((e, i) => {
        const def = EVENT[e.kind] ?? { icon: 'paw', text: e.kind }
        const outcome = e.data?.outcome
        const tone = e.kind === 'outcome' ? (outcome === 'died' || outcome === 'not_found' ? 'sad' : 'good') : def.tone
        const last = i === events.length - 1
        const dotBg = tone === 'good' ? c.status.resolved.solid : tone === 'sad' ? c.surfaceSunk : tone === 'wait' ? c.surface : c.accentSoft
        return (
          <View key={e.id} style={{ flexDirection: 'row', gap: 12, paddingBottom: last ? 0 : 20 }}>
            {!last && <View style={{ position: 'absolute', left: 15, top: 30, bottom: 0, width: 2, backgroundColor: c.outlineSoft }} />}
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: border.thin,
                borderStyle: tone === 'wait' ? 'dashed' : 'solid',
                borderColor: c.outline,
                backgroundColor: dotBg,
              }}
            >
              <Icon name={def.icon} size={16} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T style={{ fontFamily: fonts.bodyBlack }}>
                {e.kind === 'outcome' && outcome ? OUTCOMES[outcome] : def.text}
                {def.org && e.org_id ? ` ${orgName(e.org_id)}` : ''}
              </T>
              <T style={{ fontSize: text.xs, lineHeight: text.xs * 1.5, color: c.textMuted }}>
                {dateTime(e.created_at)}
                {(e.kind === 'update' || e.kind === 'outcome') && !e.public_ok ? ' · team only' : ''}
              </T>
              {e.note && <T>{e.note}</T>}
              {e.photo_path && (
                <View style={{ maxWidth: 280 }}>
                  <Photo path={e.photo_path} graphic={outcome === 'died'} onReveal={onHard} alt="Case update photo" />
                </View>
              )}
            </View>
          </View>
        )
      })}
    </View>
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
      <Button variant="ghost" onPress={() => setOpen(true)}>
        I can’t help right now, pass it on
      </Button>
    )
  }
  return (
    <View style={{ gap: 16, width: '100%' }}>
      <Textarea
        accessibilityLabel="Reason (optional)"
        placeholder="Reason, if you want to share one (only teams see it)"
        maxLength={600}
        value={reason}
        onChangeText={setReason}
        inputStyle={{ minHeight: 80 }}
      />
      <ErrorBox error={friendly(m.error)} />
      <Cluster gap={12}>
        <Button variant="sun" busy={m.isPending} onPress={() => m.mutate()}>
          Pass it on
        </Button>
        <Button variant="ghost" onPress={() => setOpen(false)}>
          Keep it
        </Button>
      </Cluster>
    </View>
  )
}

function UpdateForm({ caseId, userId, onDone }) {
  const [note, setNote] = useState('')
  const [file, setFile] = useState(null)
  const [isPublic, setPublic] = useState(true)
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
      onDone()
    },
  })
  return (
    <Card style={{ gap: 16 }}>
      <H>Add an update</H>
      <Textarea
        accessibilityLabel="Update"
        placeholder="For example: “Picked up, at the clinic now.”"
        maxLength={600}
        value={note}
        onChangeText={setNote}
      />
      <PhotoField file={file} onChange={setFile} />
      <Check label="Show on the public receipt (the reporter sees it)" checked={isPublic} onChange={setPublic} />
      <ErrorBox error={friendly(m.error)} />
      <Button busy={m.isPending} icon="chat" onPress={() => m.mutate()}>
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
    <Card style={{ gap: 16 }}>
      <H>Record the outcome</H>
      <T v="caption">Closing a case always needs an outcome. It’s how the reporter learns what happened.</T>
      <Field label="What happened?">
        <Select value={outcome} onChange={setOutcome} options={OUTCOME_OPTIONS} placeholder="Choose one" title="What happened?" />
      </Field>
      {outcome === 'died' && (
        <Alert icon="heart">
          We’re sorry. The reporter will get a gentle message, and this outcome is never shown publicly with a photo.
        </Alert>
      )}
      <Field label="Note" optional>
        <Textarea
          maxLength={600}
          placeholder="For example: “Vaccinated, ear-notched and released where she was found.”"
          value={note}
          onChangeText={setNote}
          accessibilityLabel="Note"
        />
      </Field>
      <PhotoField file={file} onChange={setFile} />
      <Check
        label="Share the note and photo on the public receipt"
        checked={share && outcome !== 'died'}
        disabled={outcome === 'died'}
        onChange={setShare}
      />
      <ErrorBox error={friendly(m.error)} />
      <Button variant="sun" icon="check" busy={m.isPending} onPress={() => m.mutate()}>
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
    <Card style={{ gap: 16 }}>
      <H>Send thanks to the reporter</H>
      {sent ? (
        <Alert kind="success" icon="heart">
          Sent. A short thank-you keeps people reporting.
        </Alert>
      ) : (
        <>
          <T v="caption">They won’t see who you are, only your organisation’s name.</T>
          <Textarea accessibilityLabel="Message" maxLength={280} value={msg} onChangeText={setMsg} />
          <ErrorBox error={friendly(m.error)} />
          <Button variant="pink" icon="heart" busy={m.isPending} disabled={!msg.trim()} onPress={() => m.mutate()}>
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
  const options = orgs
    .filter((o) => o.id !== currentOrg)
    .map((o) => ({ value: o.id, label: `${o.name}${o.status === 'demo' ? ' (sample)' : ''}` }))
  const m = useMutation({
    mutationFn: () => rpc('forward_case', { cid: caseId, to_org: to, note: note.trim() || null }),
    onSuccess: () => {
      motion.toast('Forwarded. Thank you for finding the right team.')
      onDone()
    },
  })
  return (
    <Card style={{ gap: 16 }}>
      <H>Forward to another organisation</H>
      <T v="caption">Know a team better placed to help? Send it to them directly.</T>
      <Field label="Organisation">
        <Select value={to} onChange={setTo} options={options} placeholder="Choose one" title="Organisation" />
      </Field>
      <Field label="Note for them" optional>
        <Textarea maxLength={600} value={note} onChangeText={setNote} accessibilityLabel="Note for them" inputStyle={{ minHeight: 80 }} />
      </Field>
      <ErrorBox error={friendly(m.error)} />
      <Button variant="ghost" icon="route" disabled={!to} busy={m.isPending} onPress={() => m.mutate()}>
        Forward case
      </Button>
    </Card>
  )
}
