import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { getPosition, useGeolocation } from '../../lib/geo'
import { db, enqueue, flush, onOutboxChange } from '../../lib/outbox'
import { SPECIES } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Empty, ErrorBox, Field, Icon, Input, Segmented, Stat } from '../../ui'
import { friendly, useOrgRole } from './shared'

const KINDS = [
  { k: 'vaccinated', label: 'Vaccinated', icon: 'syringe' },
  { k: 'neutered', label: 'Neutered', icon: 'heart' },
  { k: 'treated', label: 'Treated', icon: 'plus' },
]

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

/** Items for this org still waiting in the offline outbox. */
function useQueued(orgId) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const refresh = () =>
      db.outbox
        .where('status')
        .anyOf('queued', 'failed', 'sending')
        .filter((i) => i.kind === 'animal_event' && i.payload?.orgId === orgId)
        .count()
        .then(setN)
        .catch(() => {})
    refresh()
    return onOutboxChange(refresh)
  }, [orgId])
  return n
}

export default function TeamLogPage() {
  const { org } = useOutletContext()
  const { canLog, userId } = useOrgRole(org.id)
  const { pos, error: geoError, loading: locating, locate } = useGeolocation({ auto: true })
  const [species, setSpecies] = useState('dog')
  const [count, setCount] = useState(1)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(null)
  const qc = useQueryClient()
  const queued = useQueued(org.id)
  const active = org.status === 'verified' || org.status === 'demo'

  const today = useQuery({
    queryKey: ['team-log-today', org.id, userId],
    enabled: Boolean(userId) && active,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('animal_events')
          .select('kind, species')
          .eq('org_id', org.id)
          .eq('recorded_by', userId)
          .gte('occurred_at', startOfToday().toISOString()),
      ),
  })

  useEffect(
    () =>
      onOutboxChange(() => {
        qc.invalidateQueries({ queryKey: ['team-log-today', org.id] })
      }),
    [qc, org.id],
  )

  const tally = (k) => (today.data ?? []).filter((e) => e.kind === k).length

  const log = useCallback(
    async (kind) => {
      setBusy(kind)
      try {
        let p = pos
        try {
          p = await getPosition({ timeout: 6000 })
        } catch {
          /* keep the last fix */
        }
        const n = Math.max(1, Math.min(50, Number(count) || 1))
        for (let i = 0; i < n; i++) {
          await enqueue('animal_event', {
            orgId: org.id,
            kind,
            species,
            lng: p?.lng,
            lat: p?.lat,
            note: note.trim() || null,
            source: 'team',
          })
        }
        // Items queued while a send was running go out on the next pass.
        flush().then(() => flush())
        const label = KINDS.find((x) => x.k === kind).label.toLowerCase()
        motion.toast(
          `${n} ${SPECIES[species].label.toLowerCase()}${n > 1 ? 's' : ''} ${label}${navigator.onLine ? '' : '. Saved, will send when there’s signal'}.`,
        )
        setCount(1)
        setNote('')
      } finally {
        setBusy(null)
      }
    },
    [pos, count, org.id, species, note],
  )

  if (!active) return <Empty title="The team log opens once you’re vetted" icon="clock" />
  if (!canLog) {
    return (
      <Empty title="The team log is for field teams" icon="users">
        Ask an admin of {org.name} to give you the field team, responder or admin role.
      </Empty>
    )
  }

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
      <Card className="pm-stack">
        <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
          <span>
            <Icon name="locate" />{' '}
            {pos
              ? `Location ready${pos.accuracy ? ` (about ${pos.accuracy} m)` : ''}`
              : locating
                ? 'Finding your location…'
                : 'No location yet'}
          </span>
          <Button size="sm" variant="ghost" icon="locate" busy={locating} onClick={locate}>
            Update location
          </Button>
        </div>
        {geoError && !pos && (
          <Alert kind="warning" icon="locate">
            {geoError} Logs without a location still count for your team, but not toward an area’s coverage.
          </Alert>
        )}
        <p className="pm-caption pm-muted">Works offline. Each log is saved on this phone and sent when there’s signal.</p>
      </Card>

      <Segmented
        legend="Animal"
        name="log-species"
        value={species}
        onChange={setSpecies}
        options={Object.entries(SPECIES).map(([value, s]) => ({ value, label: s.label }))}
      />

      <div className="pm-cluster" style={{ alignItems: 'end' }}>
        <div>
          <span className="pm-label" id="count-label">
            How many?
          </span>
          <div className="pm-stepper" role="group" aria-labelledby="count-label">
            <Button iconOnly variant="ghost" aria-label="One fewer" onClick={() => setCount((c) => Math.max(1, c - 1))}>
              −
            </Button>
            <output aria-live="polite">{count}</output>
            <Button iconOnly variant="ghost" aria-label="One more" onClick={() => setCount((c) => Math.min(50, c + 1))}>
              +
            </Button>
          </div>
        </div>
        <div className="pm-cluster" style={{ '--pm-cluster-gap': '6px' }}>
          {[5, 10].map((n) => (
            <Button key={n} size="sm" variant="ghost" onClick={() => setCount(n)}>
              {n}
            </Button>
          ))}
        </div>
      </div>

      <div className="pm-log-grid">
        {KINDS.map((k) => (
          <button key={k.k} type="button" className="pm-log-btn" data-k={k.k} disabled={Boolean(busy)} onClick={() => log(k.k)}>
            <Icon name={k.icon} />
            {k.label}
            <small>{busy === k.k ? 'Saving…' : `Log ${count}`}</small>
          </button>
        ))}
      </div>

      <Field label="Note" optional htmlFor="log-note" help="For example the vaccine batch, or “brown female, ear-notched”.">
        <Input id="log-note" maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>

      <section>
        <h2 className="pm-h4 pm-section__title">Your tally today</h2>
        <ErrorBox error={friendly(today.error)} retry={today.refetch} />
        <div className="pm-stats">
          {KINDS.map((k) => (
            <Stat key={k.k} icon={k.icon} value={today.isLoading ? '…' : tally(k.k)} label={k.label} />
          ))}
        </div>
        {queued > 0 && (
          <p className="pm-caption pm-muted" style={{ marginTop: 8 }}>
            {queued} more waiting to send.
          </p>
        )}
      </section>
    </div>
  )
}
