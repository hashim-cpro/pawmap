import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { lastPosition } from './geo'

/**
 * The PawMap basemap: OpenFreeMap vector tiles (free, no key) restyled in the
 * design system's colours. Cream by day, the logo's teal by night. Colours are
 * read from the CSS tokens at runtime so the map follows design updates.
 */
// MapLibre builds its worker URL at runtime, which bundlers can't see; point it
// at the self-contained worker file explicitly so dev and production both work.
maplibregl.setWorkerUrl(workerUrl)

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
let baseStyle = null

const css = (name, fallback) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

export const currentTheme = () => (document.documentElement.dataset.theme === 'night' ? 'night' : 'day')

async function loadBase() {
  if (baseStyle) return baseStyle
  const res = await fetch(STYLE_URL)
  baseStyle = await res.json()
  return baseStyle
}

function palette(theme) {
  if (theme === 'night') {
    return {
      bg: css('--pm-teal-950', '#011c21'),
      water: css('--pm-teal-800', '#033d46'),
      park: '#0a3a33',
      residential: css('--pm-teal-950', '#011c21'),
      building: css('--pm-teal-900', '#022b32'),
      road: css('--pm-teal-800', '#033d46'),
      roadMajor: css('--pm-teal-700', '#044f5a'),
      motorway: '#5a3a5e',
      casing: css('--pm-teal-900', '#022b32'),
      rail: css('--pm-teal-700', '#044f5a'),
      boundary: css('--pm-teal-500', '#0b7480'),
      label: css('--pm-text-muted', '#9fc3c6'),
      labelStrong: css('--pm-cream', '#fff8ef'),
      halo: css('--pm-teal-950', '#011c21'),
    }
  }
  return {
    bg: css('--pm-cream', '#fff8ef'),
    water: css('--pm-teal-100', '#c6e6e7'),
    park: css('--pm-mint-100', '#ddf5ea'),
    residential: css('--pm-sun-50', '#fff9ec'),
    building: '#f2e8d8',
    road: '#ffffff',
    roadMajor: '#ffffff',
    motorway: css('--pm-sun-200', '#fee3ab'),
    casing: css('--pm-teal-100', '#c6e6e7'),
    rail: css('--pm-teal-200', '#93cfd2'),
    boundary: css('--pm-teal-300', '#57afb5'),
    label: css('--pm-teal-700', '#044f5a'),
    labelStrong: css('--pm-ink', '#0b2e33'),
    halo: css('--pm-cream', '#fff8ef'),
  }
}

export async function brandStyle(theme = currentTheme()) {
  const base = structuredClone(await loadBase())
  const p = palette(theme)
  base.layers = base.layers
    .filter((l) => l.source !== 'ne2_shaded')
    .map((l) => {
      const id = l.id
      const paint = { ...(l.paint || {}) }
      const set = (k, v) => {
        paint[k] = v
      }
      if (l.type === 'background') set('background-color', p.bg)
      else if (id === 'water') set('fill-color', p.water)
      else if (id === 'waterway') set('line-color', p.water)
      else if (id === 'park' || id === 'landcover_wood') set('fill-color', p.park)
      else if (id === 'landuse_residential') set('fill-color', p.residential)
      else if (id.startsWith('landcover')) set('fill-color', p.bg)
      else if (id === 'building') {
        set('fill-color', p.building)
        set('fill-outline-color', p.casing)
      } else if (l.type === 'line' && id.includes('casing')) set('line-color', p.casing)
      else if (l.type === 'line' && id.includes('motorway')) set('line-color', p.motorway)
      else if (l.type === 'line' && id.includes('major')) set('line-color', p.roadMajor)
      else if (l.type === 'line' && (id.includes('highway') || id.includes('road') || id.includes('aeroway'))) set('line-color', p.road)
      else if (l.type === 'line' && id.includes('rail')) set('line-color', p.rail)
      else if (l.type === 'line' && id.includes('boundary')) set('line-color', p.boundary)
      else if (l.type === 'fill' && (id.includes('aeroway') || id.includes('road_area'))) set('fill-color', p.road)
      if (l.type === 'symbol' && l.paint) {
        const strong = /city|country|state/.test(id)
        set('text-color', strong ? p.labelStrong : p.label)
        set('text-halo-color', p.halo)
      }
      return { ...l, paint }
    })
  return base
}

/**
 * Creates a MapLibre map in a container and keeps it in step with the theme.
 * `onStyle(map)` runs after every style load (first load and theme switches):
 * add your sources and layers there.
 */
export function useBaseMap(containerRef, { center, zoom = 13, interactive = true, onStyle, minZoom = 1 } = {}) {
  const mapRef = useRef(null)
  const onStyleRef = useRef(onStyle)
  const [ready, setReady] = useState(false)
  onStyleRef.current = onStyle

  useEffect(() => {
    let cancelled = false
    let observer
    let resizeObs
    const start = center ?? lastPosition()
    ;(async () => {
      const style = await brandStyle()
      if (cancelled || !containerRef.current) return
      const map = new maplibregl.Map({
        container: containerRef.current,
        style,
        center: start ? [start.lng, start.lat] : [10, 20],
        zoom: start ? zoom : 1.6,
        minZoom,
        interactive,
        attributionControl: { compact: true },
        cooperativeGestures: false,
      })
      mapRef.current = map
      if (interactive) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
      map.on('style.load', () => {
        onStyleRef.current?.(map)
        setReady(true)
      })
      // A map created while its route is still laying out can start at the wrong
      // size and stay blank until something resizes it; re-measure once loaded.
      map.once('load', () => map.resize())
      resizeObs = new ResizeObserver(() => map.resize())
      resizeObs.observe(containerRef.current)
      // Theme switch: restyle the basemap, then re-add our layers.
      observer = new MutationObserver(async () => {
        const s = await brandStyle()
        map.setStyle(s, { diff: false })
      })
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    })()
    return () => {
      cancelled = true
      observer?.disconnect()
      resizeObs?.disconnect()
      mapRef.current?.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { mapRef, ready }
}

/** An HTML marker using the design system's pin. */
export function pinElement({ family = 'sighting', icon = 'paw', label, approx = false }) {
  const el = document.createElement('div')
  el.className = 'pm-map-pin'
  if (label) {
    el.setAttribute('role', 'button')
    el.setAttribute('aria-label', label)
    el.tabIndex = 0
  }
  el.innerHTML = approx
    ? `<div class="pm-approx-dot pm-marker--${family}"></div>`
    : `<div class="pm-marker pm-marker--${family}"><svg class="pm-icon" aria-hidden="true"><use href="/design/icons.svg#${icon}"/></svg></div>`
  return el
}

export { maplibregl }
