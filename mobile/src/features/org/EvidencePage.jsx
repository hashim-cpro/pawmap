// Mirrors app/src/features/org/EvidencePage.jsx. Change it there first, then here.
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { fromGeo } from '../../lib/geo'
import { CASE_STATES, dateTime, downloadCsv, OUTCOMES, SPECIES } from '../../lib/format'
import { fonts } from '../../theme'
import { Alert, AlertText, Button, Card, Chip, Empty, ErrorBox, KV, Photo, Skeleton, T } from '../../ui'
import PinsMap from './PinsMap'
import { B, Mono, PhotoCell, PhotoGrid, Quote, Table } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { friendly, slug, useOrg } from './shared'

const EVENT_LABEL = {
  reported: 'Reported',
  confirmed: 'Confirmed by another person',
  merged: 'Merged',
  routed: 'Routed to a team',
  accepted: 'Accepted',
  declined: 'Passed on',
  forwarded: 'Forwarded',
  escalated: 'Escalated',
  no_responder: 'No responder',
  update: 'Update',
  outcome: 'Outcome',
  thanks: 'Thanks sent',
  follow_up: 'Follow-up',
}

const utc = (iso) => new Date(iso).toISOString().replace('T', ' ').slice(0, 19)

export default function EvidencePage() {
  const { org } = useOrg()
  const [openId, setOpenId] = useState(null)
  const [csvError, setCsvError] = useState(null)

  const q = useQuery({
    queryKey: ['evidence', org.id],
    enabled: org.legal_partner,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('reports')
          .select(
            'id, receipt_code, species, count, note, place_label, country_code, location, accuracy_m, observed_at, created_at, status, report_media(id, path, graphic, created_at), cases(id, state, outcome, outcome_note, accepted_at, resolved_at)',
          )
          .eq('type', 'cruelty')
          .neq('status', 'merged')
          .order('observed_at', { ascending: false })
          .limit(500),
      ),
  })
  const rows = useMemo(() => q.data ?? [], [q.data])
  const points = useMemo(
    () =>
      rows
        .map((r) => ({ r, p: fromGeo(r.location) }))
        .filter((x) => x.p)
        .map(({ r, p }) => ({
          id: r.id,
          ...p,
          family: 'evidence',
          icon: 'shield',
          label: `Cruelty report, ${dateTime(r.observed_at)}`,
          onClick: () => setOpenId(r.id),
        })),
    [rows],
  )

  const exportCsv = async () => {
    setCsvError(null)
    try {
      await downloadCsv(
        `pawmap-${slug(org.name)}-evidence-${new Date().toISOString().slice(0, 10)}.csv`,
        rows.map((r) => {
          const p = fromGeo(r.location)
          const c = Array.isArray(r.cases) ? r.cases[0] : r.cases
          return {
            reference: r.receipt_code,
            observed_at_utc: r.observed_at,
            reported_at_utc: r.created_at,
            latitude: p?.lat?.toFixed(6),
            longitude: p?.lng?.toFixed(6),
            accuracy_m: r.accuracy_m ?? '',
            place: r.place_label ?? '',
            country: r.country_code ?? '',
            species: SPECIES[r.species]?.label ?? r.species,
            count: r.count,
            description: r.note ?? '',
            photos: r.report_media?.length ?? 0,
            case_state: c ? (CASE_STATES[c.state] ?? c.state) : 'No case',
            outcome: c?.outcome ? OUTCOMES[c.outcome] : '',
            outcome_note: c?.outcome_note ?? '',
          }
        }),
      )
    } catch (e) {
      setCsvError(friendly(e))
    }
  }

  if (!org.legal_partner) {
    return (
      <OrgPage>
        <Empty title="The evidence locker is for legal partners" icon="shield">
          PawMap admins can mark an organisation as a legal partner once a data-sharing agreement is signed.
        </Empty>
      </OrgPage>
    )
  }

  return (
    <OrgPage onRefresh={q.refetch}>
      <View style={{ gap: 24 }}>
        <Alert kind="warning" icon="shield" style={{ borderStyle: 'dashed' }}>
          <AlertText kind="warning">
            <B>This is evidence.</B> Cruelty, poisoning and culling reports in your coverage, with exact times, coordinates and
            photos. Handle it only under your data-sharing agreement: keep it confidential, use it for legal action and animal
            protection only, and never share reporters’ details (PawMap never gives them out). Times are recorded by the server.
          </AlertText>
        </Alert>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <T muted>
            {rows.length} report{rows.length === 1 ? '' : 's'}
          </T>
          <Button icon="arrow" disabled={!rows.length} onPress={exportCsv}>
            Export CSV
          </Button>
        </View>
        <ErrorBox error={csvError} />

        {q.isLoading && <Skeleton lines={4} />}
        <ErrorBox error={friendly(q.error)} retry={q.refetch} />

        {q.isSuccess && rows.length === 0 && (
          <Empty title="No cruelty reports in your coverage" icon="shield" sleepy={false}>
            When someone reports cruelty, poisoning or culling inside your coverage area, it is logged here with a timestamp.
          </Empty>
        )}

        {points.length > 0 && <PinsMap points={points} label="Cruelty reports on the map" />}

        {rows.length > 0 && (
          <View style={{ gap: 12 }}>
            {rows.map((r) => (
              <EvidenceItem key={r.id} r={r} open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)} />
            ))}
          </View>
        )}
      </View>
    </OrgPage>
  )
}

