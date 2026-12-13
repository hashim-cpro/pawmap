import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { db, onOutboxChange } from '../../lib/outbox'
import { distanceLabel, lastPosition, metresBetween } from '../../lib/geo'
import { dateTime, num } from '../../lib/format'
import { Alert, Button, Card, Chip, ErrorBox, Icon, Loading, Page, PageHeader, Skeleton } from '../../ui'
import { NeedAccount } from '../community/shared'
import { WALK_KEY } from './walkState'

const STATUS = {
  submitted: { label: 'Waiting for review', chip: undefined },
  approved: { label: 'Approved', chip: 'resolved' },
  rejected: { label: 'Not approved', chip: 'injured' },
}

export default function SurveyHome() {
  const { ready, user, isMember, isAnonymous, profile } = useAuth()
  if (!ready) return <Page narrow><Loading /></Page>

  const trained = Boolean(profile?.survey_trained_at)
  const inProgress = hasWalkInProgress()
  const startTo = inProgress || trained ? '/survey/walk' : '/survey/learn'

  return (
    <Page narrow>
      <PageHeader eyebrow="Survey walks" title="Count the dogs on your street">
        The numbers that change decisions come from people walking the same route and counting carefully.
      </PageHeader>

      <div className="pm-stack">
        <Card className="pm-stack">
          <h2 className="pm-h4">Why it matters</h2>
          <p>
            On a survey walk you tap once for every dog you see, and note whether it has a vaccination mark: an ear-notch, a collar or a paint
            mark. Your phone records the route.
          </p>
          <ul className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)', margin: 0, paddingInlineStart: '1.2em' }}>
            <li><b>Dogs per km</b> shows whether the street population is growing or shrinking.</li>
            <li><b>% marked</b> estimates how many dogs are vaccinated: the area’s coverage.</li>
            <li>When <b>70%</b> of dogs are vaccinated, rabies stops spreading. That’s the target on every area meter.</li>
          </ul>
          <p className="pm-muted pm-body-sm">
            Quick reports show where help is needed. Only survey walks can show the real numbers, so a single careful walk is worth a lot.
          </p>
        </Card>

        {!isMember ? (
          <NeedAccount anonymous={isAnonymous} title="Survey walks need a free account">
            So reviewers can check walks and log your volunteer hours.
          </NeedAccount>
        ) : (
          <>
            {inProgress && (
              <Alert kind="warning" icon="route">
                You have a walk in progress. <Link to="/survey/walk">Carry on walking</Link>
              </Alert>
            )}
            <div className="pm-cluster">
              <Button to={startTo} variant="sun" size="lg" icon="route">
                {inProgress ? 'Back to my walk' : trained ? 'Start a walk' : 'Learn how (5 min), then walk'}
              </Button>
              {trained && (
                <Button to="/survey/learn" variant="ghost" icon="list">
                  Review the guide
                </Button>
              )}
            </div>

            <Card className="pm-stack">
              <div className="pm-cluster">
                <Icon name="shield" />
                <h2 className="pm-h4">Stay safe</h2>
              </div>
              <ul className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)', margin: 0, paddingInlineStart: '1.2em' }}>
                <li>Never approach a dog that seems aggressive or unwell. Count it from a distance, or skip it.</li>
                <li>Walk in daylight, on streets you know.</li>
                <li>Bring a friend if you can. One of you counts, one of you watches the road.</li>
                <li>If you’re bitten, wash the wound with soap and running water for 15 minutes and get a rabies vaccine the same day.</li>
              </ul>
            </Card>

            <MyWalks userId={user.id} />
            <NearbyRoutes />
          </>
        )}
      </div>
    </Page>
  )
}

function hasWalkInProgress() {
  try {
    return JSON.parse(localStorage.getItem(WALK_KEY) || 'null')?.phase === 'walking'
  } catch {
    return false
  }
}

