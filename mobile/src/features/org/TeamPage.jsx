// Mirrors app/src/features/org/TeamPage.jsx. Change it there first, then here.
import { useMemo, useState } from 'react'
import { Alert as RNAlert, View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { dateOnly, LEVELS } from '../../lib/format'
import { border, fonts, radius, useTheme } from '../../theme'
import { Alert, Button, Card, Chip, Empty, ErrorBox, Field, Icon, Input, Select, Skeleton, T, Tabs, motion } from '../../ui'
import { B, H } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { friendly, useOrg, useOrgRole } from './shared'

const ROLES = {
  admin: { label: 'Admin', help: 'Manages the team, coverage and settings' },
  responder: { label: 'Responder', help: 'Accepts and resolves cases' },
  team: { label: 'Field team', help: 'Logs vaccinations and neuterings' },
  volunteer: { label: 'Volunteer', help: 'Helps with drives; hours can be signed off' },
  viewer: { label: 'Viewer', help: 'Sees dashboards and reports only' },
}
const ROLE_OPTIONS = Object.entries(ROLES).map(([value, r]) => ({ value, label: r.label }))
const HOUR_KINDS = { survey: 'Survey walk', drive: 'Drive', talk: 'Talk or outreach', transport: 'Transport', foster: 'Fostering', other: 'Other' }

const short = (id) => id.slice(0, 8)

/** `pm-row` as a plain box, for rows that hold their own controls. */
function RowBox({ children, style }) {
  const { c } = useTheme()
  return (
    <View
      style={[
        {
          gap: 12,
          paddingVertical: 12,
          paddingHorizontal: 16,
          borderWidth: border.thin,
          borderColor: c.outlineSoft,
          borderRadius: radius.md,
          backgroundColor: c.surface,
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

export default function TeamPage() {
  const { org } = useOrg()
  const { c } = useTheme()
  const { isOrgAdmin, userId } = useOrgRole(org.id)
  const { refreshProfile } = useAuth()
  const qc = useQueryClient()
  // People found by email this session, so we can show their name (profiles are private).
  const [known, setKnown] = useState({})

  const members = useQuery({
    queryKey: ['org-members', org.id],
    queryFn: async () => unwrap(await supabase.from('org_members').select('*').eq('org_id', org.id).order('created_at', { ascending: true })),
  })
  const names = useQuery({
    queryKey: ['org-member-names', org.id],
    queryFn: () => rpc('org_member_names', { o: org.id }),
  })
  const load = useQuery({
    queryKey: ['org-member-load', org.id],
    enabled: org.status === 'verified' || org.status === 'demo',
    queryFn: async () => unwrap(await supabase.from('cases').select('assignee_id').eq('org_id', org.id).eq('state', 'accepted')),
  })
  const openBy = useMemo(() => {
    const m = {}
    ;(load.data ?? []).forEach((x) => x.assignee_id && (m[x.assignee_id] = (m[x.assignee_id] ?? 0) + 1))
    return m
  }, [load.data])

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['org-members', org.id] })
    refreshProfile()
  }

  const update = useMutation({
    mutationFn: async ({ user_id, patch }) => {
      const rows = unwrap(await supabase.from('org_members').update(patch).eq('org_id', org.id).eq('user_id', user_id).select('user_id'))
      if (!rows?.length) throw new Error('Only admins of this organisation can change the team.')
    },
    onSuccess: () => {
      motion.toast('Saved.')
      invalidate()
    },
  })
  const removeMember = useMutation({
    mutationFn: async (user_id) => {
      const rows = unwrap(await supabase.from('org_members').delete().eq('org_id', org.id).eq('user_id', user_id).select('user_id'))
      if (!rows?.length) throw new Error('Only admins of this organisation can change the team.')
    },
    onSuccess: () => {
      motion.toast('Removed from the team.')
      invalidate()
    },
  })
  const steward = useMutation({
    mutationFn: (u) => rpc('admin_set_level', { u, lvl: 'steward' }),
    onSuccess: () => motion.celebrate('They’re now an Area Steward.'),
  })

  const list = members.data ?? []
  const admins = list.filter((m) => m.role === 'admin').length
  const nameOf = (id) =>
    id === userId
      ? 'You'
      : known[id]?.display_name || names.data?.find((n) => n.user_id === id)?.display_name || known[id]?.email || `Member ${short(id)}`

  const confirmRemove = (m) => {
    const self = m.user_id === userId
    RNAlert.alert(self ? 'Leave this organisation?' : 'Remove this person from the team?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: self ? 'Leave' : 'Remove', style: 'destructive', onPress: () => removeMember.mutate(m.user_id) },
    ])
  }

  return (
    <OrgPage onRefresh={() => Promise.all([members.refetch(), names.refetch(), load.refetch()])}>
      <View style={{ gap: 32 }}>
        <View style={{ gap: 16 }}>
          <H v="h3">Members</H>
          {members.isLoading && <Skeleton lines={3} />}
          <ErrorBox error={friendly(members.error)} retry={members.refetch} />
          <ErrorBox error={friendly(update.error || removeMember.error || steward.error)} />
          {list.length > 0 && (
            <View style={{ gap: 12 }}>
              {list.map((m) => {
                const lastAdmin = m.role === 'admin' && admins <= 1
                return (
                  <RowBox key={m.user_id}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.accentSoft,
                          borderWidth: 2,
                          borderColor: c.outline,
                        }}
                      >
                        <Icon name="user" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                          <T style={{ fontFamily: fonts.bodyBlack }}>{nameOf(m.user_id)}</T>
                          {m.user_id === userId && <Chip status="found">you</Chip>}
                        </View>
                        <T v="bodySm" muted>
                          {ROLES[m.role]?.label ?? m.role} · {openBy[m.user_id] ?? 0} of {m.open_case_cap} open cases · joined{' '}
                          {dateOnly(m.created_at)}
                        </T>
                      </View>
                    </View>
                    {isOrgAdmin && (
                      <View style={{ gap: 8 }}>
                        <Select
                          title={`Role for ${nameOf(m.user_id)}`}
                          value={m.role}
                          disabled={update.isPending || lastAdmin}
                          onChange={(v) => update.mutate({ user_id: m.user_id, patch: { role: v } })}
                          options={ROLE_OPTIONS}
                        />
                        <CapInput
                          value={m.open_case_cap}
                          onSave={(v) => update.mutate({ user_id: m.user_id, patch: { open_case_cap: v } })}
                        />
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon="star"
                            busy={steward.isPending && steward.variables === m.user_id}
                            onPress={() => steward.mutate(m.user_id)}
                          >
                            Make Area Steward
                          </Button>
                          {!lastAdmin && (
                            <Button size="sm" variant="ghost" onPress={() => confirmRemove(m)}>
                              {m.user_id === userId ? 'Leave' : 'Remove'}
                            </Button>
                          )}
                        </View>
                      </View>
                    )}
                  </RowBox>
                )
              })}
            </View>
          )}
          <T v="caption">
            Names stay private: you’ll see a short member code unless you added the person in this session. The open-case limit
            protects people from taking on too much; nobody can accept more than their limit.
          </T>
        </View>

        {isOrgAdmin && (
          <AddMember
            orgId={org.id}
            existing={list.map((m) => m.user_id)}
            onFound={(u) => setKnown((k) => ({ ...k, [u.id]: u }))}
            onAdded={invalidate}
          />
        )}

        {isOrgAdmin && (
          <Card style={{ gap: 16 }}>
            <H>Area Stewards</H>
            <T muted>
              {LEVELS.steward.unlocks}. Choose people who already work with you and whom you trust to mentor others. Use{' '}
              <B>Make Area Steward</B> next to a member.
            </T>
          </Card>
        )}

        {isOrgAdmin && <VolunteerHours orgId={org.id} userId={userId} nameOf={nameOf} />}
      </View>
    </OrgPage>
  )
}

