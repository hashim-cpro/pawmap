import { useEffect, useState } from 'react'
import { Linking } from 'react-native'
import { supabase } from '../../lib/supabase'
import { cacheGet, cachePut } from '../../lib/outbox'
import { reverseGeocode, lastPosition } from '../../lib/geo'
import { Button, Card, Page, PageHeader, Stack, T } from '../../ui'
import { FirstAidSteps, NearestCentres } from './FirstAid'

// Mirrors app/src/features/bitten/BittenPage.jsx. Change it there first, then here.

/** "Bitten? What to do now." No login, works offline. */
export default function BittenPage() {
  const numbers = useEmergencyNumbers()
  return (
    <Page>
      <PageHeader eyebrow="First aid" title="Bitten or scratched? Do this now">
        These steps work anywhere in the world, with or without signal.
      </PageHeader>
      <Stack gap={24}>
        <FirstAidSteps />

        <Stack>
          <T v="h3" accessibilityRole="header">
            Nearest rabies vaccine centres
          </T>
          <NearestCentres />
        </Stack>

        {numbers.length > 0 && (
          <Card style={{ gap: 16 }}>
            <T v="h4" accessibilityRole="header">
              Emergency numbers here
            </T>
            {numbers.map((n) => (
              <Button key={n.number} variant="ghost" block onPress={() => Linking.openURL(`tel:${n.number}`)}>
                {`${n.label}: ${n.number}`}
              </Button>
            ))}
          </Card>
        )}

        <Card style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            Then report the animal
          </T>
          <T v="bodySm">So it can be found, vaccinated and checked. PawMap only records that a bite happened here, never your medical details.</T>
          <Button to="/report?type=bite" variant="sunset" icon="paw">
            Report the dog
          </Button>
        </Card>

        <Card variant="flat" style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            Is this dog vaccinated?
          </T>
          <T v="bodySm">
            A small notch cut in the tip of an ear, or a coloured collar from a vaccination team, usually means it’s vaccinated and neutered. You
            still need the vaccine after a bite.
          </T>
          <Button to="/learn/marks" variant="ghost" size="sm">
            How to read the marks
          </Button>
        </Card>
      </Stack>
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
