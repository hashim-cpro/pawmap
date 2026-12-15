// Small pieces shared by the community, places, patch and survey screens.
// Mirrors app/src/features/community/shared.jsx: same exports, same props.
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { border, radius, useTheme } from '../../theme'
import { Button, Chip, Empty, Marker, T } from '../../ui'
import { BaseMap } from '../../lib/map'
import { getPosition } from '../../lib/geo'
import { MapPin, YouDot, boundsOf, useOnMapReady, whenCamera } from '../map/pins'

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

/** `pm-mini-map` frame: 240 pt (360 when tall), rounded, thick outline. */
export function MiniMapFrame({ tall, label, children }) {
  const { c } = useTheme()
  return (
    <View
      accessibilityLabel={label}
      style={{
        position: 'relative',
        height: tall ? 360 : 240,
        borderRadius: radius.md,
        overflow: 'hidden',
        borderWidth: border.thick,
        borderColor: c.outline,
        backgroundColor: c.bg,
      }}
    >
      {children}
    </View>
  )
}

/** `pm-mini-map__pin`: a pin whose tip sits on the centre of the map. */
export function CentrePin({ family, icon, size = 44 }) {
  const h = size * (56 / 44)
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -size / 2, marginTop: -h, zIndex: 2 }}
    >
      <Marker family={family} icon={icon} size={size} />
    </View>
  )
}

/**
 * A small map with design-system pins.
 * points: [{ id, lng, lat, family, icon, label }] (memoise it in the caller).
 */
export function PinsMap({ points, approx = false, me, tall, onPinClick, hint }) {
  const cameraRef = useRef(null)
  const first = points?.[0]
  const [start] = useState(() => me ?? (first ? { lng: first.lng, lat: first.lat } : undefined))
  const clickRef = useRef(onPinClick)
  useEffect(() => {
    clickRef.current = onPinClick
  }, [onPinClick])

  useEffect(() => {
    const all = [...(points ?? []), ...(me ? [me] : [])]
    if (!all.length) return undefined
    const b = boundsOf(all)
    return whenCamera(cameraRef, (cam) => {
      if (all.length > 1 && !b.tiny) {
        cam.fitBounds(b.bounds, { padding: { top: 48, right: 48, bottom: 48, left: 48 }, duration: 0 })
      } else {
        cam.jumpTo({ center: all.length > 1 ? b.center : [all[0].lng, all[0].lat], zoom: all.length > 1 ? 15 : 14 })
      }
    })
  }, [points, me])

  return (
    <MiniMapFrame tall={tall}>
      <BaseMap cameraRef={cameraRef} center={start} zoom={14}>
        {(points ?? []).map((p) => (
          <MapPin
            key={p.id}
            id={`pin-${p.id}`}
            lng={p.lng}
            lat={p.lat}
            family={p.family}
            icon={p.icon}
            label={p.label}
            approx={approx}
            onPress={() => clickRef.current?.(p)}
          />
        ))}
        {me && <YouDot lng={me.lng} lat={me.lat} />}
      </BaseMap>
      {hint && (
        <View pointerEvents="none" style={{ position: 'absolute', zIndex: 2, left: 8, right: 8, bottom: 8, alignItems: 'center' }}>
          <Chip>{hint}</Chip>
        </View>
      )}
    </MiniMapFrame>
  )
}

/**
 * Pick a point by moving the map under a fixed pin in the centre.
 * Calls onChange({lng, lat}) whenever the map stops moving.
 */
export function PickerMap({ initial, onChange, family = 'place', icon = 'pin', tall }) {
  const mapRef = useRef(null)
  const cameraRef = useRef(null)
  const [start] = useState(() => initial ?? undefined)
  const cb = useRef(onChange)
  useEffect(() => {
    cb.current = onChange
  }, [onChange])
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState(null)

  const report = (center) => {
    if (center) cb.current?.({ lng: center[0], lat: center[1] })
  }
  useOnMapReady(mapRef, (v) => report(v.center))

  async function locate() {
    setLocating(true)
    setError(null)
    try {
      const p = await getPosition()
      whenCamera(cameraRef, (cam) => cam.flyTo({ center: [p.lng, p.lat], zoom: 17, duration: 1200 }))
    } catch (e) {
      setError(e.message)
    } finally {
      setLocating(false)
    }
  }

  // With no idea where the person is, try their location once.
  const tried = useRef(false)
  useEffect(() => {
    if (!initial && !tried.current) {
      tried.current = true
      locate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <View style={{ gap: 8 }}>
      <MiniMapFrame tall={tall}>
        <BaseMap ref={mapRef} cameraRef={cameraRef} center={start} zoom={16} onRegionDidChange={(e) => report(e.nativeEvent.center)} />
        <CentrePin family={family} icon={icon} size={36} />
      </MiniMapFrame>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <Button size="sm" variant="ghost" icon="locate" busy={locating} onPress={locate}>
          Use my location
        </Button>
        <T v="bodySm" muted style={{ flexShrink: 1 }}>
          Move the map so the pin sits on the right spot.
        </T>
      </View>
      {error && (
        <T v="bodySm" muted>
          {error}
        </T>
      )}
    </View>
  )
}