function CapInput({ value, onSave }) {
  const [v, setV] = useState(String(value))
  const changed = Number(v) !== value && v !== ''
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Input
        accessibilityLabel="Open-case limit"
        keyboardType="number-pad"
        maxLength={2}
        value={v}
        onChangeText={(t) => setV(t.replace(/[^0-9]/g, ''))}
        style={{ width: 88 }}
      />
      <T v="bodySm" muted style={{ flexShrink: 1 }}>
        Open-case limit
      </T>
      {changed && (
        <Button size="sm" variant="ghost" onPress={() => onSave(Math.max(0, Math.min(50, Number(v))))}>
          Save limit
        </Button>
      )}
    </View>
  )
}

function AddMember({ orgId, existing, onFound, onAdded }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('responder')
  const [msg, setMsg] = useState(null)
  const add = useMutation({
    mutationFn: async () => {
      const q = email.trim()
      if (!q.includes('@')) throw new Error('Enter their full email address.')
      const found = await rpc('admin_find_user', { email_q: q })
      const u = (found ?? []).find((x) => x.email?.toLowerCase() === q.toLowerCase()) ?? found?.[0]
      if (!u) throw new Error('Nobody with that email uses PawMap yet. Ask them to sign in once with that email, then try again.')
      onFound(u)
      if (existing.includes(u.id)) return { u, already: true }
      unwrap(await supabase.from('org_members').insert({ org_id: orgId, user_id: u.id, role }))
      return { u }
    },
    onSuccess: ({ u, already }) => {
      setMsg(already ? `${u.display_name || u.email} is already on the team.` : `Added ${u.display_name || u.email}.`)
      setEmail('')
      if (!already) {
        motion.toast('Added to the team.')
        onAdded()
      }
    },
  })
  return (
    <Card style={{ gap: 16 }}>
      <H>Add a member</H>
      <T v="caption">They need to have signed in to PawMap once with this email.</T>
      <Field label="Email">
        <Input
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          value={email}
          onChangeText={setEmail}
          accessibilityLabel="Email"
        />
      </Field>
      <Field label="Role" help={ROLES[role].help}>
        <Select value={role} onChange={setRole} options={ROLE_OPTIONS} title="Role" />
      </Field>
      <ErrorBox error={friendly(add.error)} />
      {msg && (
        <Alert kind="success" icon="check">
          {msg}
        </Alert>
      )}
      <Button
        icon="plus"
        busy={add.isPending}
        onPress={() => {
          setMsg(null)
          add.mutate()
        }}
      >
        Add to team
      </Button>
    </Card>
  )
}

