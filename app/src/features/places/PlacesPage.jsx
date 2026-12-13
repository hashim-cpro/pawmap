import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { distanceLabel, useGeolocation } from '../../lib/geo'
import { PLACE_KINDS, timeAgo } from '../../lib/format'
import { Alert, Button, Card, Chip, Empty, ErrorBox, Icon, Page, PageHeader, Skeleton } from '../../ui'
import { PinsMap } from '../community/shared'

const KIND_KEYS = Object.keys(PLACE_KINDS)

export default function PlacesPage() {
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

  return (
    <Page narrow>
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

      <div className="pm-stack">
        <Alert icon="shield">
          Places appear here only after the community has checked them. Still, call ahead before you travel; hours and stock change.
        </Alert>

        <div className="pm-filter-chips" role="group" aria-label="Filter by kind">
          <button type="button" aria-pressed={!kinds.length} onClick={() => setKinds([])}>
            All
          </button>
          {KIND_KEYS.map((k) => (
            <button key={k} type="button" aria-pressed={kinds.includes(k)} onClick={() => toggle(k)}>
              <Icon name={PLACE_KINDS[k].icon} />
              {PLACE_KINDS[k].label}
            </button>
          ))}
        </div>

        {!pos && (
          <Card className="pm-stack">
            <p>Share your location to see the nearest places.</p>
            {geoError && <p className="pm-muted pm-body-sm">{geoError}</p>}
            <div>
              <Button icon="locate" busy={locating} onClick={locate}>
                Use my location
              </Button>
            </div>
          </Card>
        )}

        {pos && (
          <PinsMap
            points={points}
            me={me}
            tall
            onPinClick={(p) => document.getElementById(`place-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          />
        )}

        {q.isLoading && pos && <Skeleton lines={4} />}
        <ErrorBox error={q.error} retry={q.refetch} />

        {q.isSuccess && !rows.length && (
          <Empty icon="hospital" title="No checked places near you yet" action={<Button to="/places/new" variant="ghost" icon="plus">Add one</Button>}>
            Know a good vet, a rabies vaccine centre or a shelter? Add it, and once neighbours confirm it, it helps everyone here.
          </Empty>
        )}

        {rows.length > 0 && (
          <ul className="pm-list">
            {rows.map((p) => (
              <PlaceRow key={p.id} p={p} />
            ))}
          </ul>
        )}

        {user && <MyPending userId={user.id} />}
      </div>
    </Page>
  )
}

function PlaceRow({ p }) {
  const kind = PLACE_KINDS[p.kind]
  const directions = `https://www.openstreetmap.org/directions?to=${p.place_lat},${p.place_lng}`
  const web = p.website && (/^https?:\/\//i.test(p.website) ? p.website : `https://${p.website}`)
  return (
    <li id={`place-${p.id}`} className="pm-row pm-row--stack">
      <div className="pm-row__top">
        <span className="pm-row__icon">
          <Icon name={kind?.icon ?? 'hospital'} />
        </span>
        <div className="pm-row__main">
          <div className="pm-row__title">
            {p.name} {p.status === 'demo' && <Chip>Demo</Chip>}
          </div>
          <div className="pm-row__meta">{[kind?.label, distanceLabel(p.distance_m)].filter(Boolean).join(' · ')}</div>
          {p.status === 'demo' && <div className="pm-row__meta">Sample data, not a real clinic.</div>}
          {p.address && <div className="pm-row__meta">{p.address}</div>}
          {p.hours && (
            <div className="pm-row__meta">
              <Icon name="clock" /> {p.hours}
            </div>
          )}
          {p.vaccine_in_stock === true && <div className="pm-row__meta">Vaccine was in stock at the last update.</div>}
          {p.vaccine_in_stock === false && <div className="pm-row__meta">Vaccine was out of stock at the last update.</div>}
        </div>
      </div>
      <div className="pm-cluster">
        {p.phone && (
          <a className="pm-btn pm-btn--sm pm-btn--teal" href={`tel:${p.phone.replace(/[^\d+]/g, '')}`}>
            <Icon name="chat" /> Call {p.phone}
          </a>
        )}
        <a className="pm-btn pm-btn--sm pm-btn--ghost" href={directions} target="_blank" rel="noopener noreferrer">
          <Icon name="route" /> Directions
        </a>
        {web && (
          <a className="pm-btn pm-btn--sm pm-btn--ghost" href={web} target="_blank" rel="noopener noreferrer">
            Website
          </a>
        )}
      </div>
    </li>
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
    <section className="pm-section pm-stack">
      <h2 className="pm-h3">Your suggestions waiting for checks</h2>
      <p className="pm-muted pm-body-sm">These stay off the public map until 3 people, including a Verifier, confirm them.</p>
      <ul className="pm-list">
        {q.data.map((p) => (
          <li key={p.id} className="pm-row">
            <span className="pm-row__icon">
              <Icon name={PLACE_KINDS[p.kind]?.icon ?? 'hospital'} />
            </span>
            <div className="pm-row__main">
              <div className="pm-row__title">{p.name}</div>
              <div className="pm-row__meta">
                {[PLACE_KINDS[p.kind]?.label, p.address, `added ${timeAgo(p.created_at)}`].filter(Boolean).join(' · ')}
              </div>
            </div>
            <Chip>Waiting</Chip>
          </li>
        ))}
      </ul>
    </section>
  )
}
