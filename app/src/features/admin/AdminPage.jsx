import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { Alert, Button, Card, Empty, ErrorBox, Loading, Page, PageHeader } from '../../ui'
import HealthTab from './HealthTab'
import OrgsTab from './OrgsTab'
import PlacesTab from './PlacesTab'
import ModerationTab from './ModerationTab'
import PeopleTab from './PeopleTab'
import DemoTab from './DemoTab'
import CountryTab from './CountryTab'
import AuditTab from './AuditTab'
import './admin.css'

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
  const [params, setParams] = useSearchParams()

  if (!ready || (user && !impact)) {
    return (
      <Page narrow>
        <Loading label="Checking your access" />
      </Page>
    )
  }
  if (!isAdmin) return <NotAdmin signedIn={Boolean(user) && !isAnonymous} />

  const current = TABS.find((t) => t.id === params.get('tab')) ?? TABS[0]
  const Current = current.Component

  return (
    <Page>
      <PageHeader eyebrow="Admin" title="Run PawMap">
        Vetting, moderation and health checks. Every change here is written to the audit log.
      </PageHeader>
      <nav className="pm-tabs" aria-label="Admin sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={t.id === current.id ? 'is-active' : undefined}
            aria-current={t.id === current.id ? 'page' : undefined}
            onClick={() => setParams({ tab: t.id }, { replace: true })}
          >
            {t.label}
          </button>
        ))}
      </nav>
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
      <Page narrow>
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
    <Page narrow>
      <PageHeader eyebrow="Admin" title="Admins only">
        You’re signed in, but this account isn’t an admin.
      </PageHeader>
      <Card className="pm-stack">
        <h2 className="pm-h3">Setting up a new PawMap?</h2>
        <p>
          The very first person to claim admin becomes the admin. This only works while nobody is admin yet, so it is safe to
          leave here: once someone has claimed it, the button does nothing.
        </p>
        <p className="pm-body-sm pm-muted">
          Admins can verify organisations, which lets their members see exact report locations in their area. Only claim this
          if you are setting up this PawMap.
        </p>
        <ErrorBox error={error} />
        {refused ? (
          <Alert kind="warning" icon="alert">
            PawMap already has an admin. Ask them if you need access.
          </Alert>
        ) : (
          <Button icon="shield" busy={busy} onClick={claim}>
            Claim admin
          </Button>
        )}
      </Card>
    </Page>
  )
}
