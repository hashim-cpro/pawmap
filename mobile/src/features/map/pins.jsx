// Map bits shared by the map, places, picker and community screens (mobile only).
// The web builds these as DOM markers in app/src/lib/map.js (`pinElement`) and
// the `pm-locate-dot` / `pm-you-dot` / `pm-approx-dot` classes.
import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import { ViewAnnotation } from '@maplibre/maplibre-react-native'
import { border, palette, useTheme } from '../../theme'
import { Marker } from '../../ui'

/** Design-system teardrop pin (`pm-map-pin`: 36 × 46) or an approximate dot, on the map. */
export function MapPin({ id, lng, lat, family = 'sighting', icon = 'paw', label, approx = false, onPress }) {
  return (
    <ViewAnnotation
      id={id != null ? String(id) : undefined}
      lngLat={[lng, lat]}
      anchor={approx ? 'center' : 'bottom'}
      onPress={onPress}
    >
      <View accessible accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label}>
        {approx ? <ApproxDot family={family} /> : <Marker family={family} icon={icon} size={36} />}
      </View>
    </ViewAnnotation>
  )
}

/** `pm-approx-dot`: a soft round dot for places that are only roughly known. */
export function ApproxDot({ family }) {
  const { c } = useTheme()
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: border.thick,
        borderColor: c.outline,
        backgroundColor: c.status[family]?.solid ?? c.accent2,
        opacity: 0.85,
      }}
    />
  )
}

/** `pm-locate-dot`: "You are here" on the big map. */
export function LocateDot({ lng, lat }) {
  const { c } = useTheme()
  return (
    <ViewAnnotation id="pm-me" lngLat={[lng, lat]} anchor="center">
      <View accessible accessibilityLabel="You are here" style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: c.accent2, opacity: 0.5 }} />
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 10,
            borderWidth: 3,
            borderColor: palette.cream,
            backgroundColor: palette.teal500,
            boxShadow: `0 0 0 2px ${palette.teal600}`,
          }}
        />
      </View>
    </ViewAnnotation>
  )
}

/** `pm-you-dot`: "You are here" on the small maps. */
export function YouDot({ lng, lat }) {
  const { c } = useTheme()
  return (
    <ViewAnnotation id="pm-you" lngLat={[lng, lat]} anchor="center">
      <View accessible accessibilityLabel="You are here" style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 9,
            borderWidth: 3,
            borderColor: c.surface,
            backgroundColor: c.accent,
            boxShadow: `0 0 0 2px ${c.outline}`,
          }}
        />
      </View>
    </ViewAnnotation>
  )
}

/**
 * Runs `fn(viewState)` once the native map can answer (its style loads after
 * the branded style is fetched, so the ref is empty at first). viewState is
 * `{ center: [lng, lat], zoom, bounds: [w, s, e, n] }`.
 */
export function useOnMapReady(mapRef, fn) {
  const fnRef = useRef(fn)
  fnRef.current = fn
  useEffect(() => {
    let live = true
    let tries = 0
    let timer
    const attempt = async () => {
      if (!live) return
      tries += 1
      try {
        if (!mapRef.current) throw new Error('not yet')
        const v = await mapRef.current.getViewState()
        if (!v?.center) throw new Error('not yet')
        if (live) fnRef.current(v)
      } catch {
        if (live && tries < 60) timer = setTimeout(attempt, 250)
      }
    }
    timer = setTimeout(attempt, 300)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [mapRef])
}

/** Calls `fn(camera)` as soon as the camera ref exists. Returns a cancel function. */
export function whenCamera(cameraRef, fn) {
  let live = true
  let tries = 0
  let timer
  const attempt = () => {
    if (!live) return
    if (cameraRef.current) {
      try {
        fn(cameraRef.current)
      } catch {
        /* the camera may not be laid out yet */
      }
      return
    }
    tries += 1
    if (tries < 60) timer = setTimeout(attempt, 200)
  }
  attempt()
  return () => {
    live = false
    clearTimeout(timer)
  }
}

/** [w, s, e, n] around some {lng, lat} points, or null if they are (nearly) one spot. */
export function boundsOf(points) {
  if (!points.length) return null
  let w = Infinity
  let s = Infinity
  let e = -Infinity
  let n = -Infinity
  for (const p of points) {
    w = Math.min(w, p.lng)
    e = Math.max(e, p.lng)
    s = Math.min(s, p.lat)
    n = Math.max(n, p.lat)
  }
  return { bounds: [w, s, e, n], tiny: e - w < 0.004 && n - s < 0.004, center: [(w + e) / 2, (s + n) / 2] }
}
