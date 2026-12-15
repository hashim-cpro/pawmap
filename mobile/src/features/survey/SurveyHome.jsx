import { useCallback, useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { listItems, onOutboxChange } from '../../lib/outbox'
import { distanceLabel, lastPosition, metresBetween } from '../../lib/geo'
import { dateTime, num } from '../../lib/format'
import { border, fonts, radius, useTheme } from '../../theme'
import {
  Alert,
  AlertText,
  Button,
  Card,
  Chip,
  Cluster,
  ErrorBox,
  Icon,
  Loading,
  Page,
  PageHeader,
  Row,
  Section,
  Skeleton,
  Stack,
  T,
  TextLink,
} from '../../ui'
import { NeedAccount } from '../community/shared'
import { loadWalk } from './walkState'

// Mirrors app/src/features/survey/SurveyHome.jsx. Change it there first, then here.

const STATUS = {
  submitted: { label: 'Waiting for review', chip: undefined },
  approved: { label: 'Approved', chip: 'resolved' },
  rejected: { label: 'Not approved', chip: 'injured' },
}

const B = ({ children }) => <T style={{ fontFamily: fonts.bodyBlack }}>{children}</T>

/** A bulleted list (`<ul class="pm-stack">`). */
function Bullets({ items }) {
  return (
    <View style={{ gap: 8 }}>
      {items.map((parts, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <T>•</T>
          <T style={{ flex: 1 }}>{parts}</T>
        </View>
      ))}
    </View>
  )
}

/** Whether a walk is in progress, re-read each time the screen comes into view. */
function useWalkInProgress() {
  const [inProgress, setInProgress] = useState(false)
  useFocusEffect(
    useCallback(() => {
      let live = true
      loadWalk().then((w) => live && setInProgress(w.phase === 'walking'))
      return () => {
        live = false
      }
    }, []),
  )
  return inProgress
}

export default function SurveyHome() {
  const { ready, user, isMember, isAnonymous, profile } = useAuth()
  const inProgress = useWalkInProgress()
  if (!ready) return <Page><Loading /></Page>

  const trained = Boolean(profile?.survey_trained_at)
  const startTo = inProgress || trained ? '/survey/walk' : '/survey/learn'

  return (
    <Page>
      <PageHeader eyebrow="Survey walks" title="Count the dogs on your street">
        The numbers that change decisions come from people walking the same route and counting carefully.
      </PageHeader>

      <Stack>
        <Card style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            Why it matters
          </T>
          <T>
            On a survey walk you tap once for every dog you see, and note whether it has a vaccination mark: an ear-notch, a collar or a paint
            mark. Your phone records the route.
          </T>
          <Bullets
            items={[
              [<B key="b">Dogs per km</B>, ' shows whether the street population is growing or shrinking.'],
              [<B key="b">% marked</B>, ' estimates how many dogs are vaccinated: the area’s coverage.'],
              ['When ', <B key="b">70%</B>, ' of dogs are vaccinated, rabies stops spreading. That’s the target on every area meter.'],
            ]}
          />
          <T v="bodySm" muted>
            Quick reports show where help is needed. Only survey walks can show the real numbers, so a single careful walk is worth a lot.
          </T>
        </Card>

        {!isMember ? (
          <NeedAccount anonymous={isAnonymous} title="Survey walks need a free account">
            So reviewers can check walks and log your volunteer hours.
          </NeedAccount>
        ) : (
          <>
            {inProgress && (
              <Alert kind="warning" icon="route">
                <AlertText kind="warning">
                  You have a walk in progress. <TextLink to="/survey/walk">Carry on walking</TextLink>
                </AlertText>
              </Alert>
            )}
            <Cluster>
              <Button to={startTo} variant="sun" size="lg" icon="route">
                {inProgress ? 'Back to my walk' : trained ? 'Start a walk' : 'Learn how (5 min), then walk'}
              </Button>
              {trained && (
                <Button to="/survey/learn" variant="ghost" icon="list">
                  Review the guide
                </Button>
              )}
            </Cluster>

            <Card style={{ gap: 16 }}>
              <Cluster>
                <Icon name="shield" />
                <T v="h4" accessibilityRole="header">
                  Stay safe
                </T>
              </Cluster>
              <Bullets
                items={[
                  ['Never approach a dog that seems aggressive or unwell. Count it from a distance, or skip it.'],
                  ['Walk in daylight, on streets you know.'],
                  ['Bring a friend if you can. One of you counts, one of you watches the road.'],
                  ['If you’re bitten, wash the wound with soap and running water for 15 minutes and get a rabies vaccine the same day.'],
                ]}
              />
            </Card>

            <MyWalks userId={user.id} />
            <NearbyRoutes />
          </>
        )}
      </Stack>
    </Page>
  )
}

/** Survey walks still waiting in the outbox. */
async function countQueuedWalks() {
  try {
    const items = await listItems()
    return items.filter((i) => i.kind === 'survey' && i.status !== 'sent').length
  } catch {
    return 0
  }
}

function useQueuedWalks() {
  const [n, setN] = useState(0)
  useEffect(() => {
    const count = () => countQueuedWalks().then(setN)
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
    <Section first>
      <T v="h3" accessibilityRole="header">
        Your walks
      </T>
      {queued > 0 && (
        <Alert icon="clock">
          {`${queued} walk${queued === 1 ? ' is' : 's are'} saved on your phone and will send when you have signal.`}
        </Alert>
      )}
      {q.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={q.error} retry={q.refetch} />
      {q.isSuccess && !rows.length && !queued && <T muted>No walks yet. Your first one can be short: even 1 km helps.</T>}
      {rows.length > 0 && (
        <Stack gap={12}>
          {rows.map((s) => {
            const st = STATUS[s.status] ?? STATUS.submitted
            const mins = Math.max(1, Math.round((new Date(s.ended_at) - new Date(s.started_at)) / 60000))
            return <WalkRow key={s.id} s={s} st={st} mins={mins} />
          })}
        </Stack>
      )}
    </Section>
  )
}

/** `pm-row pm-row--stack` for one of your walks. */
function WalkRow({ s, st, mins }) {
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
          <Icon name="route" color={c.text} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <T style={{ fontFamily: fonts.bodyBlack }}>{dateTime(s.started_at)}</T>
          <T v="bodySm" muted>
            {(Number(s.length_m) / 1000).toFixed(2)} km · {mins} min · {num(s.survey_observations?.[0]?.count ?? 0)} animals counted
          </T>
        </View>
        <Chip status={st.chip}>{st.label}</Chip>
      </View>
      {s.mentor_note && (
        <T v="bodySm" muted>
          Reviewer’s note: “{s.mentor_note}”
        </T>
      )}
    </View>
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
    <Section>
      <T v="h3" accessibilityRole="header">
        Routes near you
      </T>
      <T v="bodySm" muted>
        Walking the same route each time is what makes the numbers comparable month to month. Pick one, or walk your own street.
      </T>
      {q.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={q.error} retry={q.refetch} />
      {q.isSuccess && !routes.length && <T muted>No saved routes within 5 km yet. Your walk can be the first.</T>}
      {routes.length > 0 && (
        <Stack gap={12}>
          {routes.map((r) => (
            <Row
              key={r.id}
              to={`/survey/walk?route=${r.id}`}
              icon="route"
              title={r.name}
              meta={[
                r.length_m ? `${(Number(r.length_m) / 1000).toFixed(1)} km long` : null,
                r.distance != null ? `starts ${distanceLabel(r.distance)} away` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              right={<Icon name="arrow" />}
            />
          ))}
        </Stack>
      )}
    </Section>
  )
}
