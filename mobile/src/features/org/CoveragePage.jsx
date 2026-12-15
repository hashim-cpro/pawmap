// Mirrors app/src/features/org/CoveragePage.jsx. Change it there first, then here.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert as RNAlert, View } from 'react-native'
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { circlePolygon, distanceLabel, polygonWkt } from '../../lib/geo'
import { REPORT_TYPES } from '../../lib/format'
import { fonts, palette, radius, useTheme, border } from '../../theme'
import { Alert, Button, Card, Check, Chip, Empty, ErrorBox, Field, Input, Skeleton, T, motion } from '../../ui'
import PinsMap, { fitCamera, MapHint } from './PinsMap'
import { B, H, RangeSlider } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { friendly, useOrg, useOrgRole } from './shared'

const DEFAULT_ACCEPTS = ['injured', 'bite', 'rabies_suspect', 'litter', 'working_animal', 'dead', 'cruelty']
const EMPTY = { id: null, name: '', center: null, radius: 2000, capacity: 10, response_hours: 2, accepts: DEFAULT_ACCEPTS }

const fc = (features) => ({ type: 'FeatureCollection', features })

/** Every [lng, lat] in a GeoJSON (Multi)Polygon. */
function coordsOf(geom) {
  if (!geom?.coordinates) return []
  const polys = geom.type === 'MultiPolygon' ? geom.coordinates : [geom.coordinates]
  return polys.flat(1).flat(1)
}

