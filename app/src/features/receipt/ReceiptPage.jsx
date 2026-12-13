import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { OUTCOMES, CASE_STATES, HELPED, dateTime, timeAgo, typeLabel, whatsappUrl, familyOf, REPORT_TYPES } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Chip, Empty, ErrorBox, Field, Icon, Loading, Page, Photo, Textarea } from '../../ui'

const EVENT_TEXT = {
  reported: () => 'Reported',
  confirmed: (e) => (e.count ? `${e.count} ${Number(e.count) === 1 ? 'person' : 'people'} confirmed it` : 'Confirmed by someone nearby'),
  merged: () => 'Merged with an earlier report of the same animal. You share the credit.',
  routed: (e) => `Sent to ${e.org ?? 'a responder'}`,
  accepted: (e) => `${e.org ?? 'A responder'} accepted the case`,
  forwarded: (e) => `Passed to ${e.org ?? 'another team'}`,
  escalated: () => 'Still open, so it was passed to more responders',
  no_responder: () => 'No rescuer active nearby yet. The report counts toward the case for one.',
  update: (e) => `Update from ${e.org ?? 'the responder'}`,
  outcome: (e) => OUTCOMES[e.outcome] ?? 'Outcome recorded',
  thanks: (e) => `${e.org ?? 'Someone'} said thank you`,
  follow_up: () => 'Follow-up',
}

const ICON = { reported: 'paw', confirmed: 'check', accepted: 'heart', outcome: 'star', thanks: 'heart', no_responder: 'clock', escalated: 'arrow', forwarded: 'arrow', routed: 'arrow', merged: 'users', update: 'chat' }

/** The impact receipt: the page people screenshot and forward (engagement plan A2). */
export default function ReceiptPage() {
  const { code } = useParams()
  const { user, profile } = useAuth()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['receipt', code, user?.id], queryFn: () => rpc('get_receipt', { code }) })
  const [msg, setMsg] = useState('')
  const thank = useMutation({
    mutationFn: () => rpc('send_thanks', { rid: q.data.report_id, msg }),
    onSuccess: () => {
      setMsg('')
      motion.toast('Thank you sent')
      qc.invalidateQueries({ queryKey: ['receipt', code] })
    },
  })

  if (q.isLoading) return <Loading />
  if (q.error) return <Page narrow><ErrorBox error={q.error} retry={q.refetch} /></Page>
  const d = q.data
  if (!d) {
    return (
      <Page narrow>
        <Empty title="This report isn’t available" action={<Button to="/map">Back to the map</Button>}>
          It may have been removed.
        </Empty>
      </Page>
    )
  }

  const outcome = d.case?.outcome
  const good = outcome && HELPED.includes(outcome)
  const title = typeLabel(d.type, d.species, d.count)
  const url = `${window.location.origin}/r/${d.code}`
  const open = d.case && !['resolved'].includes(d.case.state)
  const responderQuote = d.thanks.find((t) => t.from_org)

  return (
    <Page narrow className="pm-receipt">
      <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-5)' }}>
        <Card className="pm-stack">
          <div className="pm-cluster">
            <Chip status={good ? 'resolved' : familyOf(d.type)} solid icon={REPORT_TYPES[d.type]?.icon}>
              {good ? 'Helped' : d.case ? CASE_STATES[d.case.state] : 'Recorded'}
            </Chip>
            {d.case?.org?.demo && <Chip>Sample team</Chip>}
          </div>
          <h1 className="pm-h2">{title}</h1>
          <p className="pm-muted">
            {d.place ? `${d.place} · ` : ''}
            {dateTime(d.reported_at)}
          </p>
          {d.is_mine && <p className="pm-note">your report ✿</p>}

          {d.photos.length > 0 && (
            <div className="pm-photo-grid">
              {d.photos.map((p) => (
                <Photo key={p.path} path={p.path} graphic={p.graphic} hideGraphic={profile?.hide_graphic ?? true} onReveal={() => user && rpc('note_hard_case').catch(() => {})} />
              ))}
            </div>
          )}

          <ol className="pm-timeline" aria-label="What happened">
            {d.events.map((e, i) => {
              const tone = e.kind === 'outcome' ? (HELPED.includes(e.outcome) ? 'good' : e.outcome === 'died' ? 'sad' : undefined) : undefined
              return (
                <li key={i} data-tone={tone}>
                  <span className="pm-timeline__dot">
                    <Icon name={ICON[e.kind] ?? 'paw'} />
                  </span>
                  <div className="pm-stack" style={{ '--pm-stack-gap': '4px' }}>
                    <b>{(EVENT_TEXT[e.kind] ?? (() => e.kind))(e)}</b>
                    <span className="pm-timeline__when">{dateTime(e.at)}</span>
                    {e.note && e.kind !== 'thanks' && <p className="pm-body-sm">{e.note}</p>}
                    {e.photo && <Photo path={e.photo} />}
                  </div>
                </li>
              )
            })}
            {open && (
              <li data-tone="wait">
                <span className="pm-timeline__dot">
                  <Icon name="clock" />
                </span>
                <div>
                  <b>Waiting for the next step</b>
                  <span className="pm-timeline__when"> · updated {timeAgo(d.events.at(-1)?.at)}</span>
                </div>
              </li>
            )}
          </ol>

          {outcome === 'died' && (
            <Alert icon="heart">
              We’re sorry. Despite care, this animal didn’t survive. Your quick report meant it wasn’t alone and got care. It’s okay to take a
              break; you can’t save every animal.
            </Alert>
          )}

          {responderQuote && (
            <blockquote className="pm-quote">
              “{responderQuote.message}” <span className="pm-body-sm pm-muted">— {responderQuote.from_org}</span>
            </blockquote>
          )}

          <div className="pm-cluster">
            <a className="pm-btn pm-btn--sunset" href={whatsappUrl(good ? `Good news: ${title.toLowerCase()} ${OUTCOMES[outcome]?.toLowerCase()}.` : `${title}${d.place ? ` near ${d.place}` : ''}.`, url)} target="_blank" rel="noreferrer">
              <Icon name="chat" />
              Share this story
            </a>
            {d.area_id && (
              <Button variant="ghost" to={`/area/${d.area_id}`}>
                See this area
              </Button>
            )}
            {d.case?.can_manage && d.case?.id && (
              <Button variant="teal" to={`/org/cases/${d.case.id}`}>
                Manage case
              </Button>
            )}
          </div>
        </Card>

        {d.is_mine && d.case?.state && ['accepted', 'resolved'].includes(d.case.state) && d.report_id && (
          <Card className="pm-stack">
            <h2 className="pm-h4">Say thank you</h2>
            <Field label="A short note to the responder" htmlFor="thanks">
              <Textarea id="thanks" maxLength={280} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Thank you for helping so quickly!" />
            </Field>
            <ErrorBox error={thank.error} />
            <Button onClick={() => thank.mutate()} busy={thank.isPending} disabled={!msg.trim()} icon="heart">
              Send thanks
            </Button>
          </Card>
        )}

        {!user && (
          <p className="pm-body-sm pm-muted">
            Saw an animal that needs help? <Link to="/report">Report it in 20 seconds</Link>, no sign-up needed.
          </p>
        )}
      </div>
    </Page>
  )
}
