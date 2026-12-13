// Small pieces shared by the community, places, patch and survey screens.
import { useEffect, useRef, useState } from 'react'
import { Button, Empty, Icon } from '../../ui'
import { useBaseMap, pinElement, maplibregl } from '../../lib/map'
import { getPosition } from '../../lib/geo'
import './community.css'

/** Shown instead of a screen that needs a free (non-anonymous) account. */
export function NeedAccount({ anonymous, title = 'This needs a free account', children }) {
  return (
    <Empty
      icon="user"
      sleepy={false}
      title={title}
      action={
        <Button to="/signin" variant="sun" icon="user">
          {anonymous ? 'Add your email' : 'Sign in or join'}
        </Button>
      }
    >
      {children}{' '}
      {anonymous
        ? 'You’re using PawMap without an account. Add your email to make it a free account; you keep everything you’ve reported.'
        : 'It’s free and takes a minute. Reporting never needs an account.'}
    </Empty>
  )
}

/**
 * A small map with design-system pins.
 * points: [{ id, lng, lat, family, icon, label }] (memoise it in the caller).
 */
export function PinsMap({ points, approx = false, me, tall, onPinClick, hint }) {
  const ref = useRef(null)
  const first = points?.[0]
  const { mapRef, ready } = useBaseMap(ref, {
    center: me ?? (first ? { lng: first.lng, lat: first.lat } : undefined),
    zoom: 14,
  })
  const clickRef = useRef(onPinClick)
  useEffect(() => {
    clickRef.current = onPinClick
  }, [onPinClick])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return undefined
    const markers = (points ?? []).map((p) => {
      const el = pinElement({ family: p.family, icon: p.icon, label: p.label, approx })
      const open = () => clickRef.current?.(p)
      el.addEventListener('click', open)
      el.addEventListener('keydown', (e) => e.key === 'Enter' && open())
      return new maplibregl.Marker({ element: el, anchor: approx ? 'center' : 'bottom' }).setLngLat([p.lng, p.lat]).addTo(map)
    })
    if (me) {
      const el = document.createElement('div')
      el.className = 'pm-you-dot'
      el.setAttribute('aria-label', 'You are here')
      markers.push(new maplibregl.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(map))
    }
    const all = [...(points ?? []), ...(me ? [me] : [])]
    if (all.length > 1) {
      const b = new maplibregl.LngLatBounds()
      all.forEach((p) => b.extend([p.lng, p.lat]))
      map.fitBounds(b, { padding: 48, maxZoom: 15, duration: 0 })
    } else if (all.length === 1) {
      map.jumpTo({ center: [all[0].lng, all[0].lat], zoom: 14 })
    }
    return () => markers.forEach((m) => m.remove())
  }, [ready, points, approx, me, mapRef])

  return (
    <div className={tall ? 'pm-mini-map pm-mini-map--tall' : 'pm-mini-map'}>
      <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
      {hint && <p className="pm-mini-map__hint pm-chip">{hint}</p>}
    </div>
  )
}

/**
 * Pick a point by moving the map under a fixed pin in the centre.
 * Calls onChange({lng, lat}) whenever the map stops moving.
 */
export function PickerMap({ initial, onChange, family = 'place', icon = 'pin', tall }) {
  const ref = useRef(null)
  const { mapRef, ready } = useBaseMap(ref, { center: initial ?? undefined, zoom: 16 })
  const cb = useRef(onChange)
  useEffect(() => {
    cb.current = onChange
  }, [onChange])
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return undefined
    map.resize()
    const report = () => {
      const c = map.getCenter()
      cb.current?.({ lng: c.lng, lat: c.lat })
    }
    map.on('moveend', report)
    report()
    return () => map.off('moveend', report)
  }, [ready, mapRef])

  async function locate() {
    setLocating(true)
    setError(null)
    try {
      const p = await getPosition()
      mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 17 })
    } catch (e) {
      setError(e.message)
    } finally {
      setLocating(false)
    }
  }

  // With no idea where the person is, try their location once.
  const tried = useRef(false)
  useEffect(() => {
    if (ready && !initial && !tried.current) {
      tried.current = true
      locate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
      <div className={tall ? 'pm-mini-map pm-mini-map--tall' : 'pm-mini-map'}>
        <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
        <div className="pm-mini-map__pin pm-map-pin" aria-hidden="true">
          <div className={`pm-marker pm-marker--${family}`}>
            <Icon name={icon} />
          </div>
        </div>
      </div>
      <div className="pm-cluster">
        <Button size="sm" variant="ghost" icon="locate" busy={locating} onClick={locate}>
          Use my location
        </Button>
        <span className="pm-body-sm pm-muted">Move the map so the pin sits on the right spot.</span>
      </div>
      {error && <p className="pm-body-sm pm-muted">{error}</p>}
    </div>
  )
}
