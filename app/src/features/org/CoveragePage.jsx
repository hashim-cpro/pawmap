import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useOutletContext } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { circlePolygon, distanceLabel, polygonWkt } from '../../lib/geo'
import { maplibregl } from '../../lib/map'
import { REPORT_TYPES } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Check, Chip, Empty, ErrorBox, Field, Input, Skeleton } from '../../ui'
import PinsMap from './PinsMap'
import { friendly, token, useOrgRole } from './shared'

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
  const { org } = useOutletContext()
  const { isOrgAdmin } = useOrgRole(org.id)
  const qc = useQueryClient()
  const [form, setForm] = useState(null)
  const mapRef = useRef(null)
  const layersData = useRef({ areas: fc([]), draft: fc([]) })

  const q = useQuery({
    queryKey: ['org-coverage', org.id],
    queryFn: async () =>
      unwrap(await supabase.from('org_coverage').select('*').eq('org_id', org.id).order('created_at', { ascending: true })),
  })
  const rows = useMemo(() => q.data ?? [], [q.data])

  // Keep the map's GeoJSON in step with the data and the form.
  const center = form?.center
  const radius = form?.radius
  const draftRing = useMemo(() => (center ? circlePolygon(center.lng, center.lat, radius) : null), [center, radius])
  useEffect(() => {
    layersData.current.areas = fc(
      rows.filter((r) => r.id !== form?.id || !form?.center).map((r) => ({ type: 'Feature', properties: { id: r.id }, geometry: r.geom })),
    )
    layersData.current.draft = draftRing
      ? fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [draftRing] } }])
      : fc([])
    const map = mapRef.current
    map?.getSource('pm-coverage')?.setData(layersData.current.areas)
    map?.getSource('pm-draft')?.setData(layersData.current.draft)
  }, [rows, form?.id, form?.center, draftRing])

  const onStyle = useCallback((map) => {
    const accent = token('--pm-accent-strong') || token('--pm-accent')
    const teal = token('--pm-teal-500')
    map.addSource('pm-coverage', { type: 'geojson', data: layersData.current.areas })
    map.addSource('pm-draft', { type: 'geojson', data: layersData.current.draft })
    map.addLayer({ id: 'pm-coverage-fill', type: 'fill', source: 'pm-coverage', paint: { 'fill-color': teal, 'fill-opacity': 0.18 } })
    map.addLayer({ id: 'pm-coverage-line', type: 'line', source: 'pm-coverage', paint: { 'line-color': teal, 'line-width': 2 } })
    map.addLayer({ id: 'pm-draft-fill', type: 'fill', source: 'pm-draft', paint: { 'fill-color': accent, 'fill-opacity': 0.25 } })
    map.addLayer({
      id: 'pm-draft-line',
      type: 'line',
      source: 'pm-draft',
      paint: { 'line-color': accent, 'line-width': 3, 'line-dasharray': [2, 1] },
    })
  }, [])

  // Fit the map to existing coverage once it loads.
  const fitted = useRef(false)
  const fitTo = useCallback((coords) => {
    const map = mapRef.current
    if (!map || !coords.length) return
    const b = new maplibregl.LngLatBounds()
    coords.forEach((c) => b.extend(c))
    map.fitBounds(b, { padding: 40, maxZoom: 15, duration: 0 })
  }, [])
  const onReady = useCallback(
    (map) => {
      mapRef.current = map
      if (!fitted.current && rows.length) {
        fitted.current = true
        fitTo(rows.flatMap((r) => coordsOf(r.geom)))
      }
    },
    [rows, fitTo],
  )
  useEffect(() => {
    if (!fitted.current && rows.length && mapRef.current) {
      fitted.current = true
      fitTo(rows.flatMap((r) => coordsOf(r.geom)))
    }
  }, [rows, fitTo])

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
    setForm({ id: r.id, name: r.name ?? '', center: null, radius: 2000, capacity: r.capacity, response_hours: r.response_hours, accepts: r.accepts ?? [] })
    fitTo(coordsOf(r.geom))
  }

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
      <p className="pm-muted">
        Cases are routed to you when a report lands inside one of your areas and you have room. When you’re full, the next
        team gets it, so nobody is overwhelmed.
      </p>

      {!isOrgAdmin && (
        <Alert icon="users">Only your organisation’s admins can change coverage. You can see it here.</Alert>
      )}

      <PinsMap
        tall
        label={isOrgAdmin && form ? 'Coverage map. Tap to place the centre of the area.' : 'Coverage map'}
        onStyle={onStyle}
        onReady={onReady}
        fit={false}
        onMapClick={isOrgAdmin && form ? (ll) => set('center', { lng: ll.lng, lat: ll.lat }) : undefined}
      >
        {isOrgAdmin && form && (
          <p className="pm-mini-map__hint pm-chip">
            {form.center ? 'Tap again to move the centre' : form.id ? 'Tap the map to redraw this area' : 'Tap the map to place the centre'}
          </p>
        )}
      </PinsMap>

      {isOrgAdmin && form && (
        <Card
          as="form"
          className="pm-stack"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate(form)
          }}
        >
          <h2 className="pm-h4">{form.id ? 'Edit area' : 'New area'}</h2>
          <Field label="Name" optional htmlFor="cov-name" help="For example a ward, district or neighbourhood.">
            <Input id="cov-name" maxLength={80} value={form.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <Field
            label={`Radius: ${distanceLabel(form.radius)}`}
            htmlFor="cov-radius"
            help={form.id && !form.center ? 'Tap the map first if you want to redraw this area.' : undefined}
          >
            <input
              id="cov-radius"
              className="pm-range"
              type="range"
              min={200}
              max={25000}
              step={100}
              value={form.radius}
              onChange={(e) => set('radius', Number(e.target.value))}
            />
          </Field>
          <div className="pm-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', display: 'grid', gap: 'var(--pm-space-3)' }}>
            <Field label="Open cases you can hold" htmlFor="cov-cap" help="0 pauses new cases.">
              <Input id="cov-cap" type="number" inputMode="numeric" min={0} max={1000} value={form.capacity} onChange={(e) => set('capacity', e.target.value)} />
            </Field>
            <Field label="Reply promise (hours)" htmlFor="cov-hours" help="How fast you aim to accept or pass on.">
              <Input id="cov-hours" type="number" inputMode="numeric" min={1} max={72} value={form.response_hours} onChange={(e) => set('response_hours', e.target.value)} />
            </Field>
          </div>
          <fieldset className="pm-stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="pm-label">Reports you accept here</legend>
            <div className="pm-checks">
              {Object.entries(REPORT_TYPES).map(([k, t]) => (
                <Check key={k} label={t.label} checked={form.accepts.includes(k)} onChange={(e) => toggleType(k, e.target.checked)} />
              ))}
            </div>
            <p className="pm-caption pm-muted">
              Municipal teams can tick <b>Sighting</b> to receive complaints about aggressive dogs. Cruelty reports only
              go to NGOs, municipal teams and legal partners.
            </p>
          </fieldset>
          <ErrorBox error={friendly(save.error || remove.error)} />
          <div className="pm-cluster">
            <Button type="submit" variant="sun" busy={save.isPending}>
              Save area
            </Button>
            <Button variant="ghost" onClick={() => setForm(null)}>
              Cancel
            </Button>
            {form.id && (
              <Button
                variant="danger"
                busy={remove.isPending}
                onClick={() => {
                  if (window.confirm('Remove this area? Cases inside it will stop coming to you.')) remove.mutate(form.id)
                }}
              >
                Remove area
              </Button>
            )}
          </div>
        </Card>
      )}

      {isOrgAdmin && !form && (
        <Button icon="plus" onClick={() => setForm({ ...EMPTY })}>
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
        <ul className="pm-list" aria-label="Coverage areas">
          {rows.map((r, i) => (
            <li key={r.id} className="pm-row">
              <div className="pm-row__main">
                <div className="pm-row__title">{r.name || `Area ${i + 1}`}</div>
                <div className="pm-row__meta">
                  Holds {r.capacity} open case{r.capacity === 1 ? '' : 's'} · replies within {r.response_hours} h
                </div>
                <div className="pm-cluster" style={{ '--pm-cluster-gap': '4px', marginTop: 4 }}>
                  {(r.accepts ?? []).map((t) => (
                    <Chip key={t}>{REPORT_TYPES[t]?.short ?? t}</Chip>
                  ))}
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => (isOrgAdmin ? startEdit(r) : fitTo(coordsOf(r.geom)))}>
                {isOrgAdmin ? 'Edit' : 'Show'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
