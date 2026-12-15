import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert as RNAlert, Pressable, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native'
import NetInfo from '@react-native-community/netinfo'
import * as Haptics from 'expo-haptics'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { lineWkt, metresBetween, watchPosition } from '../../lib/geo'
import { enqueue } from '../../lib/outbox'
import { BaseMap } from '../../lib/map'
import { SPECIES } from '../../lib/format'
import { border, fonts, lift, palette, radius, text, useTheme } from '../../theme'
import {
  Alert,
  AlertText,
  Button,
  Card,
  Check,
  Cluster,
  ErrorBox,
  Field,
  Loading,
  Page,
  PageHeader,
  Segmented,
  Select,
  Stack,
  Stat,
  Stats,
  T,
  TextLink,
  motion,
} from '../../ui'
import { NeedAccount } from '../community/shared'
import { token } from '../community/tokens'
import { BODY_SCORES, emptyWalk, saveWalk, useSavedWalk } from './walkState'

// Mirrors app/src/features/survey/WalkPage.jsx. Change it there first, then here.

const MAX_ACCURACY_M = 50
const MIN_STEP_M = 10

const WEATHER = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', hot: 'Hot', cold: 'Cold' }
const WEATHER_OPTIONS = Object.entries(WEATHER).map(([k, v]) => ({ value: k, label: v }))
const TALLY = [
  { k: 'seen', label: 'Marked', sub: 'notch, collar, paint' },
  { k: 'not_seen', label: 'Not marked', sub: 'clearly no mark' },
  { k: 'unsure', label: 'Can’t tell', sub: 'too far, not sure' },
]
const SPECIES_OPTIONS = Object.entries(SPECIES).map(([k, v]) => ({ value: k, label: v.label }))

export default function WalkPage() {
  const { ready, isMember, isAnonymous, profile } = useAuth()
  const walk = useSavedWalk()
  if (!ready || !walk) return <Page><Loading /></Page>
  if (!isMember) {
    return (
      <Page>
        <PageHeader eyebrow="Survey walks" title="Survey walk" />
        <NeedAccount anonymous={isAnonymous} title="Survey walks need a free account">
          So a reviewer can check your walk and your hours are logged.
        </NeedAccount>
      </Page>
    )
  }
  // Offline the profile may not load; don't block a walk on that.
  if (walk.phase === 'idle' && profile && !profile.survey_trained_at) {
    return (
      <Page>
        <PageHeader eyebrow="Survey walks" title="One short lesson first" />
        <Card style={{ gap: 16 }}>
          <T>Before your first walk, take the 5-minute guide on reading marks and counting. It makes your numbers count.</T>
          <Button to="/survey/learn" variant="sun" icon="list">
            Start the guide
          </Button>
        </Card>
      </Page>
    )
  }
  return <Walk saved={walk} />
}

function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

function trackLength(points) {
  let m = 0
  for (let i = 1; i < points.length; i++) m += metresBetween(points[i - 1], points[i])
  return m
}

function summarise(obs, metres) {
  const dogs = obs.filter((o) => o.species === 'dog')
  const marked = dogs.filter((o) => o.marked === 'seen').length
  const readable = dogs.filter((o) => o.marked !== 'unsure').length
  return {
    animals: obs.length,
    dogs: dogs.length,
    marked,
    readable,
    pctMarked: readable ? Math.round((marked / readable) * 100) : null,
    nursing: obs.filter((o) => o.nursing).length,
    km: metres / 1000,
  }
}

const isOnline = async () => (await NetInfo.fetch()).isConnected !== false

