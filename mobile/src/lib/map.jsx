// The PawMap basemap for React Native (MapLibre Native): OpenFreeMap vector
// tiles restyled in the design system's colours, cream by day and the logo's
// teal by night. Same restyling rules as app/src/lib/map.js.
import { forwardRef, useEffect, useState } from 'react'
import { View } from 'react-native'
import { Camera, Map as MLMap } from '@maplibre/maplibre-react-native'
import { palette as P, useTheme } from '../theme'
import { lastPosition } from './geo'

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
let baseStyle = null
let loading = null

async function loadBase() {
  if (baseStyle) return baseStyle
  loading ??= fetch(STYLE_URL).then((r) => r.json())
  baseStyle = await loading
  return baseStyle
}

function mapPalette(theme) {
  if (theme === 'night') {
    return {
      bg: P.teal950,
      water: P.teal800,
      park: '#0a3a33',
      residential: P.teal950,
      building: P.teal900,
      road: P.teal800,
      roadMajor: P.teal700,
      motorway: '#5a3a5e',
      casing: P.teal900,
      rail: P.teal700,
      boundary: P.teal500,
      label: '#9fc3c6',
      labelStrong: P.cream,
      halo: P.teal950,
    }
  }
  return {
    bg: P.cream,
    water: P.teal100,
    park: P.mint100,
    residential: P.sun50,
    building: '#f2e8d8',
    road: '#ffffff',
    roadMajor: '#ffffff',
    motorway: P.sun200,
    casing: P.teal100,
    rail: P.teal200,
    boundary: P.teal300,
    label: P.teal700,
    labelStrong: P.ink,
    halo: P.cream,
  }
}

export async function brandStyle(theme = 'day') {
  const base = JSON.parse(JSON.stringify(await loadBase()))
  const p = mapPalette(theme)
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

/** The branded style for the current theme (null until loaded). */
export function useBrandStyle() {
  const { name } = useTheme()
  const [style, setStyle] = useState(null)
  useEffect(() => {
    let live = true
    brandStyle(name)
      .then((s) => live && setStyle(s))
      .catch(() => live && setStyle(STYLE_URL))
    return () => {
      live = false
    }
  }, [name])
  return style
}

/**
 * <BaseMap> = MapLibre map in PawMap colours with a camera. Children are
 * sources, layers and ViewAnnotations. `cameraRef` gives flyTo/easeTo.
 * Opens on `center`, else the last known position, else the whole world.
 */
export const BaseMap = forwardRef(function BaseMap(
  { center, zoom = 13, interactive = true, cameraRef, children, style, onPress, onLongPress, onRegionDidChange, onRegionIsChanging, minZoom = 1 },
  ref,
) {
  const mapStyle = useBrandStyle()
  const { c } = useTheme()
  const start = center ?? lastPosition()
  if (!mapStyle) return <View style={[{ flex: 1, backgroundColor: c.bg }, style]} />
  return (
    <MLMap
      ref={ref}
      style={[{ flex: 1 }, style]}
      mapStyle={mapStyle}
      logo={false}
      attribution
      attributionPosition={{ bottom: 8, left: 8 }}
      compass={false}
      dragPan={interactive}
      touchZoom={interactive}
      doubleTapZoom={interactive}
      touchRotate={false}
      touchPitch={false}
      onPress={onPress}
      onLongPress={onLongPress}
      onRegionDidChange={onRegionDidChange}
      onRegionIsChanging={onRegionIsChanging}
    >
      <Camera
        ref={cameraRef}
        minZoom={minZoom}
        initialViewState={start ? { center: [start.lng, start.lat], zoom } : { center: [10, 20], zoom: 1.6 }}
      />
      {children}
    </MLMap>
  )
})
