import { useCallback, useEffect, useRef, useState } from 'react'
import { useBaseMap } from '../../lib/map'
import { getPosition, reverseGeocode } from '../../lib/geo'
import { Button, Icon } from '../../ui'

/**
 * Pick a point: the pin stays in the centre and the map moves under it.
 * Starts at the phone's location. Calls onChange({lng, lat, accuracy, label, countryCode}).
 */
export default function LocationPicker({ value, onChange, tall }) {
  const ref = useRef(null)
  const [status, setStatus] = useState(value ? null : 'Finding you…')
  const accuracy = useRef(value?.accuracy ?? null)
  const latest = useRef(onChange)
  latest.current = onChange

  const { mapRef, ready } = useBaseMap(ref, {
    center: value ?? undefined,
    zoom: 17,
    onStyle: (map) => {
      const report = async () => {
        const c = map.getCenter()
        const base = { lng: c.lng, lat: c.lat, accuracy: accuracy.current }
        latest.current(base)
        const g = await reverseGeocode(c.lng, c.lat)
        latest.current({ ...base, label: g.label ?? null, countryCode: g.countryCode ?? null })
      }
      map.on('dragstart', () => {
        accuracy.current = null
      })
      map.on('moveend', report)
      report()
    },
  })

  const locate = useCallback(async () => {
    setStatus('Finding you…')
    try {
      const p = await getPosition()
      accuracy.current = p.accuracy
      mapRef.current?.jumpTo({ center: [p.lng, p.lat], zoom: 17.5 })
      setStatus(p.accuracy > 100 ? `Location is rough (±${p.accuracy} m). Drag the map to the exact spot.` : null)
    } catch (e) {
      setStatus(e.message)
    }
  }, [mapRef])

  useEffect(() => {
    if (ready && !value) locate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
      <div className={`pm-mini-map ${tall ? 'pm-mini-map--tall' : ''}`}>
        <div ref={ref} style={{ position: 'absolute', inset: 0 }} aria-label="Map: move it so the pin is on the spot" />
        <div className="pm-mini-map__pin" aria-hidden="true">
          <div className="pm-marker pm-marker--draft">
            <Icon name="paw" />
          </div>
        </div>
      </div>
      <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
        <span className="pm-body-sm pm-muted">{status || 'Drag the map so the pin sits where you saw it.'}</span>
        <Button size="sm" variant="ghost" icon="locate" onClick={locate}>
          My location
        </Button>
      </div>
    </div>
  )
}
