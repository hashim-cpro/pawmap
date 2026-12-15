import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { useBaseMap, maplibregl, pinElement } from '../../lib/map'
import { getPosition, searchPlaces, lastPosition } from '../../lib/geo'
import { PLACE_KINDS, REPORT_TYPES } from '../../lib/format'
import { Button, Card, Icon, Input } from '../../ui'
import AreaPanel from './AreaPanel'

// What the hexagons are coloured by. The public map only ever shows
// area-level numbers (no pins for animals), as the purpose plan requires.
const MODES = [
  { id: 'coverage', label: 'Vaccinated' },
  { id: 'activity', label: 'Reports' },
  { id: 'cases', label: 'Help needed' },
]

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

function fillExpression(mode) {
  if (mode === 'coverage') {
    // Below 70% warms toward coral; 70% and above is the mint "safe" colour.
    return [
      'case',
      ['==', ['get', 'coverage'], null],
      css('--pm-surface-sunk') || '#e6f4f4',
      ['step', ['get', 'coverage'], css('--pm-coral-400') || '#ff7b6b', 30, css('--pm-sun-400') || '#f9b54b', 50, css('--pm-sun-300') || '#fdcd7b', 70, css('--pm-mint-400') || '#5fd3a5'],
    ]
  }
  if (mode === 'cases') {
    return [
      'case',
      ['>', ['coalesce', ['get', 'open_cases'], 0], 0],
      css('--pm-coral-400') || '#ff7b6b',
      ['>', ['coalesce', ['get', 'resolved'], 0], 0],
      css('--pm-mint-400') || '#5fd3a5',
      css('--pm-surface-sunk') || '#e6f4f4',
    ]
  }
  return [
    'interpolate',
    ['linear'],
    ['coalesce', ['get', 'reports'], 0],
    0,
    css('--pm-sun-100') || '#fff0d2',
    5,
    css('--pm-sun-300') || '#fdcd7b',
    20,
    css('--pm-pink-400') || '#ff83d1',
    60,
    css('--pm-pink-600') || '#d63a9e',
  ]
}

