import { useState } from 'react'
import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import NetInfo from '@react-native-community/netinfo'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { enqueue, flush } from '../../lib/outbox'
import { AGES, SPECIES, dateOnly, dateTime, timeAgo } from '../../lib/format'
import { border, fonts, text, useTheme } from '../../theme'
import {
  Alert,
  AlertText,
  Button,
  Card,
  Cluster,
  Empty,
  ErrorBox,
  Icon,
  KV,
  Loading,
  Page,
  PageHeader,
  Photo,
  Section,
  Segmented,
  Skeleton,
  Stack,
  T,
  TextLink,
  Textarea,
  motion,
} from '../../ui'
import { NeedAccount } from '../community/shared'

// Mirrors app/src/features/patch/AnimalPage.jsx. Change it there first, then here.

const EVENT_LABEL = {
  seen: { label: 'Seen', icon: 'paw' },
  vaccinated: { label: 'Vaccinated', icon: 'syringe' },
  neutered: { label: 'Neutered', icon: 'heart' },
  treated: { label: 'Treated', icon: 'plus' },
  dewormed: { label: 'Dewormed', icon: 'check' },
  note: { label: 'Note', icon: 'chat' },
}

const QUICK = [
  ['seen', 'Seen today'],
  ['vaccinated', 'Vaccinated'],
  ['neutered', 'Neutered'],
  ['treated', 'Treated'],
  ['dewormed', 'Dewormed'],
]

const STATUSES = [
  { value: 'active', label: 'Around' },
  { value: 'missing', label: 'Missing' },
  { value: 'rehomed', label: 'Rehomed' },
  { value: 'deceased', label: 'Passed away' },
]

export default function AnimalPage() {
  const { ready, user, isAnonymous } = useAuth()
  if (!ready) return <Page><Loading /></Page>
  if (!user) {
    return (
      <Page>
        <NeedAccount anonymous={isAnonymous} title="Sign in to see this profile">
          Animal profiles are private to the guardian who looks after them.
        </NeedAccount>
      </Page>
    )
  }
  return <Animal />
}

