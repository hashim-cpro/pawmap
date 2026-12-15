import { useMemo, useRef, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { distanceLabel, useGeolocation } from '../../lib/geo'
import { PLACE_KINDS, timeAgo } from '../../lib/format'
import { border, fonts, radius, tap, text, useTheme } from '../../theme'
import { Alert, Button, Card, Chip, Empty, ErrorBox, Icon, PageHeader, Row, Section, Skeleton, Stack, T } from '../../ui'
import { PinsMap } from '../community/shared'

// Mirrors app/src/features/places/PlacesPage.jsx.

const KIND_KEYS = Object.keys(PLACE_KINDS)

export default function PlacesPage() {
  const { c } = useTheme()
  const { user } = useAuth()
  const { pos, error: geoError, loading: locating, locate } = useGeolocation()
  const [kinds, setKinds] = useState([])
  const lng = pos?.lng
  const lat = pos?.lat

  const q = useQuery({
    queryKey: ['nearest_places', lng, lat, kinds.join(',')],
    queryFn: () => rpc('nearest_places', { lng, lat, kinds: kinds.length ? kinds : null, lim: 25 }),
    enabled: lng != null,
  })
  const rows = useMemo(() => q.data ?? [], [q.data])
  const points = useMemo(
    () =>
      rows.map((p) => ({
        id: p.id,
        lng: p.place_lng,
        lat: p.place_lat,
        family: 'place',
        icon: PLACE_KINDS[p.kind]?.icon ?? 'hospital',
        label: p.name,
      })),
    [rows],
  )
  const me = useMemo(() => (lng != null ? { lng, lat } : null), [lng, lat])

  const toggle = (k) => setKinds((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]))

  // Tapping a pin scrolls its row into view (the web's scrollIntoView).
  const scroll = useRef(null)
  const offsets = useRef({ stack: 0, list: 0, rows: {} })
  const scrollToPlace = (id) => {
    const o = offsets.current
    const y = o.rows[id]
    if (y == null) return
    scroll.current?.scrollTo({ y: Math.max(0, o.stack + o.list + y - 160), animated: true })
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => (pos ? q.refetch() : locate())} tintColor={c.outline} />}
      >
        <PageHeader
          eyebrow="Help nearby"
          title="Clinics and centres"
          actions={
            <Button to="/places/new" variant="sun" icon="plus">
              Add a clinic or centre
            </Button>
          }
        >
          Vets, rabies vaccine centres for people, and shelters near you.
        </PageHeader>

        <Stack onLayout={(e) => (offsets.current.stack = e.nativeEvent.layout.y)}>
          <Alert icon="shield">
            Places appear here only after the community has checked them. Still, call ahead before you travel; hours and stock change.
          </Alert>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityLabel="Filter by kind">
            <FilterChip on={!kinds.length} onPress={() => setKinds([])}>
              All
            </FilterChip>
            {KIND_KEYS.map((k) => (
              <FilterChip key={k} on={kinds.includes(k)} icon={PLACE_KINDS[k].icon} onPress={() => toggle(k)}>
                {PLACE_KINDS[k].label}
              </FilterChip>
            ))}
          </View>

          {!pos && (
            <Card style={{ gap: 16 }}>
              <T>Share your location to see the nearest places.</T>
              {geoError && (
                <T v="bodySm" muted>
                  {geoError}
                </T>
              )}
              <Button icon="locate" busy={locating} onPress={locate}>
                Use my location
              </Button>
            </Card>
          )}

          {pos && <PinsMap points={points} me={me} tall onPinClick={(p) => scrollToPlace(p.id)} />}

          {q.isLoading && pos && <Skeleton lines={4} />}
          <ErrorBox error={q.error} retry={q.refetch} />

          {q.isSuccess && !rows.length && (
            <Empty
              icon="hospital"
              title="No checked places near you yet"
              action={
                <Button to="/places/new" variant="ghost" icon="plus">
                  Add one
                </Button>
              }
            >
              Know a good vet, a rabies vaccine centre or a shelter? Add it, and once neighbours confirm it, it helps everyone here.
            </Empty>
          )}

          {rows.length > 0 && (
            <View style={{ gap: 8 }} onLayout={(e) => (offsets.current.list = e.nativeEvent.layout.y)}>
              {rows.map((p) => (
                <PlaceRow key={p.id} p={p} onLayout={(e) => (offsets.current.rows[p.id] = e.nativeEvent.layout.y)} />
              ))}
            </View>
          )}

          {user && <MyPending userId={user.id} />}
        </Stack>
      </ScrollView>
    </View>
  )
}