function Walk({ saved }) {
  const params = useLocalSearchParams()
  const qc = useQueryClient()
  const [w, setW] = useState(() => {
    const s = { ...saved }
    if (s.phase === 'idle' && params.route) s.routeId = String(params.route)
    return s
  })
  const [now, setNow] = useState(() => Date.now())
  const [fix, setFix] = useState(null)
  const [gps, setGps] = useState({ state: 'none', message: 'Waiting for GPS…' })
  const [detail, setDetail] = useState(false)
  const [tooShort, setTooShort] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const goodFix = useRef(null)

  useEffect(() => {
    saveWalk(w)
  }, [w])

  const route = useQuery({
    queryKey: ['survey_route', w.routeId],
    queryFn: async () => unwrap(await supabase.from('survey_routes').select('id, name, length_m').eq('id', w.routeId).maybeSingle()),
    enabled: Boolean(w.routeId),
  })

  const walking = w.phase === 'walking'

  // GPS track and screen kept awake while walking.
  useEffect(() => {
    if (!walking) return undefined
    activateKeepAwakeAsync('walk').catch(() => {})
    const stop = watchPosition(
      (p) => {
        setFix(p)
        if (p.accuracy > MAX_ACCURACY_M) {
          setGps({ state: 'weak', message: `GPS is weak (±${p.accuracy} m). Keep walking; it usually improves outdoors.` })
          return
        }
        setGps({ state: 'ok', message: `GPS good (±${p.accuracy} m)` })
        goodFix.current = p
        setW((cur) => {
          if (cur.phase !== 'walking') return cur
          const last = cur.points[cur.points.length - 1]
          if (last && metresBetween(last, p) < MIN_STEP_M) return cur
          return { ...cur, points: [...cur.points, { lng: p.lng, lat: p.lat, t: p.t ?? Date.now() }] }
        })
      },
      (e) =>
        setGps({
          state: 'none',
          // geo.js rejects with "Location is switched off…" when permission is refused.
          message: /switched off/i.test(e?.message ?? '')
            ? 'Location is switched off for PawMap, so the route can’t be recorded. Turn it on in your phone settings.'
            : 'Can’t get a GPS fix right now.',
        }),
    )
    return () => {
      deactivateKeepAwake('walk')
      stop()
    }
  }, [walking])

  useEffect(() => {
    if (!walking) return undefined
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [walking])

  const metres = useMemo(() => trackLength(w.points), [w.points])
  const live = useMemo(() => summarise(w.obs, metres), [w.obs, metres])
  const last = w.obs[w.obs.length - 1]

  function start() {
    setError(null)
    setTooShort(false)
    setW((cur) => ({ ...cur, phase: 'walking', startedAt: Date.now(), points: [], obs: [], summary: null }))
  }

  function tally(marked) {
    const f = goodFix.current
    const o = {
      species: 'dog',
      marked,
      age: 'adult',
      sex: 'unknown',
      nursing: false,
      bodyScore: null,
      skin: false,
      injured: false,
      owned: null,
      lng: f?.lng ?? null,
      lat: f?.lat ?? null,
      t: Date.now(),
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
    setW((cur) => ({ ...cur, obs: [...cur.obs, o] }))
    setDetail(true)
  }

  function editLast(patch) {
    setW((cur) => {
      if (!cur.obs.length) return cur
      const obs = cur.obs.slice()
      obs[obs.length - 1] = { ...obs[obs.length - 1], ...patch }
      return { ...cur, obs }
    })
  }

  function undo() {
    setW((cur) => ({ ...cur, obs: cur.obs.slice(0, -1) }))
    setDetail(false)
    motion.toast('Last tap removed')
  }

  function discard() {
    RNAlert.alert('Throw away this walk?', 'The counts will be lost.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setW(emptyWalk())
          setTooShort(false)
        },
      },
    ])
  }

  async function finish() {
    setError(null)
    if (w.points.length < 2) {
      setTooShort(true)
      return
    }
    setBusy(true)
    try {
      const endedAt = Date.now()
      await enqueue('survey', {
        trackWkt: lineWkt(w.points),
        startedAt: w.startedAt,
        endedAt,
        weather: w.weather || null,
        routeId: w.routeId || null,
        observations: w.obs,
      })
      const summary = {
        ...summarise(w.obs, metres),
        minutes: Math.max(1, Math.round((endedAt - w.startedAt) / 60000)),
        offline: !(await isOnline()),
      }
      setW({ ...emptyWalk(), phase: 'done', summary })
      setDetail(false)
      qc.invalidateQueries({ queryKey: ['my_surveys'] })
      motion.celebrate('Walk saved. Thank you!')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const setWeather = (v) => setW((cur) => ({ ...cur, weather: v }))

  // ------------------------------------------------------------ done
  if (w.phase === 'done' && w.summary) {
    const s = w.summary
    return (
      <Page>
        <PageHeader eyebrow="Survey walk" title="Walk finished. Thank you!" />
        <Stack>
          <Stats>
            <Stat icon="dog" value={s.dogs} label="dogs seen" />
            <Stat icon="check" value={s.pctMarked == null ? '—' : `${s.pctMarked}%`} label="of readable dogs marked" />
            <Stat icon="route" value={s.km.toFixed(2)} label="km walked" />
            <Stat icon="clock" value={s.minutes} label="minutes" />
          </Stats>
          {s.nursing > 0 && (
            <T>
              You spotted {s.nursing} nursing mother{s.nursing === 1 ? '' : 's'}. That’s exactly what neutering teams need to know.
            </T>
          )}
          {s.readable < 10 && (
            <T v="bodySm" muted>
              An area’s coverage shows once at least 10 dogs have been read as marked or not. Your walk adds to that total.
            </T>
          )}
          <Alert icon="clock">
            {(s.offline
              ? 'Your walk is saved on this phone and will send as soon as you have signal. '
              : 'Your walk has been sent. ') +
              'A reviewer will check it, then it counts toward the area’s numbers and your volunteer hours.'}
          </Alert>
          <Cluster>
            <Button variant="sun" onPress={() => setW(emptyWalk())}>
              Start another walk
            </Button>
            <Button to="/survey" variant="ghost" onPress={() => saveWalk(emptyWalk())}>
              Back to survey walks
            </Button>
          </Cluster>
        </Stack>
      </Page>
    )
  }

  // ------------------------------------------------------------ before
  if (!walking) {
    return (
      <Page>
        <PageHeader eyebrow="Survey walk" title="Ready to walk?">
          {route.data ? `Route: ${route.data.name}` : 'Walk your usual street, or any route you can repeat next month.'}
        </PageHeader>
        <Stack>
          <Card>
            <View style={{ gap: 8 }}>
              {[
                'Tap once for every animal you see. Count each dog once.',
                'Keep the screen on. It works without signal and sends when you’re back online.',
                'Never approach an aggressive dog. Walk in daylight, with a friend if you can.',
              ].map((line) => (
                <View key={line} style={{ flexDirection: 'row', gap: 8 }}>
                  <T>•</T>
                  <T style={{ flex: 1 }}>{line}</T>
                </View>
              ))}
            </View>
          </Card>
          <Field label="Weather" optional>
            <Select title="Weather" placeholder="Choose…" value={w.weather || null} onChange={setWeather} options={WEATHER_OPTIONS} />
          </Field>
          <Button variant="sun" size="lg" block icon="route" onPress={start}>
            Start walking
          </Button>
          <T v="bodySm">
            <TextLink to="/survey/learn">Need a refresher on marks?</TextLink>
          </T>
        </Stack>
      </Page>
    )
  }

  // ------------------------------------------------------------ walking
  return (
    <Page footer={<StickyActions busy={busy} onDiscard={discard} onFinish={finish} />}>
      <Stack>
        <Cluster style={{ justifyContent: 'space-between' }}>
          <T v="h3" accessibilityRole="header">
            {route.data ? route.data.name : 'Survey walk'}
          </T>
          <GpsBadge state={gps.state} />
        </Cluster>
        {gps.state !== 'ok' && (
          <T v="bodySm" muted>
            {gps.message}
          </T>
        )}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <WalkStat value={fmtTime(now - w.startedAt)} label="time" />
          <WalkStat value={(metres / 1000).toFixed(2)} label="km" />
          <WalkStat value={live.animals} label={live.pctMarked == null ? 'counted' : `counted · ${live.pctMarked}% marked`} />
        </View>

        <TrackMap points={w.points} here={fix} />

        <View style={{ flexDirection: 'row', gap: 12 }} accessibilityRole="none" accessibilityLabel="Tap once per dog">
          {TALLY.map((t) => (
            <TallyButton key={t.k} k={t.k} label={t.label} sub={t.sub} onPress={() => tally(t.k)} />
          ))}
        </View>

        {detail && last && <DetailRow obs={last} onChange={editLast} onDone={() => setDetail(false)} />}

        <Cluster>
          <Button variant="ghost" size="sm" disabled={!w.obs.length} onPress={undo}>
            Undo last
          </Button>
          <View style={{ minWidth: 150 }}>
            <Select title="Weather" placeholder="Weather…" value={w.weather || null} onChange={setWeather} options={WEATHER_OPTIONS} />
          </View>
        </Cluster>

        {last?.injured && (
          <Alert kind="warning" icon="heart">
            <AlertText kind="warning">
              If that animal needs help now, <TextLink to="/report">make a quick report</TextLink>. Your walk is saved and will be here when you
              come back.
            </AlertText>
          </Alert>
        )}

        {tooShort && (
          <Alert kind="warning" icon="route">
            <AlertText kind="warning">
              We need at least two GPS points (about {MIN_STEP_M} m of walking with GPS on) to measure your route. Keep walking a little, or check
              that location is switched on.
            </AlertText>
          </Alert>
        )}
        <ErrorBox error={error} />
      </Stack>
    </Page>
  )
}

/** `pm-sticky-actions`: Discard / Finish walk, pinned under the scrolling page. */
function StickyActions({ busy, onDiscard, onFinish }) {
  const { c } = useTheme()
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, backgroundColor: c.bg }}>
      <View
        style={{
          flexDirection: 'row',
          gap: 12,
          padding: 12,
          borderWidth: border.thin,
          borderColor: c.outlineSoft,
          borderRadius: radius.lg,
          backgroundColor: c.bg,
        }}
      >
        <View style={{ flex: 1 }}>
          <Button variant="ghost" block onPress={onDiscard}>
            Discard
          </Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button variant="teal" icon="check" block busy={busy} onPress={onFinish}>
            Finish walk
          </Button>
        </View>
      </View>
    </View>
  )
}