function VolunteerHours({ orgId, userId, nameOf }) {
  const qc = useQueryClient()
  const [show, setShow] = useState('pending')
  const q = useQuery({
    queryKey: ['org-hours', orgId],
    queryFn: async () =>
      unwrap(await supabase.from('volunteer_hours').select('*').eq('org_id', orgId).order('occurred_on', { ascending: false }).limit(200)),
  })
  const decide = useMutation({
    mutationFn: async ({ id, status }) => {
      const rows = unwrap(await supabase.from('volunteer_hours').update({ status, approved_by: userId }).eq('id', id).select('id'))
      if (!rows?.length) {
        throw new Error('Couldn’t sign these hours off. Only another admin of this organisation can, and never for their own hours.')
      }
    },
    onSuccess: (_d, v) => {
      motion.toast(v.status === 'approved' ? 'Hours approved. Thank you for recognising them.' : 'Marked as not approved.')
      qc.invalidateQueries({ queryKey: ['org-hours', orgId] })
    },
  })
  const rows = (q.data ?? []).filter((h) => (show === 'pending' ? h.status === 'pending' : h.status !== 'pending'))
  return (
    <View>
      <H v="h3" style={{ marginBottom: 16 }}>
        Volunteer hours
      </H>
      <T muted style={{ marginBottom: 12 }}>
        Volunteers log their own hours and choose your organisation. Signing them off lets them download a certificate.
      </T>
      <Tabs
        items={[
          { value: 'pending', label: 'Waiting for you' },
          { value: 'done', label: 'Signed off' },
        ]}
        value={show}
        onChange={setShow}
      />
      <View style={{ gap: 12 }}>
        {q.isLoading && <Skeleton lines={2} />}
        <ErrorBox error={friendly(q.error || decide.error)} retry={q.error ? q.refetch : undefined} />
        {q.isSuccess && rows.length === 0 && (
          <Empty title={show === 'pending' ? 'No hours waiting' : 'Nothing signed off yet'} icon="clock" sleepy={show === 'pending'} />
        )}
        {rows.map((h) => (
          <RowBox key={h.id}>
            <View style={{ gap: 2 }}>
              <T style={{ fontFamily: fonts.bodyBlack }}>
                {Math.round((h.minutes / 60) * 10) / 10} h · {HOUR_KINDS[h.kind] ?? h.kind}
              </T>
              <T v="bodySm" muted>
                {nameOf(h.user_id)} · {dateOnly(h.occurred_on)}
                {h.note ? ` · “${h.note}”` : ''}
              </T>
            </View>
            {h.status === 'pending' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Button
                  size="sm"
                  variant="sun"
                  icon="check"
                  busy={decide.isPending && decide.variables?.id === h.id}
                  onPress={() => decide.mutate({ id: h.id, status: 'approved' })}
                >
                  Approve
                </Button>
                <Button size="sm" variant="ghost" onPress={() => decide.mutate({ id: h.id, status: 'rejected' })}>
                  Not approved
                </Button>
              </View>
            ) : (
              <Chip status={h.status === 'approved' ? 'resolved' : undefined}>{h.status === 'approved' ? 'Approved' : 'Not approved'}</Chip>
            )}
          </RowBox>
        ))}
      </View>
    </View>
  )
}
