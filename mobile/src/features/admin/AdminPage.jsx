import { useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { Alert, Button, Card, Empty, ErrorBox, Loading, Page, PageHeader, T, Tabs } from '../../ui'
import HealthTab from './HealthTab'
import OrgsTab from './OrgsTab'
import PlacesTab from './PlacesTab'
import ModerationTab from './ModerationTab'
import PeopleTab from './PeopleTab'
import DemoTab from './DemoTab'
import CountryTab from './CountryTab'
import AuditTab from './AuditTab'

// Mirrors app/src/features/admin/AdminPage.jsx. Change it there first, then here.

const TABS = [
  { id: 'health', label: 'Health', Component: HealthTab },
  { id: 'orgs', label: 'Organisations', Component: OrgsTab },
  { id: 'places', label: 'Places', Component: PlacesTab },
  { id: 'moderation', label: 'Moderation', Component: ModerationTab },
  { id: 'people', label: 'People', Component: PeopleTab },
  { id: 'demo', label: 'Demo data', Component: DemoTab },
  { id: 'countries', label: 'Country settings', Component: CountryTab },
  { id: 'audit', label: 'Audit log', Component: AuditTab },
]

export default function AdminPage() {
  const { ready, user, isAnonymous, isAdmin, impact } = useAuth()
  const params = useLocalSearchParams()

  if (!ready || (user && !impact)) {
    return (
      <Page>
        <Loading label="Checking your access" />
      </Page>
    )
  }
  if (!isAdmin) return <NotAdmin signedIn={Boolean(user) && !isAnonymous} />

  const current = TABS.find((t) => t.id === params.tab) ?? TABS[0]
  const Current = current.Component

  return (
    <Page>
      <PageHeader eyebrow="Admin" title="Run PawMap">
        Vetting, moderation and health checks. Every change here is written to the audit log.
      </PageHeader>
      <Tabs
        items={TABS.map((t) => ({ value: t.id, label: t.label }))}
        value={current.id}
        onChange={(tab) => router.setParams({ tab })}
      />
      <Current />
    </Page>
  )
}

function NotAdmin({ signedIn }) {
  const { refreshProfile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [refused, setRefused] = useState(false)

  if (!signedIn) {
    return (
      <Page>
        <Empty
          title="Admins only"
          icon="shield"
          action={
            <Button to="/signin" icon="user">
              Sign in with email
            </Button>
          }
        >
          This area is for the people who vet partners and look after PawMap. Sign in with your email to continue.
        </Empty>
      </Page>
    )
  }

  async function claim() {
    setBusy(true)
    setError(null)
    try {
      const ok = await rpc('claim_first_admin')
      if (ok) await refreshProfile()
      else setRefused(true)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page>
      <PageHeader eyebrow="Admin" title="Admins only">
        You’re signed in, but this account isn’t an admin.
      </PageHeader>
      <Card style={{ gap: 16 }}>
        <T v="h3" accessibilityRole="header">
          Setting up a new PawMap?
        </T>
        <T>
          The very first person to claim admin becomes the admin. This only works while nobody is admin yet, so it is safe to
          leave here: once someone has claimed it, the button does nothing.
        </T>
        <T v="bodySm" muted>
          Admins can verify organisations, which lets their members see exact report locations in their area. Only claim this
          if you are setting up this PawMap.
        </T>
        <ErrorBox error={error} />
        {refused ? (
          <Alert kind="warning" icon="alert">
            PawMap already has an admin. Ask them if you need access.
          </Alert>
        ) : (
          <Button icon="shield" busy={busy} onPress={claim}>
            Claim admin
          </Button>
        )}
      </Card>
    </Page>
  )
}