/** `pm-gps`: a coloured dot and a short label. */
function GpsBadge({ state }) {
  const { c } = useTheme()
  const dot = state === 'ok' ? c.status.found.solid : state === 'weak' ? c.status.sighting.solid : c.status.injured.solid
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityLiveRegion="polite">
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot, borderWidth: 2, borderColor: c.outline }} />
      <T style={{ fontFamily: fonts.bodyBold, fontSize: text.sm }}>{state === 'ok' ? 'GPS good' : state === 'weak' ? 'GPS weak' : 'No GPS'}</T>
    </View>
  )
}

/** `.pm-walk-stats .pm-stat`: compact stats, three across. */
function WalkStat({ value, label }) {
  const { c } = useTheme()
  return (
    <View
      style={{
        flex: 1,
        gap: 2,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderWidth: border.thin,
        borderColor: c.outlineSoft,
        borderRadius: radius.md,
        backgroundColor: c.surface,
      }}
    >
      <T style={{ fontFamily: fonts.displayBold, fontSize: text.xl, lineHeight: text.xl * 1.1 }}>{value}</T>
      <T v="bodySm" muted>
        {label}
      </T>
    </View>
  )
}

/** `pm-tally` button: big sticker tap target, one per dog. */
function TallyButton({ k, label, sub, onPress }) {
  const { c } = useTheme()
  const bg = k === 'seen' ? c.status.resolved.solid : k === 'not_seen' ? c.status.urgent.solid : c.surface
  const fg = k === 'unsure' ? c.text : palette.ink
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${sub}`}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flex: 1,
          minHeight: 96,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 6,
          paddingVertical: 8,
          ...radius.sticker,
          borderWidth: border.thick,
          borderColor: c.outline,
          backgroundColor: bg,
        },
        lift(c.outline, pressed ? 3 : 5),
        pressed && { transform: [{ translateY: 3 }] },
      ]}
    >
      <T center style={{ fontFamily: fonts.displayBold, fontSize: text.lg, lineHeight: text.lg * 1.1, color: fg }}>
        {label}
      </T>
      <T center style={{ fontFamily: fonts.bodySemi, fontSize: text.xs, lineHeight: text.xs * 1.3, marginTop: 4, color: fg }}>
        {sub}
      </T>
    </Pressable>
  )
}

function DetailRow({ obs, onChange, onDone }) {
  const half = { flexGrow: 1, flexBasis: '46%' }
  return (
    <Card style={{ gap: 12 }}>
      <Cluster style={{ justifyContent: 'space-between' }}>
        <T style={{ fontFamily: fonts.bodyBlack }}>Details (optional)</T>
        <Button size="sm" variant="ghost" icon="check" onPress={onDone}>
          Done
        </Button>
      </Cluster>
      <Select title="Species" value={obs.species} onChange={(v) => onChange({ species: v })} options={SPECIES_OPTIONS} />
      <Segmented
        cols={3}
        value={obs.age}
        onChange={(v) => onChange({ age: v })}
        options={[
          { value: 'puppy', label: 'Puppy' },
          { value: 'young', label: 'Young' },
          { value: 'adult', label: 'Adult' },
        ]}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
        <View style={half}>
          <Check
            label="Female, nursing"
            checked={obs.nursing}
            onChange={(on) => onChange({ nursing: on, sex: on ? 'female' : obs.sex === 'female' ? 'unknown' : obs.sex })}
          />
        </View>
        <View style={half}>
          <Check label="Skin problem" checked={obs.skin} onChange={(on) => onChange({ skin: on })} />
        </View>
        <View style={half}>
          <Check label="Injured" checked={obs.injured} onChange={(on) => onChange({ injured: on })} />
        </View>
        <View style={half}>
          <Check label="Owned / collar" checked={obs.owned === true} onChange={(on) => onChange({ owned: on ? true : null })} />
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <T v="label">Body condition</T>
        <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel="Body condition">
          {BODY_SCORES.map((b) => (
            <ScaleButton key={b.v} b={b} on={obs.bodyScore === b.v} onPress={() => onChange({ bodyScore: obs.bodyScore === b.v ? null : b.v })} />
          ))}
        </View>
      </View>
    </Card>
  )
}

/** `pm-scale` button: one step of the 1–5 body condition scale. */
function ScaleButton({ b, on, onPress }) {
  const { c } = useTheme()
  const fg = on ? c.accentOn : c.text
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${b.v} ${b.label}`}
      accessibilityHint={b.help}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {})
        onPress()
      }}
      style={{
        flex: 1,
        minHeight: 44,
        padding: 4,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        borderWidth: border.thin,
        borderColor: on ? c.outline : c.outlineSoft,
        backgroundColor: on ? c.accent : c.surface,
      }}
    >
      <T style={{ fontFamily: fonts.displayBold, fontSize: text.lg, lineHeight: text.lg * 1.15, color: fg }}>{b.v}</T>
      <T center style={{ fontFamily: fonts.bodyBold, fontSize: text.xs, lineHeight: text.xs * 1.15, color: fg }}>
        {b.label}
      </T>
    </Pressable>
  )
}

