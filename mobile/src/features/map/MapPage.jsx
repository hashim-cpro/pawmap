import { useCallback, useEffect, useRef, useState } from 'react'
import { Keyboard, Linking, Pressable, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { BaseMap } from '../../lib/map'
import { getPosition, searchPlaces, lastPosition } from '../../lib/geo'
import { PLACE_KINDS, REPORT_TYPES } from '../../lib/format'
import { border, float, fonts, lift, palette, radius, text, useTheme } from '../../theme'
import { Button, Card, Chip, Icon, Input, SunsetButton, T, TextLink } from '../../ui'
import AreaPanel from './AreaPanel'
import { LocateDot, MapPin, useOnMapReady, whenCamera } from './pins'

// Mirrors app/src/features/map/MapPage.jsx. Change it there first, then here.

// What the hexagons are coloured by. The public map only ever shows
// area-level numbers (no pins for animals), as the purpose plan requires.
const MODES = [
  { id: 'coverage', label: 'Vaccinated' },
  { id: 'activity', label: 'Reports' },
  { id: 'cases', label: 'Help needed' },
]

const EMPTY_FC = { type: 'FeatureCollection', features: [] }

function fillExpression(mode, c) {
  if (mode === 'coverage') {
    // Below 70% warms toward coral; 70% and above is the mint "safe" colour.
    return [
      'case',
      ['==', ['typeof', ['get', 'coverage']], 'null'],
      c.surfaceSunk,
      ['step', ['get', 'coverage'], palette.coral400, 30, palette.sun400, 50, palette.sun300, 70, palette.mint400],
    ]
  }
  if (mode === 'cases') {
    return [
      'case',
      ['>', ['coalesce', ['get', 'open_cases'], 0], 0],
      palette.coral400,
      ['>', ['coalesce', ['get', 'resolved'], 0], 0],
      palette.mint400,
      c.surfaceSunk,
    ]
  }
  return ['interpolate', ['linear'], ['coalesce', ['get', 'reports'], 0], 0, palette.sun100, 5, palette.sun300, 20, palette.pink400, 60, palette.pink600]
}

export default function MapPage() {
  const { c } = useTheme()
  const { isMember, orgs } = useAuth()
  const mapRef = useRef(null)
  const cameraRef = useRef(null)
  const view = useRef(null)
  const [mode, setMode] = useState('coverage')
  const [area, setArea] = useState(null)
  const [locating, setLocating] = useState(false)
  const [locError, setLocError] = useState(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [showPlaces, setShowPlaces] = useState(true)
  const [empty, setEmpty] = useState(false)
  const [ready, setReady] = useState(false)
  const [cells, setCells] = useState(EMPTY_FC)
  const [places, setPlaces] = useState([])
  const [place, setPlace] = useState(null)
  const [me, setMe] = useState(null)
  const pinPressedAt = useRef(0)

  const loadCells = useCallback(async (v) => {
    if (!v?.bounds) return
    const [w, s, e, n] = v.bounds
    const zoom = Math.floor(v.zoom)
    try {
      const fc = await rpc('get_map_cells', { w, s, e, n, zoom })
      setCells(fc?.features ? fc : EMPTY_FC)
      setEmpty(!fc?.features?.length)
    } catch {
      /* offline: keep what is drawn */
    }
  }, [])

  const loadPlaces = useCallback(
    async (v) => {
      if (!v?.center || !showPlaces || v.zoom < 10) {
        setPlaces([])
        return
      }
      const [lng, lat] = v.center
      try {
        setPlaces((await rpc('nearest_places', { lng, lat, kinds: null, lim: 30 })) ?? [])
      } catch {
        /* ignore */
      }
    },
    [showPlaces],
  )

  const onView = useCallback(
    (v) => {
      view.current = v
      setReady(true)
      loadCells(v)
      loadPlaces(v)
    },
    [loadCells, loadPlaces],
  )

  useOnMapReady(mapRef, onView)

  useEffect(() => {
    if (ready) loadPlaces(view.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPlaces])

  const locate = useCallback(async () => {
    setLocating(true)
    setLocError(null)
    try {
      const p = await getPosition()
      setMe(p)
      whenCamera(cameraRef, (cam) => cam.flyTo({ center: [p.lng, p.lat], zoom: 14.5, duration: 1500 }))
    } catch (e) {
      setLocError(e.message)
    } finally {
      setLocating(false)
    }
  }, [])

  // Open on the volunteer's own location: there is no hub city.
  useEffect(() => {
    locate()
  }, [locate])

  useEffect(() => {
    const t = setTimeout(async () => {
      setResults(query.length >= 3 ? await searchPlaces(query, lastPosition()).catch(() => []) : [])
    }, 350)
    return () => clearTimeout(t)
  }, [query])

  const goTo = (r) => {
    Keyboard.dismiss()
    setResults([])
    setQuery(r.name)
    whenCamera(cameraRef, (cam) => {
      const x = r.extent
      // Photon's extent is [west, north, east, south]. Native fitBounds has no maxZoom, so tiny extents fly instead.
      if (x && (x[2] - x[0] > 0.01 || x[1] - x[3] > 0.01)) {
        cam.fitBounds([x[0], x[3], x[2], x[1]], { padding: { top: 40, right: 40, bottom: 40, left: 40 }, duration: 1200 })
      } else cam.flyTo({ center: [r.lng, r.lat], zoom: 14.5, duration: 1500 })
    })
  }

  const onCellPress = (e) => {
    const f = e.nativeEvent?.features?.[0]
    if (!f) return
    if (f.geometry?.type === 'Point') {
      const z = view.current?.zoom ?? 10
      const [lng, lat] = e.nativeEvent.lngLat
      cameraRef.current?.easeTo({ center: [lng, lat], zoom: Math.min(z + 3, 13) })
    } else if (f.properties?.area_id != null) {
      setPlace(null)
      setArea({ id: f.properties.area_id, props: f.properties })
    }
  }

  const fill = fillExpression(mode, c)

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessibilityLabel="Map of street animal reports by area">
        <BaseMap
          ref={mapRef}
          cameraRef={cameraRef}
          zoom={14}
          onRegionDidChange={(e) => onView(e.nativeEvent)}
          onPress={() => {
            if (Date.now() - pinPressedAt.current > 400) setPlace(null)
          }}
        >
          <GeoJSONSource id="cells" data={cells} onPress={onCellPress}>
            <Layer
              id="cells-fill"
              type="fill"
              filter={['==', ['geometry-type'], 'Polygon']}
              paint={{ 'fill-color': fill, 'fill-opacity': 0.55 }}
            />
            <Layer
              id="cells-line"
              type="line"
              filter={['==', ['geometry-type'], 'Polygon']}
              paint={{ 'line-color': c.outline, 'line-width': 1.5, 'line-opacity': 0.6 }}
            />
            <Layer
              id="clusters"
              type="circle"
              filter={['==', ['geometry-type'], 'Point']}
              paint={{
                'circle-color': fill,
                'circle-radius': ['interpolate', ['linear'], ['coalesce', ['get', 'cells'], 1], 1, 10, 50, 22, 500, 36],
                'circle-stroke-color': c.outline,
                'circle-stroke-width': 2.5,
                'circle-opacity': 0.85,
              }}
            />
          </GeoJSONSource>
          {showPlaces &&
            places.map((p) => (
              <MapPin
                key={p.id}
                id={`place-${p.id}`}
                lng={p.place_lng}
                lat={p.place_lat}
                family="place"
                icon={PLACE_KINDS[p.kind]?.icon ?? 'hospital'}
                label={p.name}
                onPress={() => {
                  pinPressedAt.current = Date.now()
                  setArea(null)
                  setPlace(p)
                }}
              />
            ))}
          {me && <LocateDot lng={me.lng} lat={me.lat} />}
        </BaseMap>
      </View>

      <View pointerEvents="box-none" style={{ position: 'absolute', zIndex: 5, top: 12, left: 12, right: 12, gap: 8 }}>
        <View>
          <Input
            icon="search"
            pill
            placeholder="Search a place…"
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="Search a place"
            returnKeyType="search"
            inputStyle={float(c.outline)}
          />
          {results.length > 0 && (
            <View
              accessibilityRole="list"
              style={[
                {
                  marginTop: 8,
                  maxHeight: 320,
                  padding: 8,
                  borderWidth: border.thick,
                  borderColor: c.outline,
                  borderRadius: radius.lg,
                  backgroundColor: c.surface,
                },
                float(c.outline),
              ]}
            >
              <ScrollView keyboardShouldPersistTaps="handled">
                {results.map((r) => (
                  <Pressable
                    key={r.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${r.name}, ${r.detail}`}
                    onPress={() => goTo(r)}
                    style={({ pressed }) => ({
                      minHeight: 44,
                      justifyContent: 'center',
                      paddingVertical: 8,
                      paddingHorizontal: 12,
                      borderRadius: radius.md,
                      backgroundColor: pressed ? c.accentSoft : 'transparent',
                    })}
                  >
                    <T style={{ fontFamily: fonts.bodyBlack }}>{r.name}</T>
                    <T v="bodySm" muted>
                      {r.detail}
                    </T>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityLabel="Colour areas by">
          {MODES.map((m) => (
            <ModeChip key={m.id} on={mode === m.id} onPress={() => setMode(m.id)}>
              {m.label}
            </ModeChip>
          ))}
          <ModeChip on={showPlaces} onPress={() => setShowPlaces((v) => !v)}>
            Clinics
          </ModeChip>
        </View>
        {locError && (
          <Card pad={0} style={{ paddingVertical: 12, paddingHorizontal: 16, gap: 8 }}>
            <T v="bodySm">{locError}</T>
            <Button size="sm" variant="ghost" onPress={locate}>
              Try again
            </Button>
          </Card>
        )}
        {empty && !area && ready && (
          <Card pad={0} style={{ paddingVertical: 12, paddingHorizontal: 16 }}>
            <T v="bodySm">
              <T v="bodySm" bold>
                No data around here yet.
              </T>{' '}
              Every report and survey walk puts this area on the map.{' '}
              <TextLink to="/report" style={{ fontSize: text.sm }}>
                Report what you see
              </TextLink>
              {isMember && (
                <>
                  {' '}
                  or{' '}
                  <TextLink to="/verify" style={{ fontSize: text.sm }}>
                    confirm reports nearby
                  </TextLink>
                </>
              )}
              .
            </T>
          </Card>
        )}
      </View>

      <Legend mode={mode} />

      <View pointerEvents="box-none" style={{ position: 'absolute', zIndex: 5, right: 16, bottom: 20, alignItems: 'flex-end', gap: 12 }}>
        <Button variant="ghost" iconOnly icon="locate" accessibilityLabel="Go to my location" busy={locating} onPress={locate} />
        {orgs.length > 0 && (
          <Button variant="teal" icon="users" to="/org" size="sm">
            Cases
          </Button>
        )}
        <SunsetButton size="lg" icon="plus" onPress={() => router.push('/report')} style={{ minHeight: 60, paddingLeft: 19, paddingRight: 22 }}>
          Report
        </SunsetButton>
      </View>

      {place && !area && <PlaceCard p={place} onClose={() => setPlace(null)} />}
      {area && <AreaPanel areaId={area.id} onClose={() => setArea(null)} />}
    </View>
  )
}

/** `pm-map-modes button` */
function ModeChip({ on, onPress, children }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      hitSlop={4}
      style={[
        {
          minHeight: 36,
          justifyContent: 'center',
          paddingVertical: 4,
          paddingHorizontal: 12,
          borderRadius: radius.pill,
          borderWidth: border.thin,
          borderColor: c.outline,
          backgroundColor: on ? c.accent : c.surface,
        },
        lift(c.outline, 3),
      ]}
    >
      <T style={{ fontFamily: fonts.bodyBold, fontSize: text.sm, lineHeight: text.sm * 1.3, color: on ? c.accentOn : c.text }}>{children}</T>
    </Pressable>
  )
}

/** The web's MapLibre popup for a clinic, as a card over the map. */
function PlaceCard({ p, onClose }) {
  const { c } = useTheme()
  return (
    <Card
      accessibilityRole="summary"
      style={[{ position: 'absolute', zIndex: 6, left: 12, right: 12, bottom: 12, gap: 4 }, float(c.outline)]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T>
            <T bold>{p.name}</T>
            {p.status === 'demo' && <T style={{ fontStyle: 'italic' }}> (sample)</T>}
          </T>
          <T v="bodySm">{PLACE_KINDS[p.kind]?.label ?? ''}</T>
          {p.phone && (
            <TextLink onPress={() => Linking.openURL(`tel:${p.phone}`)} style={{ fontSize: text.sm }}>
              {p.phone}
            </TextLink>
          )}
          {p.hours && <T v="bodySm">{p.hours}</T>}
        </View>
        <Button variant="ghost" iconOnly size="sm" icon="close" accessibilityLabel="Close" onPress={onClose} />
      </View>
    </Card>
  )
}

/**
 * The web hides the legend under 768 px; on the phone it folds into a small
 * "Key" button so the FABs keep their corner.
 */
function Legend({ mode }) {
  const { c } = useTheme()
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show the map key"
        onPress={() => setOpen(true)}
        style={[
          {
            position: 'absolute',
            zIndex: 5,
            left: 12,
            bottom: 20,
            minHeight: 36,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 12,
            borderRadius: radius.pill,
            borderWidth: border.thin,
            borderColor: c.outline,
            backgroundColor: c.surface,
          },
          lift(c.outline, 3),
        ]}
      >
        <Icon name="list" size={16} color={c.text} />
        <T style={{ fontFamily: fonts.bodyBold, fontSize: text.sm }}>Key</T>
      </Pressable>
    )
  }
  const small = { fontSize: text.xs, lineHeight: text.xs * 1.5 }
  let body
  if (mode === 'coverage') {
    body = (
      <>
        <T bold style={small}>
          Dogs vaccinated
        </T>
        <View
          style={{ flexDirection: 'row', height: 10, borderRadius: 99, overflow: 'hidden', borderWidth: 2, borderColor: c.outline, marginTop: 6, marginBottom: 2 }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {[palette.coral400, palette.sun400, palette.sun300, palette.mint400].map((col) => (
            <View key={col} style={{ flex: 1, backgroundColor: col }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {['0%', '30', '50', '70%+'].map((t) => (
            <T key={t} muted style={small}>
              {t}
            </T>
          ))}
        </View>
        <T muted style={[small, { marginTop: 6 }]}>
          From survey walks. 70% stops rabies spreading.
        </T>
      </>
    )
  } else if (mode === 'cases') {
    body = (
      <>
        <T bold style={small}>
          Help needed
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>
          <Chip status="urgent">Open cases</Chip>
          <Chip status="resolved">Helped</Chip>
        </View>
        <T muted style={small}>
          Shown by area, a day later, to keep animals safe.
        </T>
      </>
    )
  } else {
    body = (
      <>
        <T bold style={small}>
          Reports in the last 30 days
        </T>
        <T muted style={small}>
          Areas with fewer than 3 reports aren’t shown, so no single report can be pinpointed.
        </T>
        <T muted style={small}>
          Types:{' '}
          {Object.values(REPORT_TYPES)
            .slice(0, 5)
            .map((t) => t.short)
            .join(', ')}
          …
        </T>
      </>
    )
  }
  return (
    <Card pad={12} style={{ position: 'absolute', zIndex: 5, left: 12, bottom: 20, maxWidth: 230, gap: 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hide the map key"
        onPress={() => setOpen(false)}
        hitSlop={10}
        style={{ position: 'absolute', top: 6, right: 6, zIndex: 1, padding: 4 }}
      >
        <Icon name="close" size={14} color={c.textMuted} />
      </Pressable>
      <View style={{ paddingRight: 16, gap: 2 }}>{body}</View>
    </Card>
  )
}