function EvidenceItem({ r, open, onToggle }) {
  const p = fromGeo(r.location)
  const c = Array.isArray(r.cases) ? r.cases[0] : r.cases
  const events = useQuery({
    queryKey: ['evidence-events', r.id],
    enabled: open,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('case_events')
          .select('id, kind, note, photo_path, created_at, data')
          .eq('report_id', r.id)
          .order('created_at', { ascending: true }),
      ),
  })
  return (
    <Card style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <T style={{ fontFamily: fonts.bodyBlack }}>{dateTime(r.observed_at)}</T>
          <T v="caption">
            {r.place_label || 'Place not named'} · {SPECIES[r.species]?.label ?? r.species}
            {r.count > 1 ? ` × ${r.count}` : ''}
          </T>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip status="evidence" icon="shield">
            Evidence
          </Chip>
          {c && <Chip status={c.state === 'resolved' ? 'resolved' : undefined}>{CASE_STATES[c.state] ?? c.state}</Chip>}
        </View>
      </View>
      <KV
        items={[
          ['Reference', <Mono key="ref">{r.receipt_code}</Mono>],
          ['Seen (exact)', `${utc(r.observed_at)} UTC`],
          ['Logged (exact)', `${utc(r.created_at)} UTC`],
          [
            'Coordinates',
            <Mono key="xy">
              {p ? `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}` : '—'}
              {r.accuracy_m ? ` (±${r.accuracy_m} m)` : ''}
            </Mono>,
          ],
          c?.outcome && ['Outcome', `${OUTCOMES[c.outcome]}${c.outcome_note ? `: ${c.outcome_note}` : ''}`],
        ]}
      />
      {r.note && <Quote>“{r.note}”</Quote>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Button size="sm" variant="ghost" onPress={onToggle} accessibilityState={{ expanded: open }}>
          {open ? 'Hide photos and history' : `Show photos (${r.report_media?.length ?? 0}) and history`}
        </Button>
        {c && (
          <Button size="sm" variant="ghost" to={`/org/cases/${c.id}`}>
            Open case
          </Button>
        )}
      </View>
      {open && (
        <>
          {r.report_media?.length > 0 && (
            <PhotoGrid>
              {r.report_media.map((m) => (
                <PhotoCell key={m.id}>
                  <Photo path={m.path} graphic onReveal={() => rpc('note_hard_case').catch(() => {})} alt="Evidence photo" />
                </PhotoCell>
              ))}
            </PhotoGrid>
          )}
          {events.isLoading && <Skeleton lines={2} />}
          <ErrorBox error={friendly(events.error)} />
          {events.data && (
            <Table
              cols={[
                { label: 'Time (UTC)', width: 170, mono: true },
                { label: 'Event', width: 170 },
                { label: 'Note', width: 220, grow: true },
              ]}
              rows={events.data.map((e) => [
                utc(e.created_at),
                e.kind === 'outcome' && e.data?.outcome ? `Outcome: ${OUTCOMES[e.data.outcome]}` : (EVENT_LABEL[e.kind] ?? e.kind),
                `${e.note ?? ''}${e.photo_path ? ' (photo attached)' : ''}`,
              ])}
            />
          )}
        </>
      )}
    </Card>
  )
}