function useQueuedWalks() {
  const [n, setN] = useState(0)
  useEffect(() => {
    const count = () =>
      db.outbox
        .where('kind')
        .equals('survey')
        .filter((i) => i.status !== 'sent')
        .count()
        .then(setN)
        .catch(() => {})
    count()
    return onOutboxChange(count)
  }, [])
  return n
}

function MyWalks({ userId }) {
  const queued = useQueuedWalks()
  const q = useQuery({
    queryKey: ['my_surveys', userId],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('surveys')
          .select('id, status, started_at, ended_at, length_m, mentor_note, survey_observations(count)')
          .eq('walker_id', userId)
          .order('started_at', { ascending: false })
          .limit(50),
      ),
  })
  const rows = q.data ?? []
  return (
    <section className="pm-section pm-stack">
      <h2 className="pm-h3">Your walks</h2>
      {queued > 0 && (
        <Alert icon="clock">
          {queued} walk{queued === 1 ? ' is' : 's are'} saved on your phone and will send when you have signal.
        </Alert>
      )}
      {q.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={q.error} retry={q.refetch} />
      {q.isSuccess && !rows.length && !queued && <p className="pm-muted">No walks yet. Your first one can be short: even 1 km helps.</p>}
      {rows.length > 0 && (
        <ul className="pm-list">
          {rows.map((s) => {
            const st = STATUS[s.status] ?? STATUS.submitted
            const mins = Math.max(1, Math.round((new Date(s.ended_at) - new Date(s.started_at)) / 60000))
            return (
              <li key={s.id} className="pm-row pm-row--stack">
                <div className="pm-row__top">
                  <span className="pm-row__icon">
                    <Icon name="route" />
                  </span>
                  <div className="pm-row__main">
                    <div className="pm-row__title">{dateTime(s.started_at)}</div>
                    <div className="pm-row__meta">
                      {(Number(s.length_m) / 1000).toFixed(2)} km · {mins} min · {num(s.survey_observations?.[0]?.count ?? 0)} animals counted
                    </div>
                  </div>
                  <Chip status={st.chip}>{st.label}</Chip>
                </div>
                {s.mentor_note && <p className="pm-body-sm pm-muted">Reviewer’s note: “{s.mentor_note}”</p>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function NearbyRoutes() {
  const [pos] = useState(() => lastPosition())
  const q = useQuery({
    queryKey: ['survey_routes'],
    queryFn: async () =>
      unwrap(await supabase.from('survey_routes').select('id, name, length_m, geom, created_at').order('created_at', { ascending: false }).limit(300)),
  })
  const routes = useMemo(() => {
    const list = (q.data ?? []).map((r) => {
      const c = r.geom?.coordinates?.[0]
      const start = c ? { lng: c[0], lat: c[1] } : null
      return { ...r, distance: pos && start ? metresBetween(pos, start) : null }
    })
    return list
      .filter((r) => !pos || (r.distance != null && r.distance < 5000))
      .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
      .slice(0, 10)
  }, [q.data, pos])

  return (
    <section className="pm-section pm-stack">
      <h2 className="pm-h3">Routes near you</h2>
      <p className="pm-muted pm-body-sm">
        Walking the same route each time is what makes the numbers comparable month to month. Pick one, or walk your own street.
      </p>
      {q.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={q.error} retry={q.refetch} />
      {q.isSuccess && !routes.length && <p className="pm-muted">No saved routes within 5 km yet. Your walk can be the first.</p>}
      {routes.length > 0 && (
        <ul className="pm-list">
          {routes.map((r) => (
            <li key={r.id}>
              <Link className="pm-row" to={`/survey/walk?route=${r.id}`}>
                <span className="pm-row__icon">
                  <Icon name="route" />
                </span>
                <div className="pm-row__main">
                  <div className="pm-row__title">{r.name}</div>
                  <div className="pm-row__meta">
                    {[r.length_m ? `${(Number(r.length_m) / 1000).toFixed(1)} km long` : null, r.distance != null ? `starts ${distanceLabel(r.distance)} away` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <Icon name="arrow" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
