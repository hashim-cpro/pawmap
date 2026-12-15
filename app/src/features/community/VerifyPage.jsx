import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth, levelAtLeast } from '../../lib/auth'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { distanceLabel, fromGeo, getPosition, metresBetween, useGeolocation } from '../../lib/geo'
import { MARKS, PLACE_KINDS, dateTime, familyOf, num, typeLabel, REPORT_TYPES } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Chip, Empty, ErrorBox, Icon, Input, Loading, Page, PageHeader, Select, Skeleton } from '../../ui'
import { NeedAccount, PinsMap } from './shared'

export default function VerifyPage() {
  const { ready, isMember, isAnonymous, level, isAdmin } = useAuth()
  if (!ready) return <Page narrow><Loading /></Page>
  if (!isMember) {
    return (
      <Page narrow>
        <PageHeader eyebrow="Community" title="Help check reports" />
        <NeedAccount anonymous={isAnonymous} title="Checking needs a free account">
          Confirming reports and clinics helps responders trust what they see.
        </NeedAccount>
      </Page>
    )
  }
  const reviewer = isAdmin || levelAtLeast(level, 'verifier')
  return (
    <Page narrow>
      <PageHeader eyebrow="Community" title="Help check reports">
        A second pair of eyes makes every report more useful. Only check what you can see for yourself.
      </PageHeader>
      <NearbyReports />
      <ClinicsToCheck />
      {reviewer && <SurveyReviews />}
    </Page>
  )
}

// ---------------------------------------------------------------- nearby reports

function minutesAgo(m) {
  if (m == null) return null
  if (m < 2) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return `${d} day${d > 1 ? 's' : ''} ago`
}

