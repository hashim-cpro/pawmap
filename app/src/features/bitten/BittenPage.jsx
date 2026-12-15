import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { cacheGet, cachePut } from '../../lib/outbox'
import { reverseGeocode, lastPosition } from '../../lib/geo'
import { Button, Card, Page, PageHeader } from '../../ui'
import { FirstAidSteps, NearestCentres } from './FirstAid'

/** "Bitten? What to do now." No login, works offline. */
export default function BittenPage() {
  const numbers = useEmergencyNumbers()
  return (
    <Page narrow>
      <PageHeader eyebrow="First aid" title="Bitten or scratched? Do this now">
        These steps work anywhere in the world, with or without signal.
      </PageHeader>
      <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
        <FirstAidSteps />

        <section className="pm-stack">
          <h2 className="pm-h3">Nearest rabies vaccine centres</h2>
          <NearestCentres />
        </section>

        {numbers.length > 0 && (
          <Card className="pm-stack">
            <h2 className="pm-h4">Emergency numbers here</h2>
            {numbers.map((n) => (
              <a key={n.number} className="pm-btn pm-btn--ghost" href={`tel:${n.number}`}>
                {n.label}: {n.number}
              </a>
            ))}
          </Card>
        )}

        <Card className="pm-stack">
          <h2 className="pm-h4">Then report the animal</h2>
          <p className="pm-body-sm">So it can be found, vaccinated and checked. PawMap only records that a bite happened here, never your medical details.</p>
          <Button to="/report?type=bite" variant="sunset" icon="paw">
            Report the dog
          </Button>
        </Card>

        <Card variant="flat" className="pm-stack">
          <h2 className="pm-h4">Is this dog vaccinated?</h2>
          <p className="pm-body-sm">
            A small notch cut in the tip of an ear, or a coloured collar from a vaccination team, usually means it’s vaccinated and neutered.
            You still need the vaccine after a bite.
          </p>
          <Button to="/learn/marks" variant="ghost" size="sm">
            How to read the marks
          </Button>
        </Card>
      </div>
    </Page>
  )
}

/** Country emergency numbers from partner-maintained settings, cached for offline. */
function useEmergencyNumbers() {
  const [numbers, setNumbers] = useState([])
  useEffect(() => {
    let live = true
    ;(async () => {
      const cached = await cacheGet('emergency-numbers')
      if (cached && live) setNumbers(cached)
      try {
        const pos = lastPosition()
        const cc = pos ? (await reverseGeocode(pos.lng, pos.lat)).countryCode : null
        const { data } = await supabase.from('country_settings').select('code, emergency_numbers').in('code', [cc ?? '', 'default'])
        const row = data?.find((d) => d.code === cc) ?? data?.find((d) => d.code === 'default')
        const list = Array.isArray(row?.emergency_numbers) ? row.emergency_numbers : []
        await cachePut('emergency-numbers', list)
        if (live) setNumbers(list)
      } catch {
        /* offline: cached list stays */
      }
    })()
    return () => {
      live = false
    }
  }, [])
  return numbers
}

