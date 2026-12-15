import { useState } from 'react'
import { View } from 'react-native'
import * as Linking from 'expo-linking'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { ORG_KINDS, dateOnly, timeAgo } from '../../lib/format'
import { fonts, useTheme } from '../../theme'
import {
  Alert,
  AlertText,
  Button,
  Card,
  Check,
  Chip,
  Cluster,
  Empty,
  ErrorBox,
  Field,
  Input,
  KV,
  Segmented,
  Select,
  Skeleton,
  Stack,
  T,
  TextLink,
  motion,
} from '../../ui'
import { Controls, Grow, Sub, confirm } from './kit'

const VETTING_CHIP = { pending: 'litter', verified: 'resolved', rejected: 'urgent', demo: 'sighting' }
const AGREEMENT_KINDS = { partner: 'Partner agreement', data_sharing: 'Data sharing', research: 'Research' }

const FILTERS = [
  { value: 'pending', label: 'Waiting' },
  { value: 'verified', label: 'Verified' },
  { value: 'demo', label: 'Demo' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
]

export default function OrgsTab() {
  const { c } = useTheme()
  const [filter, setFilter] = useState('pending')
  const q = useQuery({
    queryKey: ['admin_orgs'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('orgs')
          .select('*, agreements(*), org_members(count), org_coverage(count)')
          .order('created_at', { ascending: false }),
      ),
  })
  const orgs = (q.data ?? []).filter((o) => filter === 'all' || o.status === filter)

  return (
    <Stack>
      <Alert kind="warning" icon="shield">
        <AlertText kind="warning">
          <T style={{ fontFamily: fonts.bodyBlack }} color={c.status.sighting.fg}>
            Verifying an organisation gives its members exact report locations
          </T>{' '}
          inside its coverage area, plus photos and case details. Check who they are first (registration, a phone call, a
          reference) and record a signed partner agreement with the no-culling clause.
        </AlertText>
      </Alert>
      <Segmented legend="Show" value={filter} onChange={setFilter} options={FILTERS} cols={3} />
      {q.isLoading && <Skeleton lines={4} />}
      <ErrorBox error={q.error} retry={q.refetch} />
      {q.isSuccess && !orgs.length && (
        <Empty title="Nothing here" icon="building" sleepy={false}>
          No organisations with this status.
        </Empty>
      )}
      <Stack gap={12}>
        {orgs.map((o) => (
          <OrgCard key={o.id} org={o} />
        ))}
      </Stack>
    </Stack>
  )
}

function OrgCard({ org }) {
  const qc = useQueryClient()
  const [status, setStatus] = useState(org.status)
  const [legal, setLegal] = useState(org.legal_partner)
  const [progress, setProgress] = useState(org.public_progress)
  const [showAgreement, setShowAgreement] = useState(false)
  const dirty = status !== org.status || legal !== org.legal_partner || progress !== org.public_progress

  const save = useMutation({
    mutationFn: async () => {
      const patch = { legal_partner: legal, public_progress: progress }
      if (status !== org.status) patch.status = status
      return unwrap(await supabase.from('orgs').update(patch).eq('id', org.id).select('id').single())
    },
    onSuccess: () => {
      motion.toast('Saved')
      qc.invalidateQueries({ queryKey: ['admin_orgs'] })
      qc.invalidateQueries({ queryKey: ['admin_overview'] })
    },
  })

  async function onSave() {
    if (status === 'verified' && org.status !== 'verified') {
      const ok = await confirm(
        `Verify ${org.name}?`,
        'Its members will see exact report locations, photos and case details inside its coverage area.',
        'Verify',
      )
      if (!ok) return
    }
    if (legal && !org.legal_partner) {
      const ok = await confirm(
        `Make ${org.name} a legal partner?`,
        'It will see cruelty reports and the evidence locker in its area.',
        'Make legal partner',
      )
      if (!ok) return
    }
    save.mutate()
  }

  const members = org.org_members?.[0]?.count ?? 0
  const areas = org.org_coverage?.[0]?.count ?? 0
  const statusOptions = [
    { value: 'pending', label: 'Pending' },
    { value: 'verified', label: 'Verified' },
    { value: 'rejected', label: 'Rejected' },
    ...(org.status === 'demo' ? [{ value: 'demo', label: 'Demo (sample)' }] : []),
  ]

  return (
    <Card style={{ gap: 16 }}>
      <Cluster justify="space-between" align="flex-start">
        <View style={{ flexShrink: 1, gap: 2 }}>
          <T v="h4">{org.name}</T>
          <T v="bodySm" muted>
            {ORG_KINDS[org.kind] ?? org.kind}
            {org.country_code ? ` · ${org.country_code}` : ''} · added {timeAgo(org.created_at)} · {members} member
            {members === 1 ? '' : 's'} · {areas} coverage area{areas === 1 ? '' : 's'}
          </T>
        </View>
        <Chip status={VETTING_CHIP[org.status]}>{org.status === 'demo' ? 'Demo' : org.status}</Chip>
      </Cluster>

      {org.about && <T v="bodySm">{org.about}</T>}
      <KV
        items={[
          org.phone && ['Phone', org.phone],
          org.website && ['Website', <TextLink key="w" onPress={() => Linking.openURL(org.website)}>{org.website}</TextLink>],
          org.verified_at && ['Status set', dateOnly(org.verified_at)],
        ]}
      />

      <Controls>
        <Grow>
          <Field label="Status">
            <Select title="Status" value={status} onChange={setStatus} options={statusOptions} />
          </Field>
        </Grow>
        <Grow>
          <Stack gap={8}>
            <Check label="Legal partner (sees cruelty evidence)" checked={legal} onChange={setLegal} />
            <Check label="Publishes a public progress page" checked={progress} onChange={setProgress} />
          </Stack>
        </Grow>
      </Controls>
      <ErrorBox error={save.error} />
      <Cluster>
        <Button size="sm" disabled={!dirty} busy={save.isPending} onPress={onSave}>
          Save changes
        </Button>
        <Button size="sm" variant="ghost" icon="plus" onPress={() => setShowAgreement((v) => !v)}>
          Record an agreement
        </Button>
      </Cluster>

      <Agreements list={org.agreements ?? []} />
      {showAgreement && <AgreementForm orgId={org.id} onDone={() => setShowAgreement(false)} />}
    </Card>
  )
}

function Agreements({ list }) {
  if (!list.length) return <T v="caption">No signed agreements recorded yet.</T>
  return (
    <Sub gap={8}>
      <T v="bodySm" style={{ fontFamily: fonts.bodyBold }} accessibilityRole="header">
        Agreements
      </T>
      <Stack gap={4}>
        {list.map((a) => (
          <T key={a.id} v="bodySm">
            {AGREEMENT_KINDS[a.kind] ?? a.kind}, signed by {a.signed_by_name} on {dateOnly(a.signed_at)}
            {a.no_culling_clause ? ' · no-culling clause' : ' · no-culling clause missing'}
            {a.document_url && (
              <>
                {' · '}
                <TextLink onPress={() => Linking.openURL(a.document_url)}>document</TextLink>
              </>
            )}
          </T>
        ))}
      </Stack>
    </Sub>
  )
}

function AgreementForm({ orgId, onDone }) {
  const qc = useQueryClient()
  const [form, setForm] = useState(() => ({
    kind: 'partner',
    signed_by_name: '',
    signed_at: new Date().toISOString().slice(0, 10),
    no_culling_clause: true,
    document_url: '',
  }))
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))

  const add = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.from('agreements').insert({
          org_id: orgId,
          kind: form.kind,
          signed_by_name: form.signed_by_name.trim(),
          signed_at: form.signed_at,
          no_culling_clause: form.no_culling_clause,
          document_url: form.document_url.trim() || null,
        }),
      ),
    onSuccess: () => {
      motion.toast('Agreement recorded')
      qc.invalidateQueries({ queryKey: ['admin_orgs'] })
      onDone()
    },
  })

  return (
    <Sub>
      <Controls>
        <Grow>
          <Field label="Kind">
            <Select
              title="Kind"
              value={form.kind}
              onChange={set('kind')}
              options={Object.entries(AGREEMENT_KINDS).map(([k, v]) => ({ value: k, label: v }))}
            />
          </Field>
        </Grow>
        <Grow>
          <Field label="Signed by">
            <Input value={form.signed_by_name} onChangeText={set('signed_by_name')} accessibilityLabel="Signed by" />
          </Field>
        </Grow>
        <Grow>
          {/* No date picker installed: ISO date typed in, like the web's <input type=date> value. */}
          <Field label="Signed on">
            <Input
              value={form.signed_at}
              onChangeText={set('signed_at')}
              placeholder="YYYY-MM-DD"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              accessibilityLabel="Signed on"
            />
          </Field>
        </Grow>
      </Controls>
      <Field label="Link to the signed document" optional>
        <Input
          value={form.document_url}
          onChangeText={set('document_url')}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Link to the signed document"
        />
      </Field>
      <Check label="Includes the no-culling clause" checked={form.no_culling_clause} onChange={set('no_culling_clause')} />
      {!form.no_culling_clause && (
        <Alert kind="warning" icon="alert">
          PawMap partners commit to humane management. Without the no-culling clause, don’t verify this organisation.
        </Alert>
      )}
      <ErrorBox error={add.error} />
      <Cluster>
        <Button size="sm" busy={add.isPending} disabled={!form.signed_by_name.trim() || !form.signed_at} onPress={() => add.mutate()}>
          Save agreement
        </Button>
        <Button size="sm" variant="ghost" onPress={onDone}>
          Cancel
        </Button>
      </Cluster>
    </Sub>
  )
}