function NearbyReports() {
  const { pos, error: geoError, loading: locating, locate } = useGeolocation()
  const [radius, setRadius] = useState(2000)
  const qc = useQueryClient()
  const lng = pos?.lng
  const lat = pos?.lat

  const q = useQuery({
    queryKey: ['nearby_reports', lng, lat, radius],
    queryFn: () => rpc('get_nearby_reports', { lng, lat, radius_m: radius }),
    enabled: lng != null,
  })

  const confirm = useMutation({
    mutationFn: async ({ id, verdict }) => {
      // Use a fresh fix where possible: you need to be within 1 km.
      let here = pos
      try {
        here = await getPosition()
      } catch {
        /* fall back to the last fix */
      }
      return rpc('confirm_report', { rid: id, verdict, lng: here?.lng ?? null, lat: here?.lat ?? null })
    },
    onSuccess: (_d, { verdict }) => {
      motion.toast(verdict === 'confirm' ? 'Thanks, confirmed' : 'Thanks, noted')
      qc.invalidateQueries({ queryKey: ['nearby_reports'] })
    },
  })

  const rows = useMemo(() => q.data ?? [], [q.data])
  const points = useMemo(
    () =>
      rows.map((r) => ({
        id: r.id,
        lng: r.approx_lng,
        lat: r.approx_lat,
        family: familyOf(r.type),
        label: typeLabel(r.type, r.species, r.count),
      })),
    [rows],
  )
  const me = useMemo(() => (lng != null ? { lng, lat } : null), [lng, lat])

  return (
    <section className="pm-section pm-stack">
      <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
        <h2 className="pm-h3">Nearby reports</h2>
        <Select aria-label="How far to look" value={radius} onChange={(e) => setRadius(Number(e.target.value))} style={{ width: 'auto' }}>
          <option value={1000}>Within 1 km</option>
          <option value={2000}>Within 2 km</option>
          <option value={3000}>Within 3 km</option>
        </Select>
      </div>
      <Alert icon="eye-off">
        Dots are placed roughly, on purpose, to protect the people who reported them and the animals. If you’re out and see the animal, say so.
        You need to be within 1 km to confirm.
      </Alert>

      {!pos && (
        <Card className="pm-stack">
          <p>We need your location to show reports around you.</p>
          {geoError && <p className="pm-muted pm-body-sm">{geoError}</p>}
          <div>
            <Button icon="locate" busy={locating} onClick={locate}>
              Use my location
            </Button>
          </div>
        </Card>
      )}

      {pos && <PinsMap points={points} approx me={me} hint={rows.length ? 'Approximate locations' : undefined} />}
      {q.isLoading && pos && <Skeleton lines={3} />}
      <ErrorBox error={q.error} retry={q.refetch} />
      <ErrorBox error={confirm.error} />

      {q.isSuccess && !rows.length && (
        <Empty title="Nothing to check nearby" note="Quiet streets are good news.">
          No open reports from the last 7 days around here.
        </Empty>
      )}

      {rows.length > 0 && (
        <ul className="pm-list">
          {rows.map((r) => (
            <li key={r.id} className="pm-row pm-row--stack">
              <div className="pm-row__top">
                <span className="pm-row__icon">
                  <Icon name={REPORT_TYPES[r.type]?.icon ?? 'paw'} />
                </span>
                <div className="pm-row__main">
                  <div className="pm-row__title">
                    {typeLabel(r.type, r.species, r.count)} {r.severe && <Chip status="urgent">Serious</Chip>}
                  </div>
                  <div className="pm-row__meta">
                    {[r.place_label, minutesAgo(r.minutes_ago), MARKS[r.mark]]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  <div className="pm-row__meta">
                    {r.confirmations
                      ? `${r.confirmations} ${r.confirmations === 1 ? 'person has' : 'people have'} confirmed`
                      : 'Not confirmed yet'}
                    {r.status === 'in_case' && ' · a responder has it'}
                  </div>
                </div>
              </div>
              {r.is_mine ? (
                <p className="pm-body-sm pm-muted">This is your report. Someone else needs to check it.</p>
              ) : r.already_confirmed ? (
                <p className="pm-body-sm pm-muted">
                  <Icon name="check" /> You’ve answered this one. Thank you.
                </p>
              ) : (
                <div className="pm-cluster">
                  <Button size="sm" variant="teal" icon="check" busy={confirm.isPending && confirm.variables?.id === r.id}
                    onClick={() => confirm.mutate({ id: r.id, verdict: 'confirm' })}>
                    I see it too
                  </Button>
                  <Button size="sm" variant="ghost" disabled={confirm.isPending} onClick={() => confirm.mutate({ id: r.id, verdict: 'reject' })}>
                    Not there
                  </Button>
                  <Button size="sm" variant="ghost" disabled={confirm.isPending} onClick={() => confirm.mutate({ id: r.id, verdict: 'duplicate' })}>
                    Duplicate
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="pm-body-sm pm-muted">
        “Not there” doesn’t mean the reporter was wrong; animals move. Never approach an animal that seems aggressive or unwell.
      </p>
    </section>
  )
}

// ---------------------------------------------------------------- clinics

function ClinicsToCheck() {
  const { user } = useAuth()
  const { pos } = useGeolocation({ auto: false })
  const qc = useQueryClient()

  const places = useQuery({
    queryKey: ['places_pending'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('places')
          .select('id, kind, name, address, phone, hours, website, notes, location, submitted_by, created_at')
          .eq('status', 'pending')
          .limit(200),
      ),
  })
  const votes = useQuery({
    queryKey: ['my_place_votes', user.id],
    queryFn: async () => unwrap(await supabase.from('place_votes').select('place_id, vote').eq('user_id', user.id)),
  })

  const list = useMemo(() => {
    const mine = new Map((votes.data ?? []).map((v) => [v.place_id, v.vote]))
    return (places.data ?? [])
      .filter((p) => p.submitted_by !== user.id)
      .map((p) => {
        const at = fromGeo(p.location)
        return { ...p, at, myVote: mine.get(p.id), distance: pos && at ? metresBetween(pos, at) : null }
      })
      .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
      .slice(0, 30)
  }, [places.data, votes.data, pos, user.id])

  const vote = useMutation({
    mutationFn: async ({ id, value, note }) =>
      unwrap(await supabase.from('place_votes').insert({ place_id: id, vote: value, note: note?.trim() || null })),
    onSuccess: () => {
      motion.toast('Thanks for checking')
      qc.invalidateQueries({ queryKey: ['my_place_votes'] })
      qc.invalidateQueries({ queryKey: ['places_pending'] })
    },
  })

  return (
    <section className="pm-section pm-stack">
      <h2 className="pm-h3">Clinics to check</h2>
      <p className="pm-muted">
        Places people suggested. A clinic shows on the public map after <b>3 people confirm it, including a Verifier</b>. Three “not right”
        answers remove it. Only answer if you know it, or you’ve called or visited.
      </p>
      {places.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={places.error || vote.error} retry={places.error ? places.refetch : undefined} />
      {places.isSuccess && !list.length && (
        <Empty icon="hospital" title="No clinics waiting" action={<Button to="/places/new" variant="ghost" icon="plus">Add a clinic</Button>}>
          Nothing needs checking right now. Know a good vet or vaccine centre? Add it.
        </Empty>
      )}
      {list.length > 0 && (
        <ul className="pm-list">
          {list.map((p) => (
            <PlaceVoteRow key={p.id} place={p} vote={vote} />
          ))}
        </ul>
      )}
    </section>
  )
}

function PlaceVoteRow({ place: p, vote }) {
  const [note, setNote] = useState('')
  const busy = vote.isPending && vote.variables?.id === p.id
  return (
    <li className="pm-row pm-row--stack">
      <div className="pm-row__top">
        <span className="pm-row__icon">
          <Icon name={PLACE_KINDS[p.kind]?.icon ?? 'hospital'} />
        </span>
        <div className="pm-row__main">
          <div className="pm-row__title">{p.name}</div>
          <div className="pm-row__meta">
            {[PLACE_KINDS[p.kind]?.label, p.distance != null && distanceLabel(p.distance)].filter(Boolean).join(' · ')}
          </div>
          {p.address && <div className="pm-row__meta">{p.address}</div>}
          {(p.phone || p.hours) && <div className="pm-row__meta">{[p.phone, p.hours].filter(Boolean).join(' · ')}</div>}
          {p.notes && <div className="pm-row__meta">“{p.notes}”</div>}
        </div>
      </div>
      {p.myVote ? (
        <p className="pm-body-sm pm-muted">
          <Icon name="check" /> You said {p.myVote === 'confirm' ? 'it’s real' : 'it’s not right'}. Thank you.
        </p>
      ) : (
        <>
          <Input aria-label="Note (optional)" placeholder="Note, optional (e.g. “Called them, open till 8”)" value={note} maxLength={200}
            onChange={(e) => setNote(e.target.value)} />
          <div className="pm-cluster">
            <Button size="sm" variant="teal" icon="check" busy={busy} onClick={() => vote.mutate({ id: p.id, value: 'confirm', note })}>
              It’s real and open
            </Button>
            <Button size="sm" variant="ghost" disabled={vote.isPending} onClick={() => vote.mutate({ id: p.id, value: 'reject', note })}>
              Not right
            </Button>
          </div>
        </>
      )}
    </li>
  )
}

// ---------------------------------------------------------------- survey review

function SurveyReviews() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['surveys_to_review'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('surveys')
          .select('id, walker_id, started_at, ended_at, length_m, weather, created_at, survey_observations(species, marked, nursing, injured)')
          .eq('status', 'submitted')
          .neq('walker_id', user.id)
          .order('created_at', { ascending: true })
          .limit(30),
      ),
  })
  const review = useMutation({
    mutationFn: ({ id, approve, note }) => rpc('review_survey', { sid: id, approve, note: note?.trim() || null }),
    onSuccess: (_d, { approve }) => {
      motion.toast(approve ? 'Walk approved' : 'Feedback sent')
      qc.invalidateQueries({ queryKey: ['surveys_to_review'] })
    },
  })
  const rows = q.data ?? []

  return (
    <section className="pm-section pm-stack">
      <h2 className="pm-h3">Survey walks to review</h2>
      <p className="pm-muted">
        As a Verifier you can approve walks so they count toward the area’s numbers. Look for a believable pace and counts. If something seems
        off, reject kindly and say what to fix; the walker gets your note.
      </p>
      {q.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={q.error || review.error} retry={q.error ? q.refetch : undefined} />
      {q.isSuccess && !rows.length && <p className="pm-muted">No walks waiting. Thank you for keeping up.</p>}
      {rows.length > 0 && (
        <ul className="pm-list">
          {rows.map((s) => (
            <SurveyReviewRow key={s.id} s={s} review={review} />
          ))}
        </ul>
      )}
    </section>
  )
}

function SurveyReviewRow({ s, review }) {
  const [note, setNote] = useState('')
  const obs = s.survey_observations ?? []
  const dogs = obs.filter((o) => o.species === 'dog')
  const marked = dogs.filter((o) => o.marked === 'seen').length
  const unmarked = dogs.filter((o) => o.marked === 'not_seen').length
  const km = Number(s.length_m) / 1000
  const mins = Math.max(1, Math.round((new Date(s.ended_at) - new Date(s.started_at)) / 60000))
  const speed = km / (mins / 60)
  const busy = review.isPending && review.variables?.id === s.id
  return (
    <li className="pm-row pm-row--stack">
      <div className="pm-row__top">
        <span className="pm-row__icon">
          <Icon name="route" />
        </span>
        <div className="pm-row__main">
          <div className="pm-row__title">
            Walk on {dateTime(s.started_at)} · {km.toFixed(2)} km in {mins} min
          </div>
          <div className="pm-row__meta">
            {num(obs.length)} animals ({num(dogs.length)} dogs: {marked} marked, {unmarked} not marked)
            {km >= 0.1 && ` · ${(dogs.length / km).toFixed(1)} dogs per km`}
            {s.weather && ` · ${s.weather}`}
          </div>
        </div>
      </div>
      {speed > 7 && (
        <Alert kind="warning" icon="alert">
          This is faster than walking pace ({speed.toFixed(1)} km/h). It may have been done from a vehicle.
        </Alert>
      )}
      {km < 0.3 && <p className="pm-body-sm pm-muted">A very short walk. That’s fine for a first try, but numbers from it are rough.</p>}
      <Input aria-label="Note to the walker (optional)" placeholder="Note to the walker, optional" value={note} maxLength={300}
        onChange={(e) => setNote(e.target.value)} />
      <div className="pm-cluster">
        <Button size="sm" variant="teal" icon="check" busy={busy} onClick={() => review.mutate({ id: s.id, approve: true, note })}>
          Approve
        </Button>
        <Button size="sm" variant="ghost" disabled={review.isPending} onClick={() => review.mutate({ id: s.id, approve: false, note })}>
          Not this time
        </Button>
      </div>
    </li>
  )
}
