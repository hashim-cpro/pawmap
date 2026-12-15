// Mirrors app/src/features/org/TeamLogPage.jsx. Change it there first, then here.
import { useCallback, useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import NetInfo from '@react-native-community/netinfo'
import * as Haptics from 'expo-haptics'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { getPosition, useGeolocation } from '../../lib/geo'
import { enqueue, flush, onOutboxChange, listItems } from '../../lib/outbox'
import { SPECIES } from '../../lib/format'
import { border, fonts, lift, palette, radius, text, useTheme } from '../../theme'
import { Alert, Button, Card, Empty, ErrorBox, Field, Icon, Input, Segmented, Stat, Stats, T, motion } from '../../ui'
import { H } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { friendly, useOrg, useOrgRole } from './shared'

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

/**
 * Items for this org still waiting in the offline outbox. The shared outbox
 * only exposes a total count, so this reads its saved queue (read-only) to
 * count this organisation's team logs, like the web's Dexie query.
 */
function useQueued(orgId) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    const refresh = () =>
      listItems()
        .then((items) => {
          const count = items.filter(
            (i) => ['queued', 'failed', 'sending'].includes(i.status) && i.kind === 'animal_event' && i.payload?.orgId === orgId,
          ).length
          if (live) setN(count)
        })
        .catch(() => {})
    refresh()
    const off = onOutboxChange(refresh)
    return () => {
      live = false
      off()
    }
  }, [orgId])
  return n
}

/** `pm-log-btn`: the big sticker buttons, one colour per kind. */
function LogButton({ k, label, icon, sub, disabled, onPress }) {
  const { c } = useTheme()
  const bg = k === 'vaccinated' ? c.status.resolved.solid : k === 'neutered' ? c.status.litter.solid : c.status.sighting.solid
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${sub}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {})
        onPress()
      }}
      style={({ pressed }) => [
        {
          minHeight: 112,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          borderWidth: border.thick,
          borderColor: c.outline,
          ...radius.sticker,
          backgroundColor: bg,
          opacity: disabled ? 0.6 : 1,
        },
        lift(c.outline, pressed ? 3 : 5),
        pressed && { transform: [{ translateY: 3 }] },
      ]}
    >
      <Icon name={icon} size={28} color={palette.ink} />
      <T style={{ fontFamily: fonts.displayBold, fontSize: text.xl, lineHeight: text.xl * 1.1, color: palette.ink }}>{label}</T>
      <T style={{ fontFamily: fonts.bodySemi, fontSize: text.sm, color: palette.ink }}>{sub}</T>
    </Pressable>
  )
}

export default function TeamLogPage() {
  const { org } = useOrg()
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
        Promise.resolve(flush()).then(() => flush())
        const online = (await NetInfo.fetch()).isConnected !== false
        const label = KINDS.find((x) => x.k === kind).label.toLowerCase()
        motion.toast(
          `${n} ${SPECIES[species].label.toLowerCase()}${n > 1 ? 's' : ''} ${label}${online ? '' : '. Saved, will send when there’s signal'}.`,
        )
        setCount(1)
        setNote('')
      } finally {
        setBusy(null)
      }
    },
    [pos, count, org.id, species, note],
  )

  if (!active) {
    return (
      <OrgPage>
        <Empty title="The team log opens once you’re vetted" icon="clock" />
      </OrgPage>
    )
  }
  if (!canLog) {
    return (
      <OrgPage>
        <Empty title="The team log is for field teams" icon="users">
          Ask an admin of {org.name} to give you the field team, responder or admin role.
        </Empty>
      </OrgPage>
    )
  }

  return (
    <OrgPage onRefresh={today.refetch}>
      <View style={{ gap: 24 }}>
        <Card style={{ gap: 16 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
              <Icon name="locate" />
              <T style={{ flexShrink: 1 }}>
                {pos ? `Location ready${pos.accuracy ? ` (about ${pos.accuracy} m)` : ''}` : locating ? 'Finding your location…' : 'No location yet'}
              </T>
            </View>
            <Button size="sm" variant="ghost" icon="locate" busy={locating} onPress={locate}>
              Update location
            </Button>
          </View>
          {geoError && !pos && (
            <Alert kind="warning" icon="locate">
              {`${geoError} Logs without a location still count for your team, but not toward an area’s coverage.`}
            </Alert>
          )}
          <T v="caption">Works offline. Each log is saved on this phone and sent when there’s signal.</T>
        </Card>

        <Segmented
          legend="Animal"
          value={species}
          onChange={setSpecies}
          options={Object.entries(SPECIES).map(([value, s]) => ({ value, label: s.label }))}
        />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ gap: 8 }}>
            <T v="label">How many?</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityRole="adjustable" accessibilityLabel="How many?">
              <Button variant="ghost" accessibilityLabel="One fewer" style={{ width: 44, height: 44, paddingHorizontal: 0, paddingVertical: 0 }} onPress={() => setCount((x) => Math.max(1, x - 1))}>
                −
              </Button>
              <T accessibilityLiveRegion="polite" style={{ minWidth: 36, textAlign: 'center', fontFamily: fonts.displayBold, fontSize: text.xl }}>
                {count}
              </T>
              <Button variant="ghost" iconOnly icon="plus" accessibilityLabel="One more" onPress={() => setCount((x) => Math.min(50, x + 1))} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[5, 10].map((n) => (
              <Button key={n} size="sm" variant="ghost" onPress={() => setCount(n)}>
                {String(n)}
              </Button>
            ))}
          </View>
        </View>

        <View style={{ gap: 12 }}>
          {KINDS.map((k) => (
            <LogButton
              key={k.k}
              k={k.k}
              label={k.label}
              icon={k.icon}
              sub={busy === k.k ? 'Saving…' : `Log ${count}`}
              disabled={Boolean(busy)}
              onPress={() => log(k.k)}
            />
          ))}
        </View>

        <Field label="Note" optional help="For example the vaccine batch, or “brown female, ear-notched”.">
          <Input maxLength={400} value={note} onChangeText={setNote} accessibilityLabel="Note" />
        </Field>

        <View style={{ gap: 16 }}>
          <H>Your tally today</H>
          <ErrorBox error={friendly(today.error)} retry={today.refetch} />
          <Stats>
            {KINDS.map((k) => (
              <Stat key={k.k} icon={k.icon} value={today.isLoading ? '…' : tally(k.k)} label={k.label} />
            ))}
          </Stats>
          {queued > 0 && <T v="caption">{queued} more waiting to send.</T>}
        </View>
      </View>
    </OrgPage>
  )
}