function TrackMap({ points, here }) {
  const { c } = useTheme()
  const cameraRef = useRef(null)
  const geo = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: [
        points.length > 1 && {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: points.map((p) => [p.lng, p.lat]) },
        },
        here && { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [here.lng, here.lat] } },
      ].filter(Boolean),
    }),
    [points, here],
  )

  const [start] = useState(() => {
    const s = here ?? points[points.length - 1]
    return s ? { lng: s.lng, lat: s.lat } : undefined
  })

  useEffect(() => {
    if (here) cameraRef.current?.easeTo({ center: [here.lng, here.lat], duration: 600 })
  }, [here])

  return (
    <View style={{ height: 240, borderRadius: radius.md, overflow: 'hidden', borderWidth: border.thick, borderColor: c.outline }}>
      <BaseMap center={start} zoom={16} cameraRef={cameraRef}>
        <GeoJSONSource id="walk" data={geo}>
          <Layer
            id="walk-line"
            type="line"
            filter={['==', ['geometry-type'], 'LineString']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': token(c, '--pm-accent-strong'), 'line-width': 5 }}
          />
          <Layer
            id="walk-here"
            type="circle"
            filter={['==', ['geometry-type'], 'Point']}
            paint={{
              'circle-radius': 8,
              'circle-color': token(c, '--pm-accent'),
              'circle-stroke-width': 3,
              'circle-stroke-color': token(c, '--pm-surface'),
            }}
          />
        </GeoJSONSource>
      </BaseMap>
    </View>
  )
}