export default function MapPage() {
  const { isMember, orgs } = useAuth()
  const navigate = useNavigate()
  const containerRef = useRef(null)
  const [mode, setMode] = useState('coverage')
  const [area, setArea] = useState(null)
  const [locating, setLocating] = useState(false)
  const [locError, setLocError] = useState(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [showPlaces, setShowPlaces] = useState(true)
  const [empty, setEmpty] = useState(false)
  const modeRef = useRef(mode)
  modeRef.current = mode
  const placeMarkers = useRef([])
  const meMarker = useRef(null)

  const loadCells = useCallback(async (map) => {
    if (!map || !map.getSource('cells')) return
    const b = map.getBounds()
    const zoom = Math.floor(map.getZoom())
    try {
      const fc = await rpc('get_map_cells', { w: b.getWest(), s: b.getSouth(), e: b.getEast(), n: b.getNorth(), zoom })
      map.getSource('cells')?.setData(fc)
      setEmpty(!fc?.features?.length)
    } catch {
      /* offline: keep what is drawn */
    }
  }, [])

  const loadPlaces = useCallback(async (map) => {
    placeMarkers.current.forEach((m) => m.remove())
    placeMarkers.current = []
    if (!map || !showPlaces || map.getZoom() < 10) return
    const c = map.getCenter()
    try {
      const places = await rpc('nearest_places', { lng: c.lng, lat: c.lat, kinds: null, lim: 30 })
      for (const p of places) {
        const el = pinElement({ family: 'place', icon: PLACE_KINDS[p.kind]?.icon ?? 'hospital', label: p.name })
        const popup = new maplibregl.Popup({ offset: 30, closeButton: true }).setHTML(
          `<strong>${escapeHtml(p.name)}</strong>${p.status === 'demo' ? ' <em>(sample)</em>' : ''}<br/>${escapeHtml(
            PLACE_KINDS[p.kind]?.label ?? '',
          )}${p.phone ? `<br/><a href="tel:${escapeHtml(p.phone)}">${escapeHtml(p.phone)}</a>` : ''}${
            p.hours ? `<br/>${escapeHtml(p.hours)}` : ''
          }`,
        )
        placeMarkers.current.push(
          new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.place_lng, p.place_lat]).setPopup(popup).addTo(map),
        )
      }
    } catch {
      /* ignore */
    }
  }, [showPlaces])

  const onStyle = useCallback(
    (map) => {
      map.addSource('cells', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({
        id: 'cells-fill',
        type: 'fill',
        source: 'cells',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': fillExpression(modeRef.current), 'fill-opacity': 0.55 },
      })
      map.addLayer({
        id: 'cells-line',
        type: 'line',
        source: 'cells',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'line-color': css('--pm-outline') || '#05616e', 'line-width': 1.5, 'line-opacity': 0.6 },
      })
      map.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'cells',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-color': fillExpression(modeRef.current),
          'circle-radius': ['interpolate', ['linear'], ['coalesce', ['get', 'cells'], 1], 1, 10, 50, 22, 500, 36],
          'circle-stroke-color': css('--pm-outline') || '#05616e',
          'circle-stroke-width': 2.5,
          'circle-opacity': 0.85,
        },
      })
      map.on('moveend', () => {
        loadCells(map)
        loadPlaces(map)
      })
      map.on('click', 'cells-fill', (e) => {
        const f = e.features?.[0]
        if (f) setArea({ id: f.properties.area_id, props: f.properties })
      })
      map.on('click', 'clusters', (e) => {
        map.easeTo({ center: e.lngLat, zoom: Math.min(map.getZoom() + 3, 13) })
      })
      for (const l of ['cells-fill', 'clusters']) {
        map.on('mouseenter', l, () => (map.getCanvas().style.cursor = 'pointer'))
        map.on('mouseleave', l, () => (map.getCanvas().style.cursor = ''))
      }
      loadCells(map)
      loadPlaces(map)
    },
    [loadCells, loadPlaces],
  )

  const { mapRef, ready } = useBaseMap(containerRef, { zoom: 14, onStyle })

  // Recolour when the mode changes.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map?.getLayer('cells-fill')) return
    map.setPaintProperty('cells-fill', 'fill-color', fillExpression(mode))
    map.setPaintProperty('clusters', 'circle-color', fillExpression(mode))
  }, [mode, ready, mapRef])

  useEffect(() => {
    if (ready) loadPlaces(mapRef.current)
  }, [showPlaces, ready, loadPlaces, mapRef])

  const locate = useCallback(async () => {
    setLocating(true)
    setLocError(null)
    try {
      const p = await getPosition()
      const map = mapRef.current
      if (map) {
        map.flyTo({ center: [p.lng, p.lat], zoom: 14.5, speed: 1.6 })
        meMarker.current?.remove()
        const el = document.createElement('div')
        el.className = 'pm-locate-dot'
        el.setAttribute('aria-label', 'You are here')
        meMarker.current = new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map)
      }
    } catch (e) {
      setLocError(e.message)
    } finally {
      setLocating(false)
    }
  }, [mapRef])

  // Open on the volunteer's own location: there is no hub city.
  useEffect(() => {
    if (ready) locate()
  }, [ready, locate])

  useEffect(() => {
    const t = setTimeout(async () => {
      setResults(query.length >= 3 ? await searchPlaces(query, lastPosition()).catch(() => []) : [])
    }, 350)
    return () => clearTimeout(t)
  }, [query])

  const goTo = (r) => {
    setResults([])
    setQuery(r.name)
    const map = mapRef.current
    if (!map) return
    if (r.extent) map.fitBounds([[r.extent[0], r.extent[3]], [r.extent[2], r.extent[1]]], { maxZoom: 15, padding: 40 })
    else map.flyTo({ center: [r.lng, r.lat], zoom: 14.5 })
  }

  return (
    <div className="pm-mapview">
      <div ref={containerRef} className="pm-mapview__canvas" aria-label="Map of street animal reports by area" role="region" />

      <div className="pm-map-top">
        <div className="pm-search">
          <div className="pm-input-wrap">
            <Icon name="search" />
            <Input
              placeholder="Search a place…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search a place"
              enterKeyHint="search"
            />
          </div>
          {results.length > 0 && (
            <ul className="pm-search__results" role="listbox">
              {results.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => goTo(r)}>
                    <b>{r.name}</b>
                    <span className="pm-body-sm pm-muted">{r.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="pm-map-modes" role="group" aria-label="Colour areas by">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
              {m.label}
            </button>
          ))}
          <button type="button" aria-pressed={showPlaces} onClick={() => setShowPlaces((v) => !v)}>
            Clinics
          </button>
        </div>
        {locError && (
          <Card className="pm-body-sm">
            {locError}{' '}
            <Button size="sm" variant="ghost" onClick={locate}>
              Try again
            </Button>
          </Card>
        )}
        {empty && !area && ready && (
          <Card className="pm-body-sm">
            <b>No data around here yet.</b> Every report and survey walk puts this area on the map.{' '}
            <Link to="/report">Report what you see</Link>
            {isMember && (
              <>
                {' '}
                or <Link to="/verify">confirm reports nearby</Link>
              </>
            )}
            .
          </Card>
        )}
      </div>

      <Legend mode={mode} />

      <div className="pm-map-fabs">
        <Button variant="ghost" iconOnly icon="locate" aria-label="Go to my location" busy={locating} onClick={locate} className="pm-surface-btn" />
        {orgs.length > 0 && (
          <Button variant="teal" icon="users" to="/org" size="sm">
            Cases
          </Button>
        )}
        <Button variant="sunset" className="pm-fab pm-fab--extended" icon="plus" onClick={() => navigate('/report')}>
          Report
        </Button>
      </div>

      {area && <AreaPanel areaId={area.id} onClose={() => setArea(null)} />}
    </div>
  )
}

