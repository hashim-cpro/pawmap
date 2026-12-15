import { useEffect, useState } from 'react'
import { Linking, View } from 'react-native'
import { rpc } from '../../lib/supabase'
import { cacheGet, cachePut } from '../../lib/outbox'
import { getPosition, lastPosition, distanceLabel } from '../../lib/geo'
import { border, fonts, palette, radius, text, useTheme } from '../../theme'
import { Alert, Button, Card, Chip, Cluster, Loading, Stack, T } from '../../ui'

// Mirrors app/src/features/bitten/FirstAid.jsx. Change it there first, then here.

const STEPS = [
  ['Wash the wound now', 'Use soap and lots of running water for 15 minutes. This alone greatly lowers the risk of rabies.'],
  ['Go for a rabies vaccine today', 'Go to the nearest rabies vaccine centre or hospital emergency today, even for a small scratch.'],
  [
    'Don’t wait to see if the dog gets sick',
    'You need the vaccine even if the dog looks healthy. Rabies can’t be treated once symptoms start, but the vaccine works if given in time.',
  ],
  ['Report the dog, from a safe distance', 'So the animal can be followed up. Never try to catch it yourself.'],
]

/** The first-aid steps (`pm-firstaid`). Works fully offline (no data needed). */
export function FirstAidSteps() {
  const { c } = useTheme()
  return (
    <View style={{ gap: 12 }} accessibilityRole="list">
      {STEPS.map(([title, body], i) => (
        <View
          key={title}
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 12,
            padding: 16,
            borderWidth: border.thick,
            borderColor: c.outline,
            borderRadius: radius.md,
            backgroundColor: c.surface,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.status.urgent.solid,
              borderWidth: 2,
              borderColor: c.outline,
            }}
          >
            <T style={{ fontFamily: fonts.displayBold, fontSize: text.lg, color: palette.ink }}>{i + 1}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: fonts.displayBold, fontSize: text.lg, lineHeight: text.lg * 1.2 }}>{title}</T>
            <T>{body}</T>
          </View>
        </View>
      ))}
    </View>
  )
}

/**
 * Nearest rabies vaccine centres and hospitals. Cached on the phone, so the
 * last list still shows with no signal.
 */
export function NearestCentres({ limit = 4 }) {
  const [state, setState] = useState({ loading: true, places: [], cached: false, error: null })

  useEffect(() => {
    let live = true
    ;(async () => {
      const cached = await cacheGet('centres')
      if (cached && live) setState({ loading: true, places: cached, cached: true, error: null })
      try {
        const pos = (await getPosition({ timeout: 8000 }).catch(() => null)) ?? lastPosition()
        if (!pos) throw new Error('Turn on location to see the nearest centres.')
        const places = await rpc('nearest_places', {
          lng: pos.lng,
          lat: pos.lat,
          kinds: ['rabies_vaccine_centre', 'animal_hospital', 'vet_clinic'],
          lim: 10,
        })
        const centres = [...places].sort(
          (a, b) => (a.kind === 'rabies_vaccine_centre' ? 0 : 1) - (b.kind === 'rabies_vaccine_centre' ? 0 : 1) || a.distance_m - b.distance_m,
        )
        await cachePut('centres', centres)
        if (live) setState({ loading: false, places: centres, cached: false, error: null })
      } catch (e) {
        if (live) setState((s) => ({ ...s, loading: false, error: e.message }))
      }
    })()
    return () => {
      live = false
    }
  }, [])

  const centres = state.places.filter((p) => p.kind === 'rabies_vaccine_centre').slice(0, limit)
  return (
    <Stack>
      {state.loading && !state.places.length && <Loading label="Finding centres near you" />}
      {state.cached && (
        <T v="caption" muted>
          Showing the last list saved on your phone.
        </T>
      )}
      {centres.map((p) => (
        <Card key={p.id} style={{ gap: 8 }}>
          <Cluster justify="space-between">
            <T style={{ fontFamily: fonts.bodyBlack, flexShrink: 1 }}>{p.name}</T>
            <Chip>{distanceLabel(p.distance_m)}</Chip>
          </Cluster>
          {p.status === 'demo' && (
            <T v="caption" muted>
              Sample data: not a real centre.
            </T>
          )}
          {p.hours && <T v="bodySm">{p.hours}</T>}
          {p.vaccine_in_stock === false && <T v="bodySm">Reported out of vaccine: call first.</T>}
          <Cluster>
            {p.phone && (
              <Button size="sm" icon="chat" onPress={() => Linking.openURL(`tel:${p.phone}`)}>
                {`Call ${p.phone}`}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon="arrow"
              onPress={() => Linking.openURL(`https://www.openstreetmap.org/directions?to=${p.place_lat}%2C${p.place_lng}`)}
            >
              Directions
            </Button>
          </Cluster>
        </Card>
      ))}
      {!state.loading && !centres.length && (
        <Alert icon="hospital">
          No verified vaccine centre is listed near you yet. Go to the nearest hospital emergency department today and ask for the rabies vaccine.
          You can add a centre you know so others find it.
        </Alert>
      )}
      {state.error && !state.places.length && (
        <T v="bodySm" muted>
          {state.error}
        </T>
      )}
      <Button variant="ghost" size="sm" to="/places/new" icon="plus">
        Add a centre you know
      </Button>
    </Stack>
  )
}

export function SafetyNote() {
  return (
    <Alert kind="warning" icon="shield">
      Stay at a safe distance. Never approach an aggressive animal, and never confront people harming animals. Report from where you are.
    </Alert>
  )
}
