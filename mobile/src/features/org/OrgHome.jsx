// Mirrors app/src/features/org/OrgHome.jsx. Change it there first, then here.
import { View } from 'react-native'
import { useAuth } from '../../lib/auth'
import { ORG_KINDS } from '../../lib/format'
import { Alert, AlertText, Button, Empty, Icon, Loading, Page, PageHeader, Row, TextLink } from '../../ui'
import { OrgStatusChip } from './OrgBits'

const ROLE_LABEL = { admin: 'Admin', responder: 'Responder', team: 'Field team', volunteer: 'Volunteer', viewer: 'Viewer' }

export default function OrgHome() {
  const { ready, user, isMember, orgs, impact, refreshProfile } = useAuth()

  if (!ready || (user && !impact)) return <Loading />

  const pending = orgs.filter((o) => o.status === 'pending')

  return (
    <Page onRefresh={refreshProfile} refreshing={false}>
      <PageHeader
        eyebrow="For NGOs, rescuers, vets and city teams"
        title="Your organisations"
        actions={
          isMember && (
            <Button icon="plus" to="/org/new">
              Register an organisation
            </Button>
          )
        }
      >
        One place for your case inbox, coverage area, team log, dashboards and reports.
      </PageHeader>

      <View style={{ gap: 16 }}>
        {!isMember && (
          <Alert kind="warning" icon="user">
            <AlertText kind="warning">
              Sign in with your email to register or join an organisation. <TextLink to="/signin">Sign in</TextLink>
            </AlertText>
          </Alert>
        )}

        {pending.length > 0 && (
          <Alert icon="clock">
            Organisations waiting for vetting can set up their coverage and team, but they won’t receive cases or see exact
            locations until a PawMap admin checks they are real. This protects animals and the people who report them. We
            usually check within a few days.
          </Alert>
        )}

        {isMember && orgs.length === 0 && (
          <Empty
            title="You’re not part of an organisation yet"
            icon="building"
            action={
              <Button to="/org/new" icon="plus">
                Register an organisation
              </Button>
            }
          >
            If your team already uses PawMap, ask its admin to add you using your email address.
          </Empty>
        )}
      </View>

      {orgs.length > 0 && (
        <View style={{ gap: 12, marginTop: 40 }}>
          {orgs.map((o) => (
            <Row
              key={o.id}
              to={`/org/${o.id}`}
              icon="building"
              title={o.name}
              meta={`${ORG_KINDS[o.kind] ?? o.kind} · You are: ${ROLE_LABEL[o.role] ?? o.role}${o.legal_partner ? ' · Legal partner' : ''}`}
              right={<Icon name="arrow" />}
            >
              <View style={{ marginTop: 4 }}>
                <OrgStatusChip status={o.status} />
              </View>
            </Row>
          ))}
        </View>
      )}
    </Page>
  )
}
