import { useMemo, useState } from 'react'
import { useOutletContext } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { dateOnly, LEVELS } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Chip, Empty, ErrorBox, Field, Icon, Input, Select, Skeleton } from '../../ui'
import { friendly, useOrgRole } from './shared'

const ROLES = {
  admin: { label: 'Admin', help: 'Manages the team, coverage and settings' },
  responder: { label: 'Responder', help: 'Accepts and resolves cases' },
  team: { label: 'Field team', help: 'Logs vaccinations and neuterings' },
  volunteer: { label: 'Volunteer', help: 'Helps with drives; hours can be signed off' },
  viewer: { label: 'Viewer', help: 'Sees dashboards and reports only' },
}
const HOUR_KINDS = { survey: 'Survey walk', drive: 'Drive', talk: 'Talk or outreach', transport: 'Transport', foster: 'Fostering', other: 'Other' }

const short = (id) => id.slice(0, 8)

export default function TeamPage() {
  const { org } = useOutletContext()
  const { isOrgAdmin, userId } = useOrgRole(org.id)
  const { refreshProfile } = useAuth()
  const qc = useQueryClient()
  // People found by email this session, so we can show their name (profiles are private).
  const [known, setKnown] = useState({})

  const members = useQuery({
    queryKey: ['org-members', org.id],
    queryFn: async () =>
      unwrap(await supabase.from('org_members').select('*').eq('org_id', org.id).order('created_at', { ascending: true })),
  })
  const names = useQuery({
    queryKey: ['org-member-names', org.id],
    queryFn: () => rpc('org_member_names', { o: org.id }),
  })
  const load = useQuery({
    queryKey: ['org-member-load', org.id],
    enabled: org.status === 'verified' || org.status === 'demo',
    queryFn: async () =>
      unwrap(await supabase.from('cases').select('assignee_id').eq('org_id', org.id).eq('state', 'accepted')),
  })
  const openBy = useMemo(() => {
    const m = {}
    ;(load.data ?? []).forEach((c) => c.assignee_id && (m[c.assignee_id] = (m[c.assignee_id] ?? 0) + 1))
    return m
  }, [load.data])

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['org-members', org.id] })
    refreshProfile()
  }

  const update = useMutation({
    mutationFn: async ({ user_id, patch }) => {
      const rows = unwrap(
        await supabase.from('org_members').update(patch).eq('org_id', org.id).eq('user_id', user_id).select('user_id'),
      )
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
      : known[id]?.display_name ||
        names.data?.find((n) => n.user_id === id)?.display_name ||
        known[id]?.email ||
        `Member ${short(id)}`

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-8)' }}>
      <section>
        <h2 className="pm-h3 pm-section__title">Members</h2>
        {members.isLoading && <Skeleton lines={3} />}
        <ErrorBox error={friendly(members.error)} retry={members.refetch} />
        <ErrorBox error={friendly(update.error || removeMember.error || steward.error)} />
        {list.length > 0 && (
          <ul className="pm-list">
            {list.map((m) => (
              <li key={m.user_id} className="pm-row" style={{ flexWrap: 'wrap' }}>
                <span className="pm-row__icon">
                  <Icon name="user" />
                </span>
                <div className="pm-row__main">
                  <div className="pm-row__title">
                    {nameOf(m.user_id)} {m.user_id === userId && <Chip status="found">you</Chip>}
                  </div>
                  <div className="pm-row__meta">
                    {ROLES[m.role]?.label ?? m.role} · {openBy[m.user_id] ?? 0} of {m.open_case_cap} open cases · joined{' '}
                    {dateOnly(m.created_at)}
                  </div>
                </div>
                {isOrgAdmin && (
                  <div className="pm-cluster" style={{ '--pm-cluster-gap': '6px' }}>
                    <Select
                      aria-label={`Role for ${nameOf(m.user_id)}`}
                      value={m.role}
                      disabled={update.isPending || (m.role === 'admin' && admins <= 1)}
                      onChange={(e) => update.mutate({ user_id: m.user_id, patch: { role: e.target.value } })}
                      style={{ width: 'auto' }}
                    >
                      {Object.entries(ROLES).map(([k, r]) => (
                        <option key={k} value={k}>
                          {r.label}
                        </option>
                      ))}
                    </Select>
                    <CapInput
                      value={m.open_case_cap}
                      onSave={(v) => update.mutate({ user_id: m.user_id, patch: { open_case_cap: v } })}
                    />
                    <Button size="sm" variant="ghost" icon="star" busy={steward.isPending && steward.variables === m.user_id} onClick={() => steward.mutate(m.user_id)}>
                      Make Area Steward
                    </Button>
                    {!(m.role === 'admin' && admins <= 1) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (window.confirm(m.user_id === userId ? 'Leave this organisation?' : 'Remove this person from the team?'))
                            removeMember.mutate(m.user_id)
                        }}
                      >
                        {m.user_id === userId ? 'Leave' : 'Remove'}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="pm-caption pm-muted" style={{ marginTop: 8 }}>
          Names stay private: you’ll see a short member code unless you added the person in this session. The open-case
          limit protects people from taking on too much; nobody can accept more than their limit.
        </p>
      </section>

      {isOrgAdmin && (
        <AddMember
          orgId={org.id}
          existing={list.map((m) => m.user_id)}
          onFound={(u) => setKnown((k) => ({ ...k, [u.id]: u }))}
          onAdded={invalidate}
        />
      )}

      {isOrgAdmin && (
        <Card className="pm-stack">
          <h2 className="pm-h4">Area Stewards</h2>
          <p className="pm-muted">
            {LEVELS.steward.unlocks}. Choose people who already work with you and whom you trust to mentor others. Use{' '}
            <b>Make Area Steward</b> next to a member.
          </p>
        </Card>
      )}

      {isOrgAdmin && <VolunteerHours orgId={org.id} userId={userId} nameOf={nameOf} />}
    </div>
  )
}

function CapInput({ value, onSave }) {
  const [v, setV] = useState(String(value))
  const changed = Number(v) !== value && v !== ''
  return (
    <span className="pm-cluster" style={{ '--pm-cluster-gap': '4px' }}>
      <Input
        aria-label="Open-case limit"
        type="number"
        inputMode="numeric"
        min={0}
        max={50}
        value={v}
        onChange={(e) => setV(e.target.value)}
        style={{ width: '5.5em' }}
      />
      {changed && (
        <Button size="sm" variant="ghost" onClick={() => onSave(Math.max(0, Math.min(50, Number(v))))}>
          Save limit
        </Button>
      )}
    </span>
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
    <Card
      as="form"
      className="pm-stack"
      onSubmit={(e) => {
        e.preventDefault()
        setMsg(null)
        add.mutate()
      }}
    >
      <h2 className="pm-h4">Add a member</h2>
      <p className="pm-caption pm-muted">They need to have signed in to PawMap once with this email.</p>
      <Field label="Email" htmlFor="add-email">
        <Input id="add-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Role" htmlFor="add-role" help={ROLES[role].help}>
        <Select id="add-role" value={role} onChange={(e) => setRole(e.target.value)}>
          {Object.entries(ROLES).map(([k, r]) => (
            <option key={k} value={k}>
              {r.label}
            </option>
          ))}
        </Select>
      </Field>
      <ErrorBox error={friendly(add.error)} />
      {msg && (
        <Alert kind="success" icon="check">
          {msg}
        </Alert>
      )}
      <Button type="submit" icon="plus" busy={add.isPending}>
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
      unwrap(
        await supabase.from('volunteer_hours').select('*').eq('org_id', orgId).order('occurred_on', { ascending: false }).limit(200),
      ),
  })
  const decide = useMutation({
    mutationFn: async ({ id, status }) => {
      const rows = unwrap(
        await supabase.from('volunteer_hours').update({ status, approved_by: userId }).eq('id', id).select('id'),
      )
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
    <section>
      <h2 className="pm-h3 pm-section__title">Volunteer hours</h2>
      <p className="pm-muted" style={{ marginBottom: 'var(--pm-space-3)' }}>
        Volunteers log their own hours and choose your organisation. Signing them off lets them download a certificate.
      </p>
      <div className="pm-tabs" role="group" aria-label="Which hours">
        <button type="button" className={show === 'pending' ? 'is-active' : undefined} aria-pressed={show === 'pending'} onClick={() => setShow('pending')}>
          Waiting for you
        </button>
        <button type="button" className={show === 'done' ? 'is-active' : undefined} aria-pressed={show === 'done'} onClick={() => setShow('done')}>
          Signed off
        </button>
      </div>
      {q.isLoading && <Skeleton lines={2} />}
      <ErrorBox error={friendly(q.error || decide.error)} retry={q.error ? q.refetch : undefined} />
      {q.isSuccess && rows.length === 0 && (
        <Empty title={show === 'pending' ? 'No hours waiting' : 'Nothing signed off yet'} icon="clock" sleepy={show === 'pending'} />
      )}
      {rows.length > 0 && (
        <ul className="pm-list">
          {rows.map((h) => (
            <li key={h.id} className="pm-row" style={{ flexWrap: 'wrap' }}>
              <div className="pm-row__main">
                <div className="pm-row__title">
                  {Math.round((h.minutes / 60) * 10) / 10} h · {HOUR_KINDS[h.kind] ?? h.kind}
                </div>
                <div className="pm-row__meta">
                  {nameOf(h.user_id)} · {dateOnly(h.occurred_on)}
                  {h.note ? ` · “${h.note}”` : ''}
                </div>
              </div>
              {h.status === 'pending' ? (
                <div className="pm-cluster" style={{ '--pm-cluster-gap': '6px' }}>
                  <Button size="sm" variant="sun" icon="check" busy={decide.isPending && decide.variables?.id === h.id} onClick={() => decide.mutate({ id: h.id, status: 'approved' })}>
                    Approve
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => decide.mutate({ id: h.id, status: 'rejected' })}>
                    Not approved
                  </Button>
                </div>
              ) : (
                <Chip status={h.status === 'approved' ? 'resolved' : undefined}>{h.status === 'approved' ? 'Approved' : 'Not approved'}</Chip>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
