import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth, levelAtLeast } from '../../lib/auth'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { distanceLabel, fromGeo, getPosition, metresBetween, useGeolocation } from '../../lib/geo'
import { MARKS, PLACE_KINDS, dateTime, familyOf, num, typeLabel, REPORT_TYPES } from '../../lib/format'
import { border, fonts, radius, useTheme } from '../../theme'
import {
  Alert,
  AlertText,
  Button,
  Card,
  Chip,
  Cluster,
  Empty,
  ErrorBox,
  Icon,
  Input,
  Loading,
  Page,
  PageHeader,
  Section,
  Select,
  Skeleton,
  Stack,
  T,
  motion,
} from '../../ui'
import { NeedAccount, PinsMap } from './shared'

// Mirrors app/src/features/community/VerifyPage.jsx. Change it there first, then here.

export default function VerifyPage() {
  const { ready, isMember, isAnonymous, level, isAdmin } = useAuth()
  if (!ready) return <Page><Loading /></Page>
  if (!isMember) {
    return (
      <Page>
        <PageHeader eyebrow="Community" title="Help check reports" />
        <NeedAccount anonymous={isAnonymous} title="Checking needs a free account">
          Confirming reports and clinics helps responders trust what they see.
        </NeedAccount>
      </Page>
    )
  }
  const reviewer = isAdmin || levelAtLeast(level, 'verifier')
  return (
    <Page>
      <PageHeader eyebrow="Community" title="Help check reports">
        A second pair of eyes makes every report more useful. Only check what you can see for yourself.
      </PageHeader>
      <NearbyReports />
      <ClinicsToCheck />
      {reviewer && <SurveyReviews />}
    </Page>
  )
}

// ---------------------------------------------------------------- shared row bits

/** `pm-row pm-row--stack`: a row whose actions sit underneath it. */
function StackRow({ icon, title, children, meta }) {
  const { c } = useTheme()
  return (
    <View
      style={{
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: border.thin,
        borderColor: c.outlineSoft,
        borderRadius: radius.md,
        backgroundColor: c.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <RowIcon name={icon} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {typeof title === 'string' ? <T style={{ fontFamily: fonts.bodyBlack }}>{title}</T> : title}
          {meta}
        </View>
      </View>
      {children}
    </View>
  )
}

function RowIcon({ name }) {
  const { c } = useTheme()
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.accentSoft,
        borderWidth: 2,
        borderColor: c.outline,
      }}
    >
      <Icon name={name} color={c.text} />
    </View>
  )
}

const Meta = ({ children }) => (
  <T v="bodySm" muted>
    {children}
  </T>
)

function Thanks({ children }) {
  const { c } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name="check" size={16} color={c.textMuted} />
      <T v="bodySm" muted style={{ flex: 1 }}>
        {children}
      </T>
    </View>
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

const RADII = [
  { value: 1000, label: 'Within 1 km' },
  { value: 2000, label: 'Within 2 km' },
  { value: 3000, label: 'Within 3 km' },
]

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
    <Section first>
      <Cluster style={{ justifyContent: 'space-between' }}>
        <T v="h3" accessibilityRole="header">
          Nearby reports
        </T>
        <View style={{ minWidth: 168 }}>
          <Select title="How far to look" value={radius} onChange={(v) => setRadius(Number(v))} options={RADII} />
        </View>
      </Cluster>
      <Alert icon="eye-off">
        Dots are placed roughly, on purpose, to protect the people who reported them and the animals. If you’re out and see the animal, say so.
        You need to be within 1 km to confirm.
      </Alert>

      {!pos && (
        <Card style={{ gap: 16 }}>
          <T>We need your location to show reports around you.</T>
          {geoError && (
            <T v="bodySm" muted>
              {geoError}
            </T>
          )}
          <Button icon="locate" busy={locating} onPress={locate}>
            Use my location
          </Button>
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
        <Stack gap={12}>
          {rows.map((r) => (
            <StackRow
              key={r.id}
              icon={REPORT_TYPES[r.type]?.icon ?? 'paw'}
              title={
                <Cluster gap={6}>
                  <T style={{ fontFamily: fonts.bodyBlack }}>{typeLabel(r.type, r.species, r.count)}</T>
                  {r.severe && <Chip status="urgent">Serious</Chip>}
                </Cluster>
              }
              meta={
                <>
                  <Meta>{[r.place_label, minutesAgo(r.minutes_ago), MARKS[r.mark]].filter(Boolean).join(' · ')}</Meta>
                  <Meta>
                    {r.confirmations
                      ? `${r.confirmations} ${r.confirmations === 1 ? 'person has' : 'people have'} confirmed`
                      : 'Not confirmed yet'}
                    {r.status === 'in_case' && ' · a responder has it'}
                  </Meta>
                </>
              }
            >
              {r.is_mine ? (
                <T v="bodySm" muted>
                  This is your report. Someone else needs to check it.
                </T>
              ) : r.already_confirmed ? (
                <Thanks>You’ve answered this one. Thank you.</Thanks>
              ) : (
                <Cluster>
                  <Button
                    size="sm"
                    variant="teal"
                    icon="check"
                    busy={confirm.isPending && confirm.variables?.id === r.id}
                    onPress={() => confirm.mutate({ id: r.id, verdict: 'confirm' })}
                  >
                    I see it too
                  </Button>
                  <Button size="sm" variant="ghost" disabled={confirm.isPending} onPress={() => confirm.mutate({ id: r.id, verdict: 'reject' })}>
                    Not there
                  </Button>
                  <Button size="sm" variant="ghost" disabled={confirm.isPending} onPress={() => confirm.mutate({ id: r.id, verdict: 'duplicate' })}>
                    Duplicate
                  </Button>
                </Cluster>
              )}
            </StackRow>
          ))}
        </Stack>
      )}
      <T v="bodySm" muted>
        “Not there” doesn’t mean the reporter was wrong; animals move. Never approach an animal that seems aggressive or unwell.
      </T>
    </Section>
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
    <Section>
      <T v="h3" accessibilityRole="header">
        Clinics to check
      </T>
      <T muted>
        Places people suggested. A clinic shows on the public map after{' '}
        <T muted style={{ fontFamily: fonts.bodyBlack }}>
          3 people confirm it, including a Verifier
        </T>
        . Three “not right” answers remove it. Only answer if you know it, or you’ve called or visited.
      </T>
      {places.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={places.error || vote.error} retry={places.error ? places.refetch : undefined} />
      {places.isSuccess && !list.length && (
        <Empty
          icon="hospital"
          title="No clinics waiting"
          action={
            <Button to="/places/new" variant="ghost" icon="plus">
              Add a clinic
            </Button>
          }
        >
          Nothing needs checking right now. Know a good vet or vaccine centre? Add it.
        </Empty>
      )}
      {list.length > 0 && (
        <Stack gap={12}>
          {list.map((p) => (
            <PlaceVoteRow key={p.id} place={p} vote={vote} />
          ))}
        </Stack>
      )}
    </Section>
  )
}

