// A small map with exact pins (organisation screens only: the database only
// returns exact locations to people allowed to see them).
// Mirrors app/src/features/org/PinsMap.jsx.
import { useEffect, useMemo, useRef } from 'react'
import { View } from 'react-native'
import { ViewAnnotation } from '@maplibre/maplibre-react-native'
import { BaseMap } from '../../lib/map'
import { border, radius, useTheme } from '../../theme'
import { Marker, T } from '../../ui'

/** Run fn(camera) once the camera exists (the map waits for its style first). */
function whenCamera(ref, fn) {
  let tries = 0
  let timer = null
  const tick = () => {
    if (ref.current) return fn(ref.current)
    if (tries++ < 60) timer = setTimeout(tick, 100)
  }
  tick()
  return () => clearTimeout(timer)
}

/**
 * [west, south, east, north] around [lng, lat] pairs, never tighter than
 * ~zoom 15 (the web's maxZoom), so a cluster of nearby pins doesn't zoom in to
 * street-level.
 */
export function boundsOf(coords) {
  let w = Infinity
  let s = Infinity
  let e = -Infinity
  let n = -Infinity
  coords.forEach(([lng, lat]) => {
    w = Math.min(w, lng)
    e = Math.max(e, lng)
    s = Math.min(s, lat)
    n = Math.max(n, lat)
  })
  const minSpan = 0.006
  if (e - w < minSpan) {
    const m = (e + w) / 2
    w = m - minSpan / 2
    e = m + minSpan / 2
  }
  if (n - s < minSpan) {
    const m = (n + s) / 2
    s = m - minSpan / 2
    n = m + minSpan / 2
  }
  return [w, s, e, n]
}

/** Fit a camera to [lng, lat] pairs (one pair: centre at zoom 15). */
export function fitCamera(cameraRef, coords, pad = 40) {
  if (!coords.length) return () => {}
  return whenCamera(cameraRef, (cam) => {
    if (coords.length === 1) cam.jumpTo({ center: coords[0], zoom: 15 })
    else cam.fitBounds(boundsOf(coords), { padding: { top: pad, right: pad, bottom: pad, left: pad }, duration: 0 })
  })
}

/**
 * points: [{ id, lng, lat, family, icon, label, onClick, element }]. Memoise it.
 * `element` is a React node drawn instead of the design pin (centred on the spot).
 * onMapClick({ lng, lat }) is optional, for drawing tools. Children of `layers`
 * go inside the map (sources and layers); `children` sit on top (hints).
 */
export default function PinsMap({ points = [], tall, label = 'Map', onMapClick, fit = true, cameraRef: outerCamera, layers, children, style }) {
  const { c } = useTheme()
  const innerCamera = useRef(null)
  const cameraRef = outerCamera ?? innerCamera
  const valid = useMemo(() => points.filter((p) => Number.isFinite(p.lng) && Number.isFinite(p.lat)), [points])
  const start = valid[0] ? { lng: valid[0].lng, lat: valid[0].lat } : undefined

  useEffect(() => {
    if (!fit) return
    return fitCamera(
      cameraRef,
      valid.map((p) => [p.lng, p.lat]),
      48,
    )
  }, [valid, fit, cameraRef])

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[
        { position: 'relative', height: tall ? 360 : 240, borderRadius: radius.md, overflow: 'hidden', borderWidth: border.thin, borderColor: c.outline },
        style,
      ]}
    >
      <BaseMap
        center={start}
        zoom={13}
        cameraRef={cameraRef}
        onPress={onMapClick ? (e) => onMapClick({ lng: e.nativeEvent.lngLat[0], lat: e.nativeEvent.lngLat[1] }) : undefined}
      >
        {layers}
        {valid.map((p) => (
          <ViewAnnotation
            key={p.id}
            id={`pin-${p.id}`}
            lngLat={[p.lng, p.lat]}
            anchor={p.element ? 'center' : 'bottom'}
            onPress={p.onClick ? () => p.onClick() : undefined}
          >
            <View accessible accessibilityRole={p.onClick ? 'button' : 'image'} accessibilityLabel={p.label}>
              {p.element ?? <Marker family={p.family} icon={p.icon} size={40} />}
            </View>
          </ViewAnnotation>
        ))}
      </BaseMap>
      {children}
    </View>
  )
}

/** `pm-mini-map__hint pm-chip`: a note pinned to the bottom of the map. */
export function MapHint({ children }) {
  const { c } = useTheme()
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 8, right: 8, bottom: 8, alignItems: 'center', zIndex: 2 }}>
      <View
        style={{
          paddingHorizontal: 12,
          paddingVertical: 4,
          borderWidth: border.thin,
          borderColor: c.outline,
          borderRadius: radius.pill,
          backgroundColor: c.surface,
        }}
      >
        <T v="label" center>
          {children}
        </T>
      </View>
    </View>
  )
}

