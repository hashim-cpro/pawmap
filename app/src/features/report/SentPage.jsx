import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { flush, getItem, onOutboxChange } from '../../lib/outbox'
import { supabase } from '../../lib/supabase'
import { REPORT_TYPES, typeLabel, whatsappUrl } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Empty, Icon, Loading, Page } from '../../ui'
import { NearestCentres } from '../bitten/FirstAid'

/**
 * "What happens next", told honestly. Every report gets a visible next step,
 * even when nobody can help yet (purpose plan §5).
 */
export default function SentPage() {
  const { id } = useParams()
  const { isAnonymous } = useAuth()
  const [item, setItem] = useState(undefined)
  const celebrated = useRef(false)

  useEffect(() => {
    const load = () => getItem(id).then((x) => setItem(x ?? null))
    load()
    flush()
    return onOutboxChange(load)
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
      <Page narrow>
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
  const receiptUrl = row ? `${window.location.origin}/r/${row.receipt_code}` : null

  return (
    <Page narrow>
      <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-5)' }}>
        <div>
          <span className="pm-caption">{meta?.label}</span>
          <h1 className="pm-h2">{queued ? 'Saved on your phone' : 'Thank you. Your report is in.'}</h1>
        </div>

        {queued && (
          <Alert icon="clock" kind={item.status === 'error' ? 'error' : undefined}>
            {item.status === 'error'
              ? `It couldn’t be sent: ${item.error}`
              : 'It will send by itself as soon as you have signal. You can close the app.'}
          </Alert>
        )}

        {!queued && (
          <Card className="pm-stack">
            <h2 className="pm-h4">What happens next</h2>
            <NextStep type={p.type} behaviour={p.behaviour} merged={Boolean(row?.merged_into)} org={org} loading={caseQ.isLoading} />
            {receiptUrl && (
              <div className="pm-cluster">
                <Button to={`/r/${row.receipt_code}`} icon="list">
                  Follow this report
                </Button>
                <a className="pm-btn pm-btn--ghost" href={whatsappUrl(shareText, receiptUrl)} target="_blank" rel="noreferrer">
                  <Icon name="chat" />
                  Share on WhatsApp
                </a>
              </div>
            )}
          </Card>
        )}

        {(p.type === 'bite' || p.type === 'rabies_suspect') && (
          <Card className="pm-stack">
            <h2 className="pm-h4">{p.type === 'bite' ? 'Get the rabies vaccine today' : 'If anyone was bitten or scratched'}</h2>
            <p className="pm-body-sm">Wash the wound with soap and running water for 15 minutes, then go to a vaccine centre today, even if the animal looks healthy.</p>
            <NearestCentres limit={3} />
          </Card>
        )}

        {isAnonymous && (
          <Card variant="flat" className="pm-stack">
            <b>Keep your reports and get updates on any phone</b>
            <p className="pm-body-sm pm-muted">Add your email. Your reports stay yours; nobody sees it.</p>
            <Button to="/signin" variant="ghost" size="sm">
              Add my email
            </Button>
          </Card>
        )}

        <div className="pm-cluster">
          <Button to="/report" variant="ghost" icon="plus">
            Report something else
          </Button>
          <Link to="/map">Back to the map</Link>
        </div>
      </div>
    </Page>
  )
}

function NextStep({ type, behaviour, merged, org, loading }) {
  if (merged) {
    return <p>Someone reported this animal too, so we merged your report with theirs. You share the credit for whatever happens next.</p>
  }
  if (type === 'cruelty') {
    return <p>Logged as evidence with a timestamp. It’s shared only with vetted legal and animal-welfare partners. Thank you for being brave.</p>
  }
  const actionable = REPORT_TYPES[type]?.family === 'urgent' || ['litter', 'dead'].includes(type) || (type === 'sighting' && behaviour === 'aggressive')
  if (!actionable) {
    return (
      <p>
        {type === 'lost_pet' || type === 'found_pet'
          ? 'Your report is on PawMap. Share the link with neighbours and local groups; that’s how most pets get home.'
          : 'Sightings help measure your area. Once someone nearby confirms it, it counts toward your area’s numbers.'}
      </p>
    )
  }
  if (loading) return <Loading />
  if (org) {
    return (
      <p>
        <b>{org.name}</b> covers this area and has been told{org.status === 'demo' ? ' (a sample team, for testing)' : ''}. You’ll get a
        message when they accept it and when there’s an outcome.
      </p>
    )
  }
  return (
    <>
      <p>
        No rescuer is active on PawMap near you yet. Your report is logged and helps show where help is needed. Here are places you can
        call:
      </p>
      <Button to="/places" size="sm" variant="ghost" icon="hospital">
        Clinics and shelters near you
      </Button>
    </>
  )
}
