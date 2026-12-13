import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { ORG_KINDS, dateOnly, timeAgo } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Check, Chip, Empty, ErrorBox, Field, Input, Segmented, Select, Skeleton } from '../../ui'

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
    <div className="pm-stack">
      <Alert kind="warning" icon="shield">
        <b>Verifying an organisation gives its members exact report locations</b> inside its coverage area, plus photos and
        case details. Check who they are first (registration, a phone call, a reference) and record a signed partner
        agreement with the no-culling clause.
      </Alert>
      <Segmented legend="Show" name="org-filter" value={filter} onChange={setFilter} options={FILTERS} />
      {q.isLoading && <Skeleton lines={4} />}
      <ErrorBox error={q.error} retry={q.refetch} />
      {q.isSuccess && !orgs.length && (
        <Empty title="Nothing here" icon="building" sleepy={false}>
          No organisations with this status.
        </Empty>
      )}
      <ul className="pm-list">
        {orgs.map((o) => (
          <li key={o.id}>
            <OrgCard org={o} />
          </li>
        ))}
      </ul>
    </div>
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

  function onSave() {
    if (status === 'verified' && org.status !== 'verified') {
      const ok = window.confirm(
        `Verify ${org.name}? Its members will see exact report locations, photos and case details inside its coverage area.`,
      )
      if (!ok) return
    }
    if (legal && !org.legal_partner) {
      const ok = window.confirm(
        `Make ${org.name} a legal partner? It will see cruelty reports and the evidence locker in its area.`,
      )
      if (!ok) return
    }
    save.mutate()
  }

  const members = org.org_members?.[0]?.count ?? 0
  const areas = org.org_coverage?.[0]?.count ?? 0

  return (
    <Card className="pm-stack">
      <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
        <div>
          <h3 className="pm-h4">{org.name}</h3>
          <p className="pm-body-sm pm-muted">
            {ORG_KINDS[org.kind] ?? org.kind}
            {org.country_code ? ` · ${org.country_code}` : ''} · added {timeAgo(org.created_at)} · {members} member
            {members === 1 ? '' : 's'} · {areas} coverage area{areas === 1 ? '' : 's'}
          </p>
        </div>
        <Chip status={VETTING_CHIP[org.status]}>{org.status === 'demo' ? 'Demo' : org.status}</Chip>
      </div>

      {org.about && <p className="pm-body-sm">{org.about}</p>}
      <dl className="pm-kv">
        {org.phone && (
          <>
            <dt>Phone</dt>
            <dd>{org.phone}</dd>
          </>
        )}
        {org.website && (
          <>
            <dt>Website</dt>
            <dd>
              <a href={org.website} target="_blank" rel="noreferrer noopener">
                {org.website}
              </a>
            </dd>
          </>
        )}
        {org.verified_at && (
          <>
            <dt>Status set</dt>
            <dd>{dateOnly(org.verified_at)}</dd>
          </>
        )}
      </dl>

      <div className="pm-admin-controls">
        <Field label="Status" htmlFor={`st-${org.id}`}>
          <Select id={`st-${org.id}`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            {org.status === 'demo' && <option value="demo">Demo (sample)</option>}
          </Select>
        </Field>
        <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
          <Check label="Legal partner (sees cruelty evidence)" checked={legal} onChange={(e) => setLegal(e.target.checked)} />
          <Check label="Publishes a public progress page" checked={progress} onChange={(e) => setProgress(e.target.checked)} />
        </div>
      </div>
      <ErrorBox error={save.error} />
      <div className="pm-cluster">
        <Button size="sm" disabled={!dirty} busy={save.isPending} onClick={onSave}>
          Save changes
        </Button>
        <Button size="sm" variant="ghost" icon="plus" onClick={() => setShowAgreement((v) => !v)}>
          Record an agreement
        </Button>
      </div>

      <Agreements list={org.agreements ?? []} />
      {showAgreement && <AgreementForm orgId={org.id} onDone={() => setShowAgreement(false)} />}
    </Card>
  )
}

function Agreements({ list }) {
  if (!list.length) return <p className="pm-caption pm-muted">No signed agreements recorded yet.</p>
  return (
    <div className="pm-admin-sub pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
      <h4 className="pm-body-sm" style={{ fontWeight: 'var(--pm-weight-bold)' }}>
        Agreements
      </h4>
      <ul className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-1)', listStyle: 'none', padding: 0, margin: 0 }}>
        {list.map((a) => (
          <li key={a.id} className="pm-body-sm">
            {AGREEMENT_KINDS[a.kind] ?? a.kind}, signed by {a.signed_by_name} on {dateOnly(a.signed_at)}
            {a.no_culling_clause ? ' · no-culling clause' : ' · no-culling clause missing'}
            {a.document_url && (
              <>
                {' · '}
                <a href={a.document_url} target="_blank" rel="noreferrer noopener">
                  document
                </a>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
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
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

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
    <form
      className="pm-admin-sub pm-stack"
      onSubmit={(e) => {
        e.preventDefault()
        add.mutate()
      }}
    >
      <div className="pm-admin-controls">
        <Field label="Kind" htmlFor={`ag-kind-${orgId}`}>
          <Select id={`ag-kind-${orgId}`} value={form.kind} onChange={set('kind')}>
            {Object.entries(AGREEMENT_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Signed by" htmlFor={`ag-by-${orgId}`}>
          <Input id={`ag-by-${orgId}`} required value={form.signed_by_name} onChange={set('signed_by_name')} />
        </Field>
        <Field label="Signed on" htmlFor={`ag-at-${orgId}`}>
          <Input id={`ag-at-${orgId}`} type="date" required value={form.signed_at} onChange={set('signed_at')} />
        </Field>
      </div>
      <Field label="Link to the signed document" optional htmlFor={`ag-url-${orgId}`}>
        <Input id={`ag-url-${orgId}`} type="url" value={form.document_url} onChange={set('document_url')} />
      </Field>
      <Check label="Includes the no-culling clause" checked={form.no_culling_clause} onChange={set('no_culling_clause')} />
      {!form.no_culling_clause && (
        <Alert kind="warning" icon="alert">
          PawMap partners commit to humane management. Without the no-culling clause, don’t verify this organisation.
        </Alert>
      )}
      <ErrorBox error={add.error} />
      <div className="pm-cluster">
        <Button type="submit" size="sm" busy={add.isPending} disabled={!form.signed_by_name.trim()}>
          Save agreement
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
