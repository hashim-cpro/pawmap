// Mirrors app/src/features/org/CasesPage.jsx. Change it there first, then here.
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { fromGeo } from '../../lib/geo'
import { familyOf, OUTCOMES, REPORT_TYPES, timeAgo, typeLabel } from '../../lib/format'
import { border, fonts, palette, radius, useTheme } from '../../theme'
import { Alert, Button, Chip, Empty, ErrorBox, Icon, Segmented, Sheet, Skeleton, T, Textarea, motion } from '../../ui'
import PinsMap from './PinsMap'
import { CaseStateChip } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { ACTIONABLE_STATES, friendly, OPEN_STATES, useOrg, useOrgRole } from './shared'

const FILTERS = [
  { value: 'open', label: 'Open' },
  { value: 'mine', label: 'Mine' },
  { value: 'resolved', label: 'Resolved' },
]

const SELECT =
  'id, report_id, org_id, assignee_id, state, outcome, urgency, created_at, accepted_at, resolved_at, report:reports(id, type, species, count, severe, behaviour, place_label, location, observed_at, receipt_code, report_media(id, graphic))'

export default function CasesPage() {
  const { org } = useOrg()
  const { canRespond, userId } = useOrgRole(org.id)
  const [filter, setFilter] = useState('open')
  const [notice, setNotice] = useState(null)
  const [declining, setDeclining] = useState(null)
  const [reason, setReason] = useState('')
  const qc = useQueryClient()
  const active = org.status === 'verified' || org.status === 'demo'

  const q = useQuery({
    queryKey: ['org-cases', org.id, filter, userId],
    enabled: active,
    queryFn: async () => {
      let query = supabase.from('cases').select(SELECT)
      if (filter === 'resolved') {
        query = query.eq('org_id', org.id).eq('state', 'resolved').order('resolved_at', { ascending: false }).limit(100)
      } else {
        query = query.or(`org_id.eq.${org.id},org_id.is.null`)
        query = filter === 'mine' ? query.eq('assignee_id', userId).eq('state', 'accepted') : query.in('state', OPEN_STATES)
        query = query.order('urgency', { ascending: false }).order('created_at', { ascending: true }).limit(300)
      }
      return unwrap(await query)
    },
  })

  const act = useMutation({
    mutationFn: ({ kind, id, why }) =>
      kind === 'accept' ? rpc('accept_case', { cid: id }) : rpc('decline_case', { cid: id, reason: why || null }),
    onSuccess: (_d, v) => {
      setNotice(null)
      if (v.kind === 'accept') motion.toast('Accepted. Thank you.')
      else motion.toast('Passed on. Thank you for being honest about your time.')
      setDeclining(null)
      setReason('')
      qc.invalidateQueries({ queryKey: ['org-cases', org.id] })
    },
    onError: (e) => setNotice(friendly(e)),
  })

  const rows = useMemo(() => q.data ?? [], [q.data])
  const points = useMemo(
    () =>
      filter === 'resolved'
        ? []
        : rows
            .filter((c) => c.report?.location)
            .map((c) => {
              const p = fromGeo(c.report.location)
              return {
                id: c.id,
                ...p,
                family: familyOf(c.report.type),
                icon: REPORT_TYPES[c.report.type]?.icon ?? 'paw',
                label: `${typeLabel(c.report.type, c.report.species, c.report.count)}, ${timeAgo(c.created_at)}`,
                onClick: () => router.push(`/org/cases/${c.id}`),
              }
            }),
    [rows, filter],
  )

  if (!active) {
    return (
      <OrgPage>
        <Empty title="Cases start once you’re vetted" icon="clock">
          While you wait, set up your coverage area and capacity so cases can reach you from day one.
        </Empty>
      </OrgPage>
    )
  }

  return (
    <OrgPage onRefresh={q.refetch}>
      <View style={{ gap: 16 }}>
        <Segmented legend="Show" value={filter} onChange={setFilter} options={FILTERS} cols={3} />

        {notice && (
          <Alert kind="warning" icon="heart">
            {notice.message}
          </Alert>
        )}

        {filter !== 'resolved' && rows.length > 0 && <PinsMap points={points} label="Open cases on the map" />}

        {q.isLoading && <Skeleton lines={4} />}
        <ErrorBox error={friendly(q.error)} retry={q.refetch} />

        {q.isSuccess && rows.length === 0 && (
          <Empty
            title={filter === 'resolved' ? 'No resolved cases yet' : filter === 'mine' ? 'Nothing on your plate' : 'No open cases right now'}
            icon={filter === 'resolved' ? 'heart' : 'paw'}
            note={filter === 'open' ? 'A quiet inbox is a good thing.' : undefined}
          >
            {filter === 'open'
              ? 'New reports in your coverage area will appear here, most urgent first.'
              : filter === 'mine'
                ? 'Cases you accept show here until you record an outcome.'
                : 'Every case you close with an outcome shows here, and the reporter is told what happened.'}
          </Empty>
        )}

        {rows.length > 0 && (
          <View style={{ gap: 12 }} accessibilityLabel="Cases">
            {rows.map((c) => (
              <CaseRow
                key={c.id}
                c={c}
                mine={c.assignee_id === userId}
                canRespond={canRespond}
                busy={act.isPending && act.variables?.id === c.id}
                onAccept={() => act.mutate({ kind: 'accept', id: c.id })}
                onDecline={() => setDeclining(c)}
              />
            ))}
          </View>
        )}
      </View>

      <Sheet
        open={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title="Pass it on"
        footer={
          <>
            <Button variant="ghost" onPress={() => setDeclining(null)}>
              Keep it
            </Button>
            <Button variant="sun" busy={act.isPending} onPress={() => act.mutate({ kind: 'decline', id: declining.id, why: reason.trim() })}>
              Pass it on
            </Button>
          </>
        }
      >
        <T>
          That’s okay. We’ll offer this case to the next team that covers the area. If nobody can take it, the reporter is
          told kindly so they can look for other help.
        </T>
        <Textarea
          accessibilityLabel="Reason (optional)"
          placeholder="Reason, if you want to share one (only your team sees it)"
          maxLength={600}
          value={reason}
          onChangeText={setReason}
        />
      </Sheet>
    </OrgPage>
  )
}

function CaseRow({ c, mine, canRespond, busy, onAccept, onDecline }) {
  const { c: col } = useTheme()
  const r = c.report
  const family = r ? familyOf(r.type) : 'sighting'
  const canAct = canRespond && ACTIONABLE_STATES.includes(c.state)
  const iconFamily = c.state === 'resolved' ? 'resolved' : family
  const open = () => router.push(`/org/cases/${c.id}`)
  // `pm-row pm-case-row`: icon and text on top, the actions on their own full-width line.
  return (
    <View
      style={{
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderWidth: border.thin,
        borderColor: col.outlineSoft,
        borderRadius: radius.md,
        backgroundColor: col.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: col.status[iconFamily]?.solid ?? col.accentSoft,
            borderWidth: 2,
            borderColor: col.outline,
          }}
        >
          <Icon name={r ? (REPORT_TYPES[r.type]?.icon ?? 'paw') : 'paw'} color={palette.ink} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <T accessibilityRole="link" onPress={open} style={{ fontFamily: fonts.bodyBlack }}>
            {r ? typeLabel(r.type, r.species, r.count) : 'Report details hidden'}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            {r && <Chip status={family}>{REPORT_TYPES[r.type]?.short ?? r.type}</Chip>}
            {r?.severe && (
              <Chip status="urgent" solid>
                Severe
              </Chip>
            )}
            {r?.behaviour === 'aggressive' && <Chip status="urgent">Aggressive</Chip>}
            <CaseStateChip state={c.state} />
            {c.outcome && (
              <T v="bodySm" muted>
                {OUTCOMES[c.outcome]}
              </T>
            )}
            {mine && c.state === 'accepted' && <Chip status="found">Yours</Chip>}
            {!c.org_id && <Chip>Unassigned, in your area</Chip>}
          </View>
          <T v="bodySm" muted>
            {r?.place_label || 'Place not named'} · {timeAgo(c.state === 'resolved' ? c.resolved_at : c.created_at)}
            {r?.report_media?.length ? ` · ${r.report_media.length} photo${r.report_media.length > 1 ? 's' : ''}` : ''}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {canAct ? (
          <>
            <Button size="sm" variant="sun" icon="check" busy={busy} onPress={onAccept}>
              Accept
            </Button>
            <Button size="sm" variant="ghost" onPress={onDecline} disabled={busy}>
              I can’t help right now, pass it on
            </Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" to={`/org/cases/${c.id}`}>
            Open
          </Button>
        )}
      </View>
    </View>
  )
}
