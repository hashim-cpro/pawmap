import { useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { BaseMap } from '../../lib/map'
import { getPosition, reverseGeocode } from '../../lib/geo'
import { Button, T } from '../../ui'
import { CentrePin, MiniMapFrame } from '../community/shared'
import { useOnMapReady, whenCamera } from '../map/pins'

// Mirrors app/src/features/report/LocationPicker.jsx: same props, default export.

/**
 * Pick a point: the pin stays in the centre and the map moves under it.
 * Starts at the phone's location. Calls onChange({lng, lat, accuracy, label, countryCode}).
 */
export default function LocationPicker({ value, onChange, tall }) {
  const mapRef = useRef(null)
  const cameraRef = useRef(null)
  const [start] = useState(() => (value ? { lng: value.lng, lat: value.lat } : undefined))
  const [status, setStatus] = useState(value ? null : 'Finding you…')
  const accuracy = useRef(value?.accuracy ?? null)
  const latest = useRef(onChange)
  latest.current = onChange
  const seq = useRef(0)

  const report = useCallback(async (center) => {
    if (!center) return
    const [lng, lat] = center
    const base = { lng, lat, accuracy: accuracy.current }
    const n = ++seq.current
    latest.current(base)
    const g = await reverseGeocode(lng, lat)
    // A newer move has already reported; don't overwrite it with an old place name.
    if (n !== seq.current) return
    latest.current({ ...base, label: g.label ?? null, countryCode: g.countryCode ?? null })
  }, [])

  const locate = useCallback(async () => {
    setStatus('Finding you…')
    try {
      const p = await getPosition()
      accuracy.current = p.accuracy
      whenCamera(cameraRef, (cam) => cam.jumpTo({ center: [p.lng, p.lat], zoom: 17.5 }))
      setStatus(p.accuracy > 100 ? `Location is rough (±${p.accuracy} m). Drag the map to the exact spot.` : null)
    } catch (e) {
      setStatus(e.message)
    }
  }, [])

  useOnMapReady(mapRef, (v) => report(v.center))

  useEffect(() => {
    if (!value) locate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <View style={{ gap: 8 }}>
      <MiniMapFrame tall={tall} label="Map: move it so the pin is on the spot">
        <BaseMap
          ref={mapRef}
          cameraRef={cameraRef}
          center={start}
          zoom={17}
          onRegionIsChanging={(e) => {
            // The person is dragging: the GPS accuracy no longer applies.
            if (e.nativeEvent.userInteraction) accuracy.current = null
          }}
          onRegionDidChange={(e) => {
            if (e.nativeEvent.userInteraction) accuracy.current = null
            report(e.nativeEvent.center)
          }}
        />
        <CentrePin family="draft" icon="paw" />
      </MiniMapFrame>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
      >
        <T v="bodySm" muted style={{ flexShrink: 1 }} accessibilityLiveRegion="polite">
          {status || 'Drag the map so the pin sits where you saw it.'}
        </T>
        <Button size="sm" variant="ghost" icon="locate" onPress={locate}>
          My location
        </Button>
      </View>
    </View>
  )
}
