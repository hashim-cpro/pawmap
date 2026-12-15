import { useEffect, useState } from 'react'
import { rpc } from '../../lib/supabase'
import { cacheGet, cachePut } from '../../lib/outbox'
import { getPosition, lastPosition, distanceLabel } from '../../lib/geo'
import { Alert, Button, Card, Icon, Loading } from '../../ui'

/** The first-aid steps. Works fully offline (no data needed). */
export function FirstAidSteps() {
  return (
    <ol className="pm-firstaid">
      <li>
        <div>
          <b>Wash the wound now</b>
          Use soap and lots of running water for 15 minutes. This alone greatly lowers the risk of rabies.
        </div>
      </li>
      <li>
        <div>
          <b>Go for a rabies vaccine today</b>
          Go to the nearest rabies vaccine centre or hospital emergency today, even for a small scratch.
        </div>
      </li>
      <li>
        <div>
          <b>Don’t wait to see if the dog gets sick</b>
          You need the vaccine even if the dog looks healthy. Rabies can’t be treated once symptoms start, but the vaccine
          works if given in time.
        </div>
      </li>
      <li>
        <div>
          <b>Report the dog, from a safe distance</b>
          So the animal can be followed up. Never try to catch it yourself.
        </div>
      </li>
    </ol>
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
    <div className="pm-stack">
      {state.loading && !state.places.length && <Loading label="Finding centres near you" kind="pin" />}
      {state.cached && <p className="pm-caption pm-muted">Showing the last list saved on your phone.</p>}
      {centres.map((p) => (
        <Card key={p.id} className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
          <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
            <b>{p.name}</b>
            <span className="pm-chip">{distanceLabel(p.distance_m)}</span>
          </div>
          {p.status === 'demo' && <span className="pm-caption pm-muted">Sample data: not a real centre.</span>}
          {p.hours && <span className="pm-body-sm">{p.hours}</span>}
          {p.vaccine_in_stock === false && <span className="pm-body-sm">Reported out of vaccine: call first.</span>}
          <div className="pm-cluster">
            {p.phone && (
              <a className="pm-btn pm-btn--sm" href={`tel:${p.phone}`}>
                <Icon name="chat" />
                Call {p.phone}
              </a>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon="arrow"
              onClick={() =>
                window.open(`https://www.openstreetmap.org/directions?to=${p.place_lat}%2C${p.place_lng}`, '_blank', 'noopener')
              }
            >
              Directions
            </Button>
          </div>
        </Card>
      ))}
      {!state.loading && !centres.length && (
        <Alert icon="hospital">
          No verified vaccine centre is listed near you yet. Go to the nearest hospital emergency department today and ask
          for the rabies vaccine. You can add a centre you know so others find it.
        </Alert>
      )}
      {state.error && !state.places.length && <p className="pm-body-sm pm-muted">{state.error}</p>}
      <Button variant="ghost" size="sm" to="/places/new" icon="plus">
        Add a centre you know
      </Button>
    </div>
  )
}

export function SafetyNote() {
  return (
    <Alert kind="warning" icon="shield">
      Stay at a safe distance. Never approach an aggressive animal, and never confront people harming animals. Report
      from where you are.
    </Alert>
  )
}

