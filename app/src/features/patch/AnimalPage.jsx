import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { enqueue, flush } from '../../lib/outbox'
import { AGES, SPECIES, dateOnly, dateTime, timeAgo } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Empty, ErrorBox, Icon, Loading, Page, PageHeader, Photo, Segmented, Skeleton, Textarea } from '../../ui'
import { NeedAccount } from '../community/shared'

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
  if (!ready) return <Page narrow><Loading /></Page>
  if (!user) {
    return (
      <Page narrow>
        <NeedAccount anonymous={isAnonymous} title="Sign in to see this profile">
          Animal profiles are private to the guardian who looks after them.
        </NeedAccount>
      </Page>
    )
  }
  return <Animal />
}

function Animal() {
  const { id } = useParams()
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
    mutationFn: async ({ kind, text }) => {
      await enqueue('animal_event', { animalId: id, kind, species: q.data.species, note: text || null })
      await flush()
    },
    onSuccess: (_d, { kind }) => {
      setNote('')
      motion.toast(navigator.onLine ? `${EVENT_LABEL[kind].label}: saved` : 'Saved on your phone. It will send when you have signal.')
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

  if (q.isLoading) return <Page narrow><Skeleton lines={6} /></Page>
  if (q.error) return <Page narrow><ErrorBox error={q.error} retry={q.refetch} /></Page>
  const a = q.data
  if (!a) {
    return (
      <Page narrow>
        <Empty title="We couldn’t find this animal" action={<Button to="/patch">Back to your patch</Button>}>
          It may have been removed, or it belongs to someone else’s patch.
        </Empty>
      </Page>
    )
  }

  const gone = a.status === 'deceased'

  return (
    <Page narrow>
      <PageHeader eyebrow={a.patches?.name ? `Your patch · ${a.patches.name}` : 'Your patch'} title={a.name}>
        {[SPECIES[a.species]?.label, a.sex !== 'unknown' ? a.sex : null, AGES[a.age]].filter(Boolean).join(' · ')}
      </PageHeader>

      <div className="pm-stack">
        {a.photo_path && <Photo path={a.photo_path} alt={`Photo of ${a.name}`} />}

        {gone && (
          <Alert icon="heart">
            We’re so sorry. Thank you for caring for {a.name}. Their record stays here, and the care you gave counts. Look after yourself too.
          </Alert>
        )}
        {a.status === 'missing' && (
          <Alert kind="warning" icon="search">
            Ask neighbours and nearby feeders first. If {a.name} turns up hurt, report it so a responder can help.{' '}
            <Link to="/report">Make a report</Link>
          </Alert>
        )}

        <Card>
          <dl className="pm-kv">
            <dt>Vaccinated</dt>
            <dd>{a.vaccinated_at ? dateOnly(a.vaccinated_at) : 'Not yet'}</dd>
            <dt>Neutered</dt>
            <dd>{a.neutered ? 'Yes' : 'Not yet'}</dd>
            <dt>Marks</dt>
            <dd>{a.marks || '—'}</dd>
            <dt>Last seen</dt>
            <dd>{a.last_seen_at ? timeAgo(a.last_seen_at) : '—'}</dd>
            {a.description && (
              <>
                <dt>About</dt>
                <dd style={{ fontWeight: 'normal' }}>{a.description}</dd>
              </>
            )}
          </dl>
        </Card>

        {!gone && (
          <Card className="pm-stack">
            <h2 className="pm-h4">Quick log</h2>
            <div className="pm-cluster">
              {QUICK.map(([k, label]) => (
                <Button key={k} variant={k === 'seen' ? 'sun' : 'ghost'} icon={EVENT_LABEL[k].icon} busy={log.isPending && log.variables?.kind === k}
                  disabled={log.isPending} onClick={() => log.mutate({ kind: k })}>
                  {label}
                </Button>
              ))}
            </div>
            <Textarea aria-label="Add a note" rows={2} maxLength={400} placeholder="Add a note (eating well, limping, new collar…)" value={note}
              onChange={(e) => setNote(e.target.value)} />
            <div>
              <Button size="sm" variant="ghost" icon="chat" disabled={!note.trim() || log.isPending} onClick={() => log.mutate({ kind: 'note', text: note.trim() })}>
                Save note
              </Button>
            </div>
            <ErrorBox error={log.error} />
          </Card>
        )}

        <Card className="pm-stack">
          <Segmented legend="Status" name="animal-status" value={a.status} options={STATUSES} onChange={(v) => setStatus.mutate(v)} />
          {setStatus.isPending && <p className="pm-body-sm pm-muted">Saving…</p>}
          <ErrorBox error={setStatus.error} />
        </Card>

        <section className="pm-section">
          <h2 className="pm-h3 pm-section__title">History</h2>
          {events.isLoading && <Skeleton lines={3} />}
          <ErrorBox error={events.error} retry={events.refetch} />
          {events.isSuccess && !events.data.length && <p className="pm-muted">Nothing logged yet. “Seen today” is a good start.</p>}
          {events.data?.length > 0 && (
            <ul className="pm-timeline">
              {events.data.map((e) => (
                <li key={e.id} data-tone={['vaccinated', 'neutered', 'treated'].includes(e.kind) ? 'good' : undefined}>
                  <span className="pm-timeline__dot">
                    <Icon name={EVENT_LABEL[e.kind]?.icon ?? 'paw'} />
                  </span>
                  <div>
                    <b>{EVENT_LABEL[e.kind]?.label ?? e.kind}</b>
                    {e.source === 'team' && <span className="pm-muted"> · by a partner team</span>}
                    {e.note && <p>{e.note}</p>}
                    <div className="pm-timeline__when">{dateTime(e.occurred_at)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Button to="/patch" variant="ghost" icon="arrow">
          Back to your patch
        </Button>
      </div>
    </Page>
  )
}
