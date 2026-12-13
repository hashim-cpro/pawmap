import { Link } from 'react-router'
import { useAuth } from '../../lib/auth'
import { ORG_KINDS } from '../../lib/format'
import { Alert, Button, Empty, Icon, Loading, Page, PageHeader } from '../../ui'
import { OrgStatusChip } from './OrgBits'
import './org.css'

const ROLE_LABEL = { admin: 'Admin', responder: 'Responder', team: 'Field team', volunteer: 'Volunteer', viewer: 'Viewer' }

export default function OrgHome() {
  const { ready, user, isMember, orgs, impact } = useAuth()

  if (!ready || (user && !impact)) return <Loading />

  const pending = orgs.filter((o) => o.status === 'pending')

  return (
    <Page narrow>
      <PageHeader
        eyebrow="For NGOs, rescuers, vets and city teams"
        title="Your organisations"
        actions={isMember && <Button icon="plus" to="/org/new">Register an organisation</Button>}
      >
        One place for your case inbox, coverage area, team log, dashboards and reports.
      </PageHeader>

      {!isMember && (
        <Alert kind="warning" icon="user">
          Sign in with your email to register or join an organisation.{' '}
          <Link to="/signin">Sign in</Link>
        </Alert>
      )}

      {pending.length > 0 && (
        <Alert icon="clock">
          Organisations waiting for vetting can set up their coverage and team, but they won’t receive cases or see
          exact locations until a PawMap admin checks they are real. This protects animals and the people who report
          them. We usually check within a few days.
        </Alert>
      )}

      {isMember && orgs.length === 0 && (
        <Empty
          title="You’re not part of an organisation yet"
          icon="building"
          action={<Button to="/org/new" icon="plus">Register an organisation</Button>}
        >
          If your team already uses PawMap, ask its admin to add you using your email address.
        </Empty>
      )}

      {orgs.length > 0 && (
        <ul className="pm-list pm-section">
          {orgs.map((o) => (
            <li key={o.id}>
              <Link className="pm-row" to={`/org/${o.id}`}>
                <span className="pm-row__icon">
                  <Icon name="building" />
                </span>
                <div className="pm-row__main">
                  <div className="pm-row__title">{o.name}</div>
                  <div className="pm-row__meta">
                    {ORG_KINDS[o.kind] ?? o.kind} · You are: {ROLE_LABEL[o.role] ?? o.role}
                    {o.legal_partner ? ' · Legal partner' : ''}
                  </div>
                </div>
                <OrgStatusChip status={o.status} />
                <Icon name="arrow" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