function Legend({ mode }) {
  if (mode === 'coverage') {
    return (
      <Card className="pm-map-legend pm-hide-mobile">
        <b>Dogs vaccinated</b>
        <div className="pm-legend-scale" aria-hidden="true">
          <span style={{ background: 'var(--pm-coral-400)' }} />
          <span style={{ background: 'var(--pm-sun-400)' }} />
          <span style={{ background: 'var(--pm-sun-300)' }} />
          <span style={{ background: 'var(--pm-mint-400)' }} />
        </div>
        <div className="pm-legend-ticks pm-muted">
          <span>0%</span>
          <span>30</span>
          <span>50</span>
          <span>70%+</span>
        </div>
        <p className="pm-muted" style={{ marginTop: 6 }}>
          From survey walks. 70% stops rabies spreading.
        </p>
      </Card>
    )
  }
  if (mode === 'cases') {
    return (
      <Card className="pm-map-legend pm-hide-mobile">
        <b>Help needed</b>
        <p className="pm-muted">
          <span className="pm-chip pm-chip--urgent">Open cases</span>{' '}
          <span className="pm-chip pm-chip--resolved">Helped</span>
        </p>
        <p className="pm-muted">Shown by area, a day later, to keep animals safe.</p>
      </Card>
    )
  }
  return (
    <Card className="pm-map-legend pm-hide-mobile">
      <b>Reports in the last 30 days</b>
      <p className="pm-muted">Areas with fewer than 3 reports aren’t shown, so no single report can be pinpointed.</p>
      <p className="pm-muted">
        Types: {Object.values(REPORT_TYPES).slice(0, 5).map((t) => t.short).join(', ')}…
      </p>
    </Card>
  )
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}
