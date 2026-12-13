import { useEffect, useRef } from 'react'
import { maplibregl, pinElement, useBaseMap } from '../../lib/map'
import { cx } from '../../ui'

/**
 * A small map with exact pins (organisation screens only: the database only
 * returns exact locations to people allowed to see them).
 * points: [{ id, lng, lat, family, icon, label, onClick, element }]. Memoise it.
 * onMapClick(lngLat), onStyle(map) and onReady(map) are optional, for drawing tools.
 */
export default function PinsMap({ points = [], tall, label = 'Map', onMapClick, onStyle, onReady, fit = true, children, className }) {
  const ref = useRef(null)
  const { mapRef, ready } = useBaseMap(ref, { zoom: 13, onStyle })
  const markers = useRef([])
  const clickRef = useRef(onMapClick)
  const readyRef = useRef(onReady)
  useEffect(() => {
    clickRef.current = onMapClick
    readyRef.current = onReady
  })

  useEffect(() => {
    if (ready && mapRef.current) readyRef.current?.(mapRef.current)
  }, [ready, mapRef])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const handler = (e) => clickRef.current?.(e.lngLat)
    map.on('click', handler)
    return () => map.off('click', handler)
  }, [ready, mapRef])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    markers.current.forEach((m) => m.remove())
    const valid = points.filter((p) => Number.isFinite(p.lng) && Number.isFinite(p.lat))
    markers.current = valid.map((p) => {
      const el = p.element ?? pinElement({ family: p.family, icon: p.icon, label: p.label })
      if (p.onClick) {
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          p.onClick()
        })
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            p.onClick()
          }
        })
      }
      return new maplibregl.Marker({ element: el, anchor: p.element ? 'center' : 'bottom' }).setLngLat([p.lng, p.lat]).addTo(map)
    })
    if (!fit) return
    if (valid.length === 1) map.jumpTo({ center: [valid[0].lng, valid[0].lat], zoom: 15 })
    else if (valid.length > 1) {
      const b = new maplibregl.LngLatBounds()
      valid.forEach((p) => b.extend([p.lng, p.lat]))
      map.fitBounds(b, { padding: 48, maxZoom: 15, duration: 0 })
    }
  }, [ready, points, fit, mapRef])

  useEffect(
    () => () => {
      markers.current.forEach((m) => m.remove())
    },
    [],
  )

  return (
    <div className={cx('pm-mini-map', tall && 'pm-mini-map--tall', className)}>
      <div ref={ref} role="region" aria-label={label} style={{ position: 'absolute', inset: 0 }} />
      {children}
    </div>
  )
}