function PlaceVoteRow({ place: p, vote }) {
  const [note, setNote] = useState('')
  const busy = vote.isPending && vote.variables?.id === p.id
  return (
    <StackRow
      icon={PLACE_KINDS[p.kind]?.icon ?? 'hospital'}
      title={p.name}
      meta={
        <>
          <Meta>{[PLACE_KINDS[p.kind]?.label, p.distance != null && distanceLabel(p.distance)].filter(Boolean).join(' · ')}</Meta>
          {p.address && <Meta>{p.address}</Meta>}
          {(p.phone || p.hours) && <Meta>{[p.phone, p.hours].filter(Boolean).join(' · ')}</Meta>}
          {p.notes && <Meta>“{p.notes}”</Meta>}
        </>
      }
    >
      {p.myVote ? (
        <Thanks>You said {p.myVote === 'confirm' ? 'it’s real' : 'it’s not right'}. Thank you.</Thanks>
      ) : (
        <>
          <Input
            accessibilityLabel="Note (optional)"
            placeholder="Note, optional (e.g. “Called them, open till 8”)"
            value={note}
            maxLength={200}
            onChangeText={setNote}
          />
          <Cluster>
            <Button size="sm" variant="teal" icon="check" busy={busy} onPress={() => vote.mutate({ id: p.id, value: 'confirm', note })}>
              It’s real and open
            </Button>
            <Button size="sm" variant="ghost" disabled={vote.isPending} onPress={() => vote.mutate({ id: p.id, value: 'reject', note })}>
              Not right
            </Button>
          </Cluster>
        </>
      )}
    </StackRow>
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
    <Section>
      <T v="h3" accessibilityRole="header">
        Survey walks to review
      </T>
      <T muted>
        As a Verifier you can approve walks so they count toward the area’s numbers. Look for a believable pace and counts. If something seems
        off, reject kindly and say what to fix; the walker gets your note.
      </T>
      {q.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={q.error || review.error} retry={q.error ? q.refetch : undefined} />
      {q.isSuccess && !rows.length && <T muted>No walks waiting. Thank you for keeping up.</T>}
      {rows.length > 0 && (
        <Stack gap={12}>
          {rows.map((s) => (
            <SurveyReviewRow key={s.id} s={s} review={review} />
          ))}
        </Stack>
      )}
    </Section>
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
    <StackRow
      icon="route"
      title={`Walk on ${dateTime(s.started_at)} · ${km.toFixed(2)} km in ${mins} min`}
      meta={
        <Meta>
          {num(obs.length)} animals ({num(dogs.length)} dogs: {marked} marked, {unmarked} not marked)
          {km >= 0.1 && ` · ${(dogs.length / km).toFixed(1)} dogs per km`}
          {s.weather && ` · ${s.weather}`}
        </Meta>
      }
    >
      {speed > 7 && (
        <Alert kind="warning" icon="alert">
          <AlertText kind="warning">This is faster than walking pace ({speed.toFixed(1)} km/h). It may have been done from a vehicle.</AlertText>
        </Alert>
      )}
      {km < 0.3 && (
        <T v="bodySm" muted>
          A very short walk. That’s fine for a first try, but numbers from it are rough.
        </T>
      )}
      <Input accessibilityLabel="Note to the walker (optional)" placeholder="Note to the walker, optional" value={note} maxLength={300} onChangeText={setNote} />
      <Cluster>
        <Button size="sm" variant="teal" icon="check" busy={busy} onPress={() => review.mutate({ id: s.id, approve: true, note })}>
          Approve
        </Button>
        <Button size="sm" variant="ghost" disabled={review.isPending} onPress={() => review.mutate({ id: s.id, approve: false, note })}>
          Not this time
        </Button>
      </Cluster>
    </StackRow>
  )
}
