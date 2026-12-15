import { useState } from 'react'
import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { webUrl } from '../../lib/config'
import { OUTCOMES, CASE_STATES, HELPED, dateTime, timeAgo, typeLabel, shareLink, familyOf, REPORT_TYPES } from '../../lib/format'
import { fonts, text, useTheme } from '../../theme'
import {
  Alert,
  Button,
  Card,
  Chip,
  Cluster,
  Empty,
  ErrorBox,
  Field,
  Icon,
  Loading,
  Page,
  Photo,
  Stack,
  SunsetButton,
  T,
  TextLink,
  Textarea,
  motion,
} from '../../ui'

// Mirrors app/src/features/receipt/ReceiptPage.jsx. Change it there first, then here.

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

/** Two-up photo grid (`pm-photo-grid` at phone width). */
function PhotoGrid({ children }) {
  const items = Array.isArray(children) ? children : [children]
  const rows = []
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2))
  return (
    <View style={{ gap: 12 }}>
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
          {row.map((child, j) => (
            <View key={j} style={{ flex: 1 }}>
              {child}
            </View>
          ))}
          {row.length === 1 && <View style={{ flex: 1 }} />}
        </View>
      ))}
    </View>
  )
}

/** One step of the receipt's timeline (`pm-timeline li`). */
function TimelineItem({ icon, tone, last, children }) {
  const { c } = useTheme()
  const dotBg = tone === 'good' ? c.status.resolved.solid : tone === 'sad' ? c.surfaceSunk : tone === 'wait' ? c.surface : c.accentSoft
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingBottom: 20 }}>
      {!last && <View style={{ position: 'absolute', left: 15, top: 30, bottom: 0, width: 2, backgroundColor: c.outlineSoft }} />}
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2,
          borderStyle: tone === 'wait' ? 'dashed' : 'solid',
          borderColor: c.outline,
          backgroundColor: dotBg,
        }}
      >
        <Icon name={icon} size={16} color={c.text} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>{children}</View>
    </View>
  )
}

/** The impact receipt: the page people screenshot and forward (engagement plan A2). */
export default function ReceiptPage() {
  const { code } = useLocalSearchParams()
  const { c } = useTheme()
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
  if (q.error) {
    return (
      <Page>
        <ErrorBox error={q.error} retry={q.refetch} />
      </Page>
    )
  }
  const d = q.data
  if (!d) {
    return (
      <Page>
        <Empty title="This report isn’t available" action={<Button to="/map">Back to the map</Button>}>
          It may have been removed.
        </Empty>
      </Page>
    )
  }

  const outcome = d.case?.outcome
  const good = outcome && HELPED.includes(outcome)
  const title = typeLabel(d.type, d.species, d.count)
  const url = webUrl(`/r/${d.code}`)
  const open = d.case && !['resolved'].includes(d.case.state)
  const responderQuote = d.thanks.find((t) => t.from_org)
  const lastEvent = d.events[d.events.length - 1]
  const share = () =>
    shareLink({
      title,
      text: good ? `Good news: ${title.toLowerCase()} ${OUTCOMES[outcome]?.toLowerCase()}.` : `${title}${d.place ? ` near ${d.place}` : ''}.`,
      url,
    })

  return (
    <Page onRefresh={q.refetch} refreshing={q.isRefetching}>
      <Stack gap={20}>
        <Card style={{ gap: 16 }}>
          <Cluster>
            <Chip status={good ? 'resolved' : familyOf(d.type)} solid icon={REPORT_TYPES[d.type]?.icon}>
              {good ? 'Helped' : d.case ? CASE_STATES[d.case.state] : 'Recorded'}
            </Chip>
            {d.case?.org?.demo && <Chip>Sample team</Chip>}
          </Cluster>
          <T v="h2" accessibilityRole="header">
            {title}
          </T>
          <T muted>
            {d.place ? `${d.place} · ` : ''}
            {dateTime(d.reported_at)}
          </T>
          {d.is_mine && <T v="note">your report ✿</T>}

          {d.photos.length > 0 && (
            <PhotoGrid>
              {d.photos.map((p) => (
                <Photo
                  key={p.path}
                  path={p.path}
                  graphic={p.graphic}
                  hideGraphic={profile?.hide_graphic ?? true}
                  onReveal={() => user && rpc('note_hard_case').catch(() => {})}
                />
              ))}
            </PhotoGrid>
          )}

          <View accessibilityRole="list" accessibilityLabel="What happened">
            {d.events.map((e, i) => {
              const tone = e.kind === 'outcome' ? (HELPED.includes(e.outcome) ? 'good' : e.outcome === 'died' ? 'sad' : undefined) : undefined
              return (
                <TimelineItem key={i} icon={ICON[e.kind] ?? 'paw'} tone={tone} last={!open && i === d.events.length - 1}>
                  <T style={{ fontFamily: fonts.bodyBlack }}>{(EVENT_TEXT[e.kind] ?? (() => e.kind))(e)}</T>
                  <T style={{ fontSize: text.xs, color: c.textMuted }}>{dateTime(e.at)}</T>
                  {e.note && e.kind !== 'thanks' && <T v="bodySm">{e.note}</T>}
                  {e.photo && <Photo path={e.photo} />}
                </TimelineItem>
              )
            })}
            {open && (
              <TimelineItem icon="clock" tone="wait" last>
                <T style={{ fontFamily: fonts.bodyBlack }}>
                  Waiting for the next step
                  <T style={{ fontSize: text.xs, color: c.textMuted, fontFamily: fonts.body }}> · updated {timeAgo(lastEvent?.at)}</T>
                </T>
              </TimelineItem>
            )}
          </View>

          {outcome === 'died' && (
            <Alert icon="heart">
              We’re sorry. Despite care, this animal didn’t survive. Your quick report meant it wasn’t alone and got care. It’s okay to take a break;
              you can’t save every animal.
            </Alert>
          )}

          {responderQuote && (
            <T style={{ fontFamily: fonts.note, fontSize: text.xl, lineHeight: text.xl * 1.25, color: c.text }}>
              “{responderQuote.message}”{' '}
              <T v="bodySm" muted>
                — {responderQuote.from_org}
              </T>
            </T>
          )}

          <Cluster>
            <SunsetButton icon="chat" onPress={share}>
              Share this story
            </SunsetButton>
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
          </Cluster>
        </Card>

        {d.is_mine && d.case?.state && ['accepted', 'resolved'].includes(d.case.state) && d.report_id && (
          <Card style={{ gap: 16 }}>
            <T v="h4" accessibilityRole="header">
              Say thank you
            </T>
            <Field label="A short note to the responder">
              <Textarea maxLength={280} value={msg} onChangeText={setMsg} placeholder="Thank you for helping so quickly!" />
            </Field>
            <ErrorBox error={thank.error} />
            <Button onPress={() => thank.mutate()} busy={thank.isPending} disabled={!msg.trim()} icon="heart">
              Send thanks
            </Button>
          </Card>
        )}

        {!user && (
          <T v="bodySm" muted>
            Saw an animal that needs help? <TextLink to="/report">Report it in 20 seconds</TextLink>, no sign-up needed.
          </T>
        )}
      </Stack>
    </Page>
  )
}
