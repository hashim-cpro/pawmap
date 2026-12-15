import { Link, NavLink, Outlet, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { ORG_KINDS } from '../../lib/format'
import { useAuth } from '../../lib/auth'
import { Alert, Button, Chip, Empty, ErrorBox, Loading, Page } from '../../ui'
import { OrgStatusChip } from './OrgBits'
import { useOrgRole } from './shared'
import './org.css'

const TABS = [
  { to: '', label: 'Cases', end: true },
  { to: 'dashboard', label: 'Dashboard' },
  { to: 'planner', label: 'Planner' },
  { to: 'log', label: 'Team log' },
  { to: 'coverage', label: 'Coverage' },
  { to: 'team', label: 'Team' },
  { to: 'exports', label: 'Exports' },
  { to: 'report', label: 'Donor report' },
]

export default function OrgLayout() {
  const { orgId } = useParams()
  const { ready, user } = useAuth()
  const { role } = useOrgRole(orgId)

  const q = useQuery({
    queryKey: ['org', orgId],
    enabled: Boolean(user),
    queryFn: async () =>
      unwrap(
        await supabase
          .from('orgs')
          .select('id, name, kind, status, about, phone, website, legal_partner, public_progress, created_at')
          .eq('id', orgId)
          .maybeSingle(),
      ),
  })

  if (!ready || (user && q.isLoading)) return <Loading />
  if (!user) {
    return (
      <Page narrow>
        <Empty title="Sign in to see this organisation" icon="user" action={<Button to="/signin">Sign in</Button>} />
      </Page>
    )
  }
  if (q.error) {
    return (
      <Page narrow>
        <ErrorBox error={q.error} retry={q.refetch} />
      </Page>
    )
  }
  const org = q.data
  if (!org) {
    return (
      <Page narrow>
        <Empty title="We couldn’t find this organisation" icon="building" action={<Button to="/org">Your organisations</Button>}>
          It may not exist, or you may not be a member of it.
        </Empty>
      </Page>
    )
  }

  const tabs = org.legal_partner ? [...TABS, { to: 'evidence', label: 'Evidence' }] : TABS

  return (
    <Page>
      <div className="pm-org-header">
        <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-1)', flex: 1, minWidth: 0 }}>
          <Link to="/org" className="pm-caption">
            Your organisations
          </Link>
          <h1 className="pm-h2 pm-org-header__name">{org.name}</h1>
          <div className="pm-org-header__meta">
            <span className="pm-muted">{ORG_KINDS[org.kind] ?? org.kind}</span>
            <OrgStatusChip status={org.status} />
            {org.legal_partner && <Chip status="evidence" icon="shield">Legal partner</Chip>}
            {role && <span className="pm-caption pm-muted">You are {role === 'team' ? 'field team' : `a ${role}`}</span>}
          </div>
        </div>
        {org.public_progress && (org.status === 'verified' || org.status === 'demo') && (
          <Button variant="ghost" size="sm" icon="megaphone" to={`/progress/${org.id}`}>
            Public progress page
          </Button>
        )}
      </div>

      {org.status === 'demo' && (
        <Alert icon="star" className="pm-section">
          This is a <b>demo organisation</b> with sample data. Everything it shows publicly is labelled as a sample.
        </Alert>
      )}
      {org.status === 'pending' && (
        <Alert kind="warning" icon="clock">
          <b>Waiting for vetting.</b> You can set up your coverage area and add your team now. Cases, exact locations and
          dashboards switch on once a PawMap admin has checked your organisation.
        </Alert>
      )}
      {org.status === 'rejected' && (
        <Alert kind="error" icon="alert">
          This organisation wasn’t approved. If you think that’s a mistake, contact PawMap.
        </Alert>
      )}

      <nav className="pm-tabs pm-no-print" aria-label="Organisation sections" style={{ marginTop: 'var(--pm-space-4)' }}>
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end}>
            {t.label}
          </NavLink>
        ))}
      </nav>

      <Outlet context={{ org }} />
    </Page>
  )
}
