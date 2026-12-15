import { useCallback, useEffect, useState } from 'react'
import * as Location from 'expo-location'
import AsyncStorage from '@react-native-async-storage/async-storage'

const LAST_KEY = 'pm-last-position'
let last = null
// Loaded once at startup so lastPosition() can stay synchronous like on the web.
export const positionReady = AsyncStorage.getItem(LAST_KEY)
  .then((v) => {
    last = v ? JSON.parse(v) : null
  })
  .catch(() => {})

/** Last known position, so the map opens where the volunteer was even offline. */
export function lastPosition() {
  return last
}

function remember(pos) {
  last = pos
  AsyncStorage.setItem(LAST_KEY, JSON.stringify(pos)).catch(() => {})
}

async function permission() {
  const { status } = await Location.requestForegroundPermissionsAsync()
  if (status !== 'granted') throw new Error('Location is switched off for PawMap. You can still drop the pin on the map.')
}

/** One-shot location, resolving to {lng, lat, accuracy} or rejecting with a friendly message. */
export async function getPosition({ highAccuracy = true, timeout = 12000 } = {}) {
  await permission()
  try {
    const p = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: highAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeout)),
    ])
    const pos = { lng: p.coords.longitude, lat: p.coords.latitude, accuracy: Math.round(p.coords.accuracy ?? 0) }
    remember(pos)
    return pos
  } catch {
    const known = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 }).catch(() => null)
    if (known) {
      const pos = { lng: known.coords.longitude, lat: known.coords.latitude, accuracy: Math.round(known.coords.accuracy ?? 0) }
      remember(pos)
      return pos
    }
    throw new Error('Couldn’t find your location. Drop the pin on the map instead.')
  }
}

export function useGeolocation({ auto = true } = {}) {
  const [pos, setPos] = useState(() => lastPosition())
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const locate = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const p = await getPosition()
      setPos(p)
      return p
    } catch (e) {
      setError(e.message)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (auto) locate()
  }, [auto, locate])

  return { pos, error, loading, locate }
}

/** Continuous tracking for survey walks. Returns a stop function. */
export function watchPosition(onPos, onError) {
  let sub = null
  let stopped = false
  permission()
    .then(() =>
      Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 5000, distanceInterval: 3 }, (p) =>
        onPos({ lng: p.coords.longitude, lat: p.coords.latitude, accuracy: Math.round(p.coords.accuracy ?? 0), t: p.timestamp }),
      ),
    )
    .then((s) => {
      sub = s
      if (stopped) s.remove()
    })
    .catch((e) => onError?.(e))
  return () => {
    stopped = true
    sub?.remove()
  }
}

// --- Place names (OpenStreetMap via Photon) -------------------------------
// Only a coarse label (neighbourhood, city) is kept with a report, never a street address.

const PHOTON = 'https://photon.komoot.io'

export async function reverseGeocode(lng, lat) {
  try {
    const res = await fetch(`${PHOTON}/reverse?lon=${lng}&lat=${lat}&lang=en&limit=1`)
    if (!res.ok) return {}
    const f = (await res.json()).features?.[0]?.properties
    if (!f) return {}
    const local = f.district || f.locality || f.suburb || f.name
    const city = f.city || f.county || f.state
    const label = [local, city].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ')
    return { label: label.slice(0, 120) || null, countryCode: f.countrycode?.toUpperCase() || null }
  } catch {
    return {}
  }
}

export async function searchPlaces(q, near) {
  if (!q || q.trim().length < 3) return []
  const bias = near ? `&lon=${near.lng}&lat=${near.lat}` : ''
  const res = await fetch(`${PHOTON}/api/?q=${encodeURIComponent(q)}&limit=6&lang=en${bias}`)
  if (!res.ok) return []
  const data = await res.json()
  return (data.features ?? []).map((f) => {
    const p = f.properties
    return {
      id: `${p.osm_type}${p.osm_id}`,
      name: p.name || p.street || p.city,
      detail: [p.district, p.city, p.state, p.country].filter(Boolean).join(', '),
      lng: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
      extent: p.extent,
    }
  })
}

export function distanceLabel(m) {
  if (m == null) return ''
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`
}

/** A circle polygon (GeoJSON ring) around a point, for coverage areas. */
export function circlePolygon(lng, lat, radiusM, steps = 48) {
  const coords = []
  const R = 6371008.8
  for (let i = 0; i <= steps; i++) {
    const b = (i / steps) * 2 * Math.PI
    const d = radiusM / R
    const la1 = (lat * Math.PI) / 180
    const lo1 = (lng * Math.PI) / 180
    const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b))
    const lo2 = lo1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2))
    coords.push([(lo2 * 180) / Math.PI, (la2 * 180) / Math.PI])
  }
  return coords
}

export const polygonWkt = (ring) =>
  `SRID=4326;MULTIPOLYGON(((${ring.map(([x, y]) => `${x.toFixed(6)} ${y.toFixed(6)}`).join(',')})))`

export const lineWkt = (pts) => `SRID=4326;LINESTRING(${pts.map((p) => `${p.lng.toFixed(6)} ${p.lat.toFixed(6)}`).join(',')})`

/** Metres between two points (haversine). */
export function metresBetween(a, b) {
  const R = 6371008.8
  const toRad = (x) => (x * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

/** Read a GeoJSON point (as PostgREST returns PostGIS geometry) into {lng, lat}. */
export const fromGeo = (g) => (g?.coordinates ? { lng: g.coordinates[0], lat: g.coordinates[1] } : null)