export default function CoveragePage() {
  const { org } = useOrg()
  const { c } = useTheme()
  const { isOrgAdmin } = useOrgRole(org.id)
  const qc = useQueryClient()
  const [form, setForm] = useState(null)
  const cameraRef = useRef(null)

  const q = useQuery({
    queryKey: ['org-coverage', org.id],
    queryFn: async () =>
      unwrap(await supabase.from('org_coverage').select('*').eq('org_id', org.id).order('created_at', { ascending: true })),
  })
  const rows = useMemo(() => q.data ?? [], [q.data])

  // The map's GeoJSON follows the data and the form.
  const center = form?.center
  const radiusM = form?.radius
  const draftRing = useMemo(() => (center ? circlePolygon(center.lng, center.lat, radiusM) : null), [center, radiusM])
  const areas = useMemo(
    () =>
      fc(
        rows
          .filter((r) => r.geom && (r.id !== form?.id || !form?.center))
          .map((r) => ({ type: 'Feature', properties: { id: r.id }, geometry: r.geom })),
      ),
    [rows, form?.id, form?.center],
  )
  const draft = useMemo(
    () => (draftRing ? fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [draftRing] } }]) : fc([])),
    [draftRing],
  )

  const accent = c.accentStrong || c.accent
  const teal = palette.teal500
  const layers = (
    <>
      <GeoJSONSource id="pm-coverage" data={areas}>
        <Layer id="pm-coverage-fill" type="fill" paint={{ 'fill-color': teal, 'fill-opacity': 0.18 }} />
        <Layer id="pm-coverage-line" type="line" paint={{ 'line-color': teal, 'line-width': 2 }} />
      </GeoJSONSource>
      <GeoJSONSource id="pm-draft" data={draft}>
        <Layer id="pm-draft-fill" type="fill" paint={{ 'fill-color': accent, 'fill-opacity': 0.25 }} />
        <Layer id="pm-draft-line" type="line" paint={{ 'line-color': accent, 'line-width': 3, 'line-dasharray': [2, 1] }} />
      </GeoJSONSource>
    </>
  )

  const fitTo = (coords) => fitCamera(cameraRef, coords, 40)

  // Fit the map to existing coverage once it loads.
  const fitted = useRef(false)
  useEffect(() => {
    if (!fitted.current && rows.length) {
      fitted.current = true
      fitTo(rows.flatMap((r) => coordsOf(r.geom)))
    }
  }, [rows])

  const save = useMutation({
    mutationFn: async (f) => {
      if (!f.id && !f.center) throw new Error('Tap the map to place the centre of your area.')
      if (!f.accepts.length) throw new Error('Choose at least one kind of report.')
      const row = {
        org_id: org.id,
        name: f.name.trim() || null,
        capacity: Math.max(0, Math.min(1000, Number(f.capacity) || 0)),
        response_hours: Math.max(1, Math.min(72, Number(f.response_hours) || 2)),
        accepts: f.accepts,
      }
      if (f.center) row.geom = polygonWkt(circlePolygon(f.center.lng, f.center.lat, f.radius))
      const res = f.id
        ? await supabase.from('org_coverage').update(row).eq('id', f.id).select('id')
        : await supabase.from('org_coverage').insert(row).select('id')
      const data = unwrap(res)
      if (!data?.length) throw new Error('Only admins of this organisation can change coverage.')
    },
    onSuccess: () => {
      motion.toast('Coverage saved.')
      setForm(null)
      qc.invalidateQueries({ queryKey: ['org-coverage', org.id] })
    },
  })

  const remove = useMutation({
    mutationFn: async (id) => {
      const data = unwrap(await supabase.from('org_coverage').delete().eq('id', id).select('id'))
      if (!data?.length) throw new Error('Only admins of this organisation can remove coverage.')
    },
    onSuccess: () => {
      motion.toast('Area removed.')
      setForm(null)
      qc.invalidateQueries({ queryKey: ['org-coverage', org.id] })
    },
  })

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const toggleType = (t, on) =>
    setForm((f) => ({ ...f, accepts: on ? [...new Set([...f.accepts, t])] : f.accepts.filter((x) => x !== t) }))

  const startEdit = (r) => {
    setForm({
      id: r.id,
      name: r.name ?? '',
      center: null,
      radius: 2000,
      capacity: r.capacity,
      response_hours: r.response_hours,
      accepts: r.accepts ?? [],
    })
    fitTo(coordsOf(r.geom))
  }

  const confirmRemove = () =>
    RNAlert.alert('Remove this area?', 'Cases inside it will stop coming to you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove area', style: 'destructive', onPress: () => remove.mutate(form.id) },
    ])

  return (
    <OrgPage onRefresh={q.refetch}>
      <View style={{ gap: 24 }}>
        <T muted>
          Cases are routed to you when a report lands inside one of your areas and you have room. When you’re full, the next team
          gets it, so nobody is overwhelmed.
        </T>

        {!isOrgAdmin && <Alert icon="users">Only your organisation’s admins can change coverage. You can see it here.</Alert>}

        <PinsMap
          tall
          fit={false}
          cameraRef={cameraRef}
          layers={layers}
          label={isOrgAdmin && form ? 'Coverage map. Tap to place the centre of the area.' : 'Coverage map'}
          onMapClick={isOrgAdmin && form ? (ll) => set('center', { lng: ll.lng, lat: ll.lat }) : undefined}
        >
          {isOrgAdmin && form && (
            <MapHint>{form.center ? 'Tap again to move the centre' : form.id ? 'Tap the map to redraw this area' : 'Tap the map to place the centre'}</MapHint>
          )}
        </PinsMap>

        {isOrgAdmin && form && (
          <Card style={{ gap: 16 }}>
            <H>{form.id ? 'Edit area' : 'New area'}</H>
            <Field label="Name" optional help="For example a ward, district or neighbourhood.">
              <Input maxLength={80} value={form.name} onChangeText={(v) => set('name', v)} accessibilityLabel="Name" />
            </Field>
            <Field
              label={`Radius: ${distanceLabel(form.radius)}`}
              help={form.id && !form.center ? 'Tap the map first if you want to redraw this area.' : undefined}
            >
              <RangeSlider value={form.radius} min={200} max={25000} step={100} onChange={(v) => set('radius', v)} label="Radius" />
            </Field>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Field label="Open cases you can hold" help="0 pauses new cases." style={{ flexGrow: 1, flexBasis: 160 }}>
                <Input
                  keyboardType="number-pad"
                  maxLength={4}
                  value={String(form.capacity)}
                  onChangeText={(v) => set('capacity', v.replace(/[^0-9]/g, ''))}
                  accessibilityLabel="Open cases you can hold"
                />
              </Field>
              <Field label="Reply promise (hours)" help="How fast you aim to accept or pass on." style={{ flexGrow: 1, flexBasis: 160 }}>
                <Input
                  keyboardType="number-pad"
                  maxLength={2}
                  value={String(form.response_hours)}
                  onChangeText={(v) => set('response_hours', v.replace(/[^0-9]/g, ''))}
                  accessibilityLabel="Reply promise (hours)"
                />
              </Field>
            </View>
            <View style={{ gap: 8 }}>
              <T v="label">Reports you accept here</T>
              <View>
                {Object.entries(REPORT_TYPES).map(([k, t]) => (
                  <Check key={k} label={t.label} checked={form.accepts.includes(k)} onChange={(on) => toggleType(k, on)} />
                ))}
              </View>
              <T v="caption">
                Municipal teams can tick <B>Sighting</B> to receive complaints about aggressive dogs. Cruelty reports only go to NGOs,
                municipal teams and legal partners.
              </T>
            </View>
            <ErrorBox error={friendly(save.error || remove.error)} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Button variant="sun" busy={save.isPending} onPress={() => save.mutate(form)}>
                Save area
              </Button>
              <Button variant="ghost" onPress={() => setForm(null)}>
                Cancel
              </Button>
              {form.id && (
                <Button variant="danger" busy={remove.isPending} onPress={confirmRemove}>
                  Remove area
                </Button>
              )}
            </View>
          </Card>
        )}

        {isOrgAdmin && !form && (
          <Button icon="plus" onPress={() => setForm({ ...EMPTY })}>
            Add an area
          </Button>
        )}

        {q.isLoading && <Skeleton lines={3} />}
        <ErrorBox error={friendly(q.error)} retry={q.refetch} />
        {q.isSuccess && rows.length === 0 && (
          <Empty title="No coverage area yet" icon="map">
            {isOrgAdmin
              ? 'Add the area your team can reach. You can add several, for example one per ward.'
              : 'Your admins haven’t added an area yet.'}
          </Empty>
        )}
        {rows.length > 0 && (
          <View style={{ gap: 12 }} accessibilityLabel="Coverage areas">
            {rows.map((r, i) => (
              <View
                key={r.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  borderWidth: border.thin,
                  borderColor: c.outlineSoft,
                  borderRadius: radius.md,
                  backgroundColor: c.surface,
                }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <T style={{ fontFamily: fonts.bodyBlack }}>{r.name || `Area ${i + 1}`}</T>
                  <T v="bodySm" muted>
                    Holds {r.capacity} open case{r.capacity === 1 ? '' : 's'} · replies within {r.response_hours} h
                  </T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                    {(r.accepts ?? []).map((t) => (
                      <Chip key={t}>{REPORT_TYPES[t]?.short ?? t}</Chip>
                    ))}
                  </View>
                </View>
                <Button size="sm" variant="ghost" onPress={() => (isOrgAdmin ? startEdit(r) : fitTo(coordsOf(r.geom)))}>
                  {isOrgAdmin ? 'Edit' : 'Show'}
                </Button>
              </View>
            ))}
          </View>
        )}
      </View>
    </OrgPage>
  )
}
