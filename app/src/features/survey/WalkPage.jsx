import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { lineWkt, metresBetween, watchPosition } from '../../lib/geo'
import { enqueue } from '../../lib/outbox'
import { useBaseMap } from '../../lib/map'
import { SPECIES } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Check, ErrorBox, Field, Loading, Page, PageHeader, Segmented, Select, Stat } from '../../ui'
import { NeedAccount } from '../community/shared'
import { token } from '../community/tokens'
import { BODY_SCORES, emptyWalk, loadWalk, saveWalk } from './walkState'

const MAX_ACCURACY_M = 50
const MIN_STEP_M = 10

const WEATHER = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', hot: 'Hot', cold: 'Cold' }
const TALLY = [
  { k: 'seen', label: 'Marked', sub: 'notch, collar, paint' },
  { k: 'not_seen', label: 'Not marked', sub: 'clearly no mark' },
  { k: 'unsure', label: 'Can’t tell', sub: 'too far, not sure' },
]

export default function WalkPage() {
  const { ready, isMember, isAnonymous, profile } = useAuth()
  const [walk] = useState(loadWalk)
  if (!ready) return <Page narrow><Loading /></Page>
  if (!isMember) {
    return (
      <Page narrow>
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
      <Page narrow>
        <PageHeader eyebrow="Survey walks" title="One short lesson first" />
        <Card className="pm-stack">
          <p>Before your first walk, take the 5-minute guide on reading marks and counting. It makes your numbers count.</p>
          <div>
            <Button to="/survey/learn" variant="sun" icon="list">
              Start the guide
            </Button>
          </div>
        </Card>
      </Page>
    )
  }
  return <Walk />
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

function Walk() {
  const [params] = useSearchParams()
  const qc = useQueryClient()
  const [w, setW] = useState(() => {
    const saved = loadWalk()
    if (saved.phase === 'idle' && params.get('route')) saved.routeId = params.get('route')
    return saved
  })
  const [now, setNow] = useState(() => Date.now())
  const [fix, setFix] = useState(null)
  const [gps, setGps] = useState({ state: 'none', message: 'Waiting for GPS…' })
  const [detail, setDetail] = useState(false)
  const [tooShort, setTooShort] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const goodFix = useRef(null)

  useEffect(() => saveWalk(w), [w])

  const route = useQuery({
    queryKey: ['survey_route', w.routeId],
    queryFn: async () => unwrap(await supabase.from('survey_routes').select('id, name, length_m').eq('id', w.routeId).maybeSingle()),
    enabled: Boolean(w.routeId),
  })

  const walking = w.phase === 'walking'

  // GPS track and screen wake lock while walking.
  useEffect(() => {
    if (!walking) return undefined
    let lock = null
    navigator.wakeLock
      ?.request('screen')
      .then((l) => (lock = l))
      .catch(() => {})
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
          message: e?.code === 1 ? 'Location is switched off for PawMap, so the route can’t be recorded. Turn it on in your browser settings.' : 'Can’t get a GPS fix right now.',
        }),
    )
    return () => {
      stop()
      lock?.release?.().catch(() => {})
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
    navigator.vibrate?.(25)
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
    if (!window.confirm('Throw away this walk? The counts will be lost.')) return
    setW(emptyWalk())
    setTooShort(false)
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
      const summary = { ...summarise(w.obs, metres), minutes: Math.max(1, Math.round((endedAt - w.startedAt) / 60000)), offline: !navigator.onLine }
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

  // ------------------------------------------------------------ done
  if (w.phase === 'done' && w.summary) {
    const s = w.summary
    return (
      <Page narrow>
        <PageHeader eyebrow="Survey walk" title="Walk finished. Thank you!" />
        <div className="pm-stack">
          <div className="pm-stats">
            <Stat icon="dog" value={s.dogs} label="dogs seen" />
            <Stat icon="check" value={s.pctMarked == null ? '—' : `${s.pctMarked}%`} label="of readable dogs marked" />
            <Stat icon="route" value={s.km.toFixed(2)} label="km walked" />
            <Stat icon="clock" value={s.minutes} label="minutes" />
          </div>
          {s.nursing > 0 && <p>You spotted {s.nursing} nursing mother{s.nursing === 1 ? '' : 's'}. That’s exactly what neutering teams need to know.</p>}
          {s.readable < 10 && (
            <p className="pm-muted pm-body-sm">
              An area’s coverage shows once at least 10 dogs have been read as marked or not. Your walk adds to that total.
            </p>
          )}
          <Alert icon="clock">
            {s.offline
              ? 'Your walk is saved on this phone and will send as soon as you have signal. '
              : 'Your walk has been sent. '}
            A reviewer will check it, then it counts toward the area’s numbers and your volunteer hours.
          </Alert>
          <div className="pm-cluster">
            <Button variant="sun" onClick={() => setW(emptyWalk())}>
              Start another walk
            </Button>
            <Button to="/survey" variant="ghost" onClick={() => saveWalk(emptyWalk())}>
              Back to survey walks
            </Button>
          </div>
        </div>
      </Page>
    )
  }

  // ------------------------------------------------------------ before
  if (!walking) {
    return (
      <Page narrow>
        <PageHeader eyebrow="Survey walk" title="Ready to walk?">
          {route.data ? `Route: ${route.data.name}` : 'Walk your usual street, or any route you can repeat next month.'}
        </PageHeader>
        <div className="pm-stack">
          <Card className="pm-stack">
            <ul className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)', margin: 0, paddingInlineStart: '1.2em' }}>
              <li>Tap once for every animal you see. Count each dog once.</li>
              <li>Keep the screen on. It works without signal and sends when you’re back online.</li>
              <li>Never approach an aggressive dog. Walk in daylight, with a friend if you can.</li>
            </ul>
          </Card>
          <Field label="Weather" optional htmlFor="walk-weather">
            <Select id="walk-weather" value={w.weather} onChange={(e) => setW((cur) => ({ ...cur, weather: e.target.value }))}>
              <option value="">Choose…</option>
              {Object.entries(WEATHER).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </Select>
          </Field>
          <Button variant="sun" size="lg" block icon="route" onClick={start}>
            Start walking
          </Button>
          <Link to="/survey/learn" className="pm-body-sm">Need a refresher on marks?</Link>
        </div>
      </Page>
    )
  }

  // ------------------------------------------------------------ walking
  return (
    <Page narrow>
      <div className="pm-stack">
        <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
          <h1 className="pm-h3">{route.data ? route.data.name : 'Survey walk'}</h1>
          <span className="pm-gps" data-state={gps.state}>
            {gps.state === 'ok' ? 'GPS good' : gps.state === 'weak' ? 'GPS weak' : 'No GPS'}
          </span>
        </div>
        {gps.state !== 'ok' && <p className="pm-body-sm pm-muted">{gps.message}</p>}

        <div className="pm-walk-stats">
          <Stat value={fmtTime(now - w.startedAt)} label="time" />
          <Stat value={(metres / 1000).toFixed(2)} label="km" />
          <Stat value={live.animals} label={live.pctMarked == null ? 'counted' : `counted · ${live.pctMarked}% marked`} />
        </div>

        <TrackMap points={w.points} here={fix} />

        <div className="pm-tally" role="group" aria-label="Tap once per dog">
          {TALLY.map((t) => (
            <button key={t.k} type="button" data-k={t.k} onClick={() => tally(t.k)}>
              {t.label}
              <small>{t.sub}</small>
            </button>
          ))}
        </div>

        {detail && last && <DetailRow obs={last} onChange={editLast} onDone={() => setDetail(false)} />}

        <div className="pm-cluster">
          <Button variant="ghost" size="sm" disabled={!w.obs.length} onClick={undo}>
            Undo last
          </Button>
          <Select aria-label="Weather" value={w.weather} onChange={(e) => setW((cur) => ({ ...cur, weather: e.target.value }))} style={{ width: 'auto' }}>
            <option value="">Weather…</option>
            {Object.entries(WEATHER).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </div>

        {last?.injured && (
          <Alert kind="warning" icon="heart">
            If that animal needs help now, <Link to="/report">make a quick report</Link>. Your walk is saved and will be here when you come back.
          </Alert>
        )}

        {tooShort && (
          <Alert kind="warning" icon="route">
            We need at least two GPS points (about {MIN_STEP_M} m of walking with GPS on) to measure your route. Keep walking a little, or check that
            location is switched on.
          </Alert>
        )}
        <ErrorBox error={error} />

        <div className="pm-sticky-actions">
          <Button variant="ghost" onClick={discard}>
            Discard
          </Button>
          <Button variant="teal" icon="check" busy={busy} onClick={finish}>
            Finish walk
          </Button>
        </div>
      </div>
    </Page>
  )
}

function DetailRow({ obs, onChange, onDone }) {
  return (
    <Card className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-3)' }}>
      <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
        <b>Details (optional)</b>
        <Button size="sm" variant="ghost" icon="check" onClick={onDone}>
          Done
        </Button>
      </div>
      <div className="pm-cluster">
        <Select aria-label="Species" value={obs.species} onChange={(e) => onChange({ species: e.target.value })} style={{ width: 'auto' }}>
          {Object.entries(SPECIES).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </Select>
        <Segmented
          name="obs-age"
          value={obs.age}
          onChange={(v) => onChange({ age: v })}
          options={[
            { value: 'puppy', label: 'Puppy' },
            { value: 'young', label: 'Young' },
            { value: 'adult', label: 'Adult' },
          ]}
        />
      </div>
      <div className="pm-cluster">
        <Check
          label="Female, nursing"
          checked={obs.nursing}
          onChange={(e) => onChange({ nursing: e.target.checked, sex: e.target.checked ? 'female' : obs.sex === 'female' ? 'unknown' : obs.sex })}
        />
        <Check label="Skin problem" checked={obs.skin} onChange={(e) => onChange({ skin: e.target.checked })} />
        <Check label="Injured" checked={obs.injured} onChange={(e) => onChange({ injured: e.target.checked })} />
        <Check label="Owned / collar" checked={obs.owned === true} onChange={(e) => onChange({ owned: e.target.checked ? true : null })} />
      </div>
      <div>
        <span className="pm-label">Body condition</span>
        <div className="pm-scale" role="group" aria-label="Body condition">
          {BODY_SCORES.map((b) => (
            <button
              key={b.v}
              type="button"
              aria-pressed={obs.bodyScore === b.v}
              title={b.help}
              onClick={() => onChange({ bodyScore: obs.bodyScore === b.v ? null : b.v })}
            >
              <b>{b.v}</b>
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </Card>
  )
}

function TrackMap({ points, here }) {
  const ref = useRef(null)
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
  const dataRef = useRef(geo)
  useEffect(() => {
    dataRef.current = geo
  }, [geo])

  const start = here ?? points[points.length - 1]
  const { mapRef, ready } = useBaseMap(ref, {
    center: start ? { lng: start.lng, lat: start.lat } : undefined,
    zoom: 16,
    onStyle: (map) => {
      map.addSource('walk', { type: 'geojson', data: dataRef.current })
      map.addLayer({
        id: 'walk-line',
        type: 'line',
        source: 'walk',
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': token('--pm-accent-strong'), 'line-width': 5 },
      })
      map.addLayer({
        id: 'walk-here',
        type: 'circle',
        source: 'walk',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 8,
          'circle-color': token('--pm-accent'),
          'circle-stroke-width': 3,
          'circle-stroke-color': token('--pm-surface'),
        },
      })
    },
  })

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    map.getSource('walk')?.setData(geo)
    if (here) map.easeTo({ center: [here.lng, here.lat], duration: 600 })
  }, [ready, geo, here, mapRef])

  return (
    <div className="pm-mini-map">
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
    </div>
  )
}