function Animal() {
  const { id } = useLocalSearchParams()
  const qc = useQueryClient()
  const [note, setNote] = useState('')

  const q = useQuery({
    queryKey: ['animal', id],
    queryFn: async () => unwrap(await supabase.from('animals').select('*, patches(name)').eq('id', id).maybeSingle()),
  })
  const events = useQuery({
    queryKey: ['animal_events', id],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('animal_events')
          .select('id, kind, note, source, occurred_at')
          .eq('animal_id', id)
          .order('occurred_at', { ascending: false })
          .limit(100),
      ),
  })

  const log = useMutation({
    mutationFn: async ({ kind, text: body }) => {
      await enqueue('animal_event', { animalId: id, kind, species: q.data.species, note: body || null })
      await flush()
      const net = await NetInfo.fetch()
      return net.isConnected !== false
    },
    onSuccess: (online, { kind }) => {
      setNote('')
      motion.toast(online ? `${EVENT_LABEL[kind].label}: saved` : 'Saved on your phone. It will send when you have signal.')
      qc.invalidateQueries({ queryKey: ['animal', id] })
      qc.invalidateQueries({ queryKey: ['animal_events', id] })
      qc.invalidateQueries({ queryKey: ['patches'] })
    },
  })

  const setStatus = useMutation({
    mutationFn: async (status) => unwrap(await supabase.from('animals').update({ status }).eq('id', id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['animal', id] })
      qc.invalidateQueries({ queryKey: ['patches'] })
    },
  })

  if (q.isLoading) return <Page><Skeleton lines={6} /></Page>
  if (q.error) return <Page><ErrorBox error={q.error} retry={q.refetch} /></Page>
  const a = q.data
  if (!a) {
    return (
      <Page>
        <Empty title="We couldn’t find this animal" action={<Button to="/patch">Back to your patch</Button>}>
          It may have been removed, or it belongs to someone else’s patch.
        </Empty>
      </Page>
    )
  }

  const gone = a.status === 'deceased'
  const refresh = () => {
    q.refetch()
    events.refetch()
  }

  return (
    <Page onRefresh={refresh} refreshing={q.isRefetching || events.isRefetching}>
      <PageHeader eyebrow={a.patches?.name ? `Your patch · ${a.patches.name}` : 'Your patch'} title={a.name}>
        {[SPECIES[a.species]?.label, a.sex !== 'unknown' ? a.sex : null, AGES[a.age]].filter(Boolean).join(' · ')}
      </PageHeader>

      <Stack>
        {a.photo_path && <Photo path={a.photo_path} alt={`Photo of ${a.name}`} />}

        {gone && (
          <Alert icon="heart">
            We’re so sorry. Thank you for caring for {a.name}. Their record stays here, and the care you gave counts. Look after yourself too.
          </Alert>
        )}
        {a.status === 'missing' && (
          <Alert kind="warning" icon="search">
            <AlertText kind="warning">
              Ask neighbours and nearby feeders first. If {a.name} turns up hurt, report it so a responder can help.{' '}
              <TextLink to="/report">Make a report</TextLink>
            </AlertText>
          </Alert>
        )}

        <Card>
          <KV
            items={[
              ['Vaccinated', a.vaccinated_at ? dateOnly(a.vaccinated_at) : 'Not yet'],
              ['Neutered', a.neutered ? 'Yes' : 'Not yet'],
              ['Marks', a.marks || '—'],
              ['Last seen', a.last_seen_at ? timeAgo(a.last_seen_at) : '—'],
              a.description && ['About', <T key="about" v="bodySm">{a.description}</T>],
            ]}
          />
        </Card>

        {!gone && (
          <Card style={{ gap: 16 }}>
            <T v="h4" accessibilityRole="header">
              Quick log
            </T>
            <Cluster>
              {QUICK.map(([k, label]) => (
                <Button
                  key={k}
                  variant={k === 'seen' ? 'sun' : 'ghost'}
                  icon={EVENT_LABEL[k].icon}
                  busy={log.isPending && log.variables?.kind === k}
                  disabled={log.isPending}
                  onPress={() => log.mutate({ kind: k })}
                >
                  {label}
                </Button>
              ))}
            </Cluster>
            <Textarea
              accessibilityLabel="Add a note"
              maxLength={400}
              placeholder="Add a note (eating well, limping, new collar…)"
              value={note}
              onChangeText={setNote}
              inputStyle={{ minHeight: 80 }}
            />
            <Button
              size="sm"
              variant="ghost"
              icon="chat"
              disabled={!note.trim() || log.isPending}
              onPress={() => log.mutate({ kind: 'note', text: note.trim() })}
            >
              Save note
            </Button>
            <ErrorBox error={log.error} />
          </Card>
        )}

        <Card style={{ gap: 16 }}>
          <Segmented legend="Status" value={a.status} options={STATUSES} onChange={(v) => setStatus.mutate(v)} />
          {setStatus.isPending && (
            <T v="bodySm" muted>
              Saving…
            </T>
          )}
          <ErrorBox error={setStatus.error} />
        </Card>

        <Section title="History" first>
          {events.isLoading && <Skeleton lines={3} />}
          <ErrorBox error={events.error} retry={events.refetch} />
          {events.isSuccess && !events.data.length && <T muted>Nothing logged yet. “Seen today” is a good start.</T>}
          {events.data?.length > 0 && <Timeline events={events.data} />}
        </Section>

        <Button to="/patch" variant="ghost" icon="arrow">
          Back to your patch
        </Button>
      </Stack>
    </Page>
  )
}

/** `pm-timeline`: dots joined by a line, newest first. */
function Timeline({ events }) {
  const { c } = useTheme()
  return (
    <View>
      {events.map((e, i) => {
        const good = ['vaccinated', 'neutered', 'treated'].includes(e.kind)
        const lastOne = i === events.length - 1
        return (
          <View key={e.id} style={{ flexDirection: 'row', gap: 12, paddingBottom: 20 }}>
            {!lastOne && <View style={{ position: 'absolute', left: 15, top: 30, bottom: 0, width: 2, backgroundColor: c.outlineSoft }} />}
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: border.thin,
                borderColor: c.outline,
                backgroundColor: good ? c.status.resolved.solid : c.accentSoft,
              }}
            >
              <Icon name={EVENT_LABEL[e.kind]?.icon ?? 'paw'} size={16} color={c.text} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T>
                <T style={{ fontFamily: fonts.bodyBlack }}>{EVENT_LABEL[e.kind]?.label ?? e.kind}</T>
                {e.source === 'team' && <T muted> · by a partner team</T>}
              </T>
              {e.note && <T>{e.note}</T>}
              <T muted style={{ fontSize: text.xs, lineHeight: text.xs * 1.5 }}>
                {dateTime(e.occurred_at)}
              </T>
            </View>
          </View>
        )
      })}
    </View>
  )
}