/** `pm-filter-chips button` */
function FilterChip({ on, icon, onPress, children }) {
  const { c } = useTheme()
  const fg = on ? c.accentOn : c.text
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: tap,
        paddingVertical: 6,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        borderWidth: border.thin,
        borderColor: on ? c.outline : c.outlineSoft,
        backgroundColor: on ? c.accent : c.surface,
      }}
    >
      {icon && <Icon name={icon} size={18} color={fg} />}
      <T style={{ fontFamily: fonts.bodyBold, fontSize: text.sm, lineHeight: text.sm * 1.3, color: fg }}>{children}</T>
    </Pressable>
  )
}

function Meta({ children }) {
  return (
    <T v="bodySm" muted>
      {children}
    </T>
  )
}

function PlaceRow({ p, onLayout }) {
  const { c } = useTheme()
  const kind = PLACE_KINDS[p.kind]
  const directions = `https://www.openstreetmap.org/directions?to=${p.place_lat},${p.place_lng}`
  const web = p.website && (/^https?:\/\//i.test(p.website) ? p.website : `https://${p.website}`)
  return (
    <View
      onLayout={onLayout}
      style={{
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: border.thin,
        borderColor: c.outlineSoft,
        borderRadius: radius.md,
        backgroundColor: c.surface,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.accentSoft,
            borderWidth: 2,
            borderColor: c.outline,
          }}
        >
          <Icon name={kind?.icon ?? 'hospital'} color={c.text} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <T style={{ fontFamily: fonts.bodyBlack, flexShrink: 1 }}>{p.name}</T>
            {p.status === 'demo' && <Chip>Demo</Chip>}
          </View>
          <Meta>{[kind?.label, distanceLabel(p.distance_m)].filter(Boolean).join(' · ')}</Meta>
          {p.status === 'demo' && <Meta>Sample data, not a real clinic.</Meta>}
          {p.address && <Meta>{p.address}</Meta>}
          {p.hours && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="clock" size={14} color={c.textMuted} />
              <Meta>{p.hours}</Meta>
            </View>
          )}
          {p.vaccine_in_stock === true && <Meta>Vaccine was in stock at the last update.</Meta>}
          {p.vaccine_in_stock === false && <Meta>Vaccine was out of stock at the last update.</Meta>}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        {p.phone && (
          <Button size="sm" variant="teal" icon="chat" onPress={() => Linking.openURL(`tel:${p.phone.replace(/[^\d+]/g, '')}`)}>
            {`Call ${p.phone}`}
          </Button>
        )}
        <Button size="sm" variant="ghost" icon="route" onPress={() => Linking.openURL(directions)}>
          Directions
        </Button>
        {web && (
          <Button size="sm" variant="ghost" onPress={() => Linking.openURL(web)}>
            Website
          </Button>
        )}
      </View>
    </View>
  )
}

function MyPending({ userId }) {
  const q = useQuery({
    queryKey: ['my_pending_places', userId],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('places')
          .select('id, kind, name, address, created_at')
          .eq('submitted_by', userId)
          .eq('status', 'pending')
          .order('created_at', { ascending: false }),
      ),
  })
  if (!q.data?.length) return null
  return (
    <Section title="Your suggestions waiting for checks">
      <T v="bodySm" muted>
        These stay off the public map until 3 people, including a Verifier, confirm them.
      </T>
      <View style={{ gap: 8 }}>
        {q.data.map((p) => (
          <Row
            key={p.id}
            icon={PLACE_KINDS[p.kind]?.icon ?? 'hospital'}
            title={p.name}
            meta={[PLACE_KINDS[p.kind]?.label, p.address, `added ${timeAgo(p.created_at)}`].filter(Boolean).join(' · ')}
            right={<Chip>Waiting</Chip>}
          />
        ))}
      </View>
    </Section>
  )
}
