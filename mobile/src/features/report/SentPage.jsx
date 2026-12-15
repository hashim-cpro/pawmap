import { useEffect, useRef, useState } from 'react'
import { Linking } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { flush, getItem, onOutboxChange } from '../../lib/outbox'
import { supabase } from '../../lib/supabase'
import { webUrl } from '../../lib/config'
import { REPORT_TYPES, typeLabel, whatsappUrl } from '../../lib/format'
import { fonts } from '../../theme'
import { Alert, Button, Card, Cluster, Empty, Loading, Page, Stack, T, TextLink, motion } from '../../ui'
import { NearestCentres } from '../bitten/FirstAid'

// Mirrors app/src/features/report/SentPage.jsx. Change it there first, then here.

/**
 * "What happens next", told honestly. Every report gets a visible next step,
 * even when nobody can help yet (purpose plan §5).
 */
export default function SentPage() {
  const { id } = useLocalSearchParams()
  const { isAnonymous } = useAuth()
  const [item, setItem] = useState(undefined)
  const celebrated = useRef(false)

  useEffect(() => {
    let live = true
    const load = () => getItem(id).then((x) => live && setItem(x ?? null))
    load()
    flush()
    const off = onOutboxChange(load)
    return () => {
      live = false
      off()
    }
  }, [id])

  const row = item?.result
  const rootId = row ? row.merged_into || row.id : null
  const caseQ = useQuery({
    queryKey: ['sent-case', rootId],
    enabled: Boolean(rootId),
    queryFn: async () => {
      const { data } = await supabase.from('cases').select('state, org_id, orgs(name, status)').eq('report_id', rootId).maybeSingle()
      return data
    },
  })

  useEffect(() => {
    if (item?.status === 'sent' && !celebrated.current) {
      celebrated.current = true
      motion.celebrate('Reported!')
    }
  }, [item?.status])

  if (item === undefined) return <Loading />
  if (item === null) {
    return (
      <Page>
        <Empty title="Report not found on this phone" action={<Button to="/me">See my reports</Button>}>
          It may have been sent from another device.
        </Empty>
      </Page>
    )
  }

  const p = item.payload
  const meta = REPORT_TYPES[p.type]
  const queued = item.status !== 'sent'
  const org = caseQ.data?.orgs
  const shareText = `${typeLabel(p.type, p.species, p.count)}${p.placeLabel ? ` near ${p.placeLabel}` : ''}. Reported on PawMap.`
  const receiptUrl = row ? webUrl(`/r/${row.receipt_code}`) : null

  return (
    <Page>
      <Stack gap={20}>
        <Stack gap={4}>
          <T v="caption">{meta?.label}</T>
          <T v="h2" accessibilityRole="header">
            {queued ? 'Saved on your phone' : 'Thank you. Your report is in.'}
          </T>
        </Stack>

        {queued && (
          <Alert icon="clock" kind={item.status === 'error' ? 'error' : undefined}>
            {item.status === 'error' ? `It couldn’t be sent: ${item.error}` : 'It will send by itself as soon as you have signal. You can close the app.'}
          </Alert>
        )}

        {!queued && (
          <Card style={{ gap: 16 }}>
            <T v="h4" accessibilityRole="header">
              What happens next
            </T>
            <NextStep type={p.type} behaviour={p.behaviour} merged={Boolean(row?.merged_into)} org={org} loading={caseQ.isLoading} />
            {receiptUrl && (
              <Cluster>
                <Button to={`/r/${row.receipt_code}`} icon="list">
                  Follow this report
                </Button>
                <Button variant="ghost" icon="chat" onPress={() => Linking.openURL(whatsappUrl(shareText, receiptUrl))}>
                  Share on WhatsApp
                </Button>
              </Cluster>
            )}
          </Card>
        )}

        {(p.type === 'bite' || p.type === 'rabies_suspect') && (
          <Card style={{ gap: 16 }}>
            <T v="h4" accessibilityRole="header">
              {p.type === 'bite' ? 'Get the rabies vaccine today' : 'If anyone was bitten or scratched'}
            </T>
            <T v="bodySm">
              Wash the wound with soap and running water for 15 minutes, then go to a vaccine centre today, even if the animal looks healthy.
            </T>
            <NearestCentres limit={3} />
          </Card>
        )}

        {isAnonymous && (
          <Card variant="flat" style={{ gap: 16 }}>
            <T style={{ fontFamily: fonts.bodyBlack }}>Keep your reports and get updates on any phone</T>
            <T v="bodySm" muted>
              Add your email. Your reports stay yours; nobody sees it.
            </T>
            <Button to="/signin" variant="ghost" size="sm">
              Add my email
            </Button>
          </Card>
        )}

        <Cluster>
          <Button to="/report" variant="ghost" icon="plus">
            Report something else
          </Button>
          <TextLink to="/map">Back to the map</TextLink>
        </Cluster>
      </Stack>
    </Page>
  )
}

function NextStep({ type, behaviour, merged, org, loading }) {
  if (merged) {
    return <T>Someone reported this animal too, so we merged your report with theirs. You share the credit for whatever happens next.</T>
  }
  if (type === 'cruelty') {
    return <T>Logged as evidence with a timestamp. It’s shared only with vetted legal and animal-welfare partners. Thank you for being brave.</T>
  }
  const actionable = REPORT_TYPES[type]?.family === 'urgent' || ['litter', 'dead'].includes(type) || (type === 'sighting' && behaviour === 'aggressive')
  if (!actionable) {
    return (
      <T>
        {type === 'lost_pet' || type === 'found_pet'
          ? 'Your report is on PawMap. Share the link with neighbours and local groups; that’s how most pets get home.'
          : 'Sightings help measure your area. Once someone nearby confirms it, it counts toward your area’s numbers.'}
      </T>
    )
  }
  if (loading) return <Loading />
  if (org) {
    return (
      <T>
        <T style={{ fontFamily: fonts.bodyBlack }}>{org.name}</T> covers this area and has been told{org.status === 'demo' ? ' (a sample team, for testing)' : ''}.
        You’ll get a message when they accept it and when there’s an outcome.
      </T>
    )
  }
  return (
    <>
      <T>
        No rescuer is active on PawMap near you yet. Your report is logged and helps show where help is needed. Here are places you can call:
      </T>
      <Button to="/places" size="sm" variant="ghost" icon="hospital">
        Clinics and shelters near you
      </Button>
    </>
  )
}
