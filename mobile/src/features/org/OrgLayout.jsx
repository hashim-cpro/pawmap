// Mirrors app/src/features/org/OrgLayout.jsx. Change it there first, then here.
//
// On the web the header and tabs sit above an <Outlet/>. Here the layout loads
// the organisation, handles the signed-out / missing states and renders the
// tab's screen in a <Slot/>. Each tab screen wraps itself in <OrgPage>, which
// draws the same header and tabs at the top of its scroll view, so the whole
// page scrolls together like the web.
import { useState } from 'react'
import { View } from 'react-native'
import { Slot, router, useLocalSearchParams, usePathname } from 'expo-router'
import { useQuery } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { ORG_KINDS } from '../../lib/format'
import { useAuth } from '../../lib/auth'
import { Alert, AlertText, Button, Chip, Empty, ErrorBox, Loading, Page, T, Tabs, TextLink } from '../../ui'
import { B, OrgStatusChip } from './OrgBits'
import { OrgContext, useOrg, useOrgRole } from './shared'

const TABS = [
  { to: '', label: 'Cases' },
  { to: 'dashboard', label: 'Dashboard' },
  { to: 'planner', label: 'Planner' },
  { to: 'log', label: 'Team log' },
  { to: 'coverage', label: 'Coverage' },
  { to: 'team', label: 'Team' },
  { to: 'exports', label: 'Exports' },
  { to: 'report', label: 'Donor report' },
]

export default function OrgLayout() {
  const { orgId } = useLocalSearchParams()
  const { ready, user } = useAuth()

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
      <Page>
        <Empty title="Sign in to see this organisation" icon="user" action={<Button to="/signin">Sign in</Button>} />
      </Page>
    )
  }
  if (q.error) {
    return (
      <Page>
        <ErrorBox error={q.error} retry={q.refetch} />
      </Page>
    )
  }
  const org = q.data
  if (!org) {
    return (
      <Page>
        <Empty title="We couldn’t find this organisation" icon="building" action={<Button to="/org">Your organisations</Button>}>
          It may not exist, or you may not be a member of it.
        </Empty>
      </Page>
    )
  }

  return (
    <OrgContext.Provider value={{ org, refetchOrg: q.refetch }}>
      <Slot />
    </OrgContext.Provider>
  )
}

/** The organisation header, status alerts and section tabs. */
function OrgHeader() {
  const { org } = useOrg()
  const { role } = useOrgRole(org.id)
  const pathname = usePathname()
  const current = pathname.split('/').filter(Boolean)[2] ?? ''
  const tabs = org.legal_partner ? [...TABS, { to: 'evidence', label: 'Evidence' }] : TABS

  return (
    <View>
      <View style={{ gap: 12, marginBottom: 16 }}>
        <View style={{ gap: 4 }}>
          <TextLink to="/org" caption style={{ alignSelf: 'flex-start' }}>
            Your organisations
          </TextLink>
          <T v="h2" accessibilityRole="header">
            {org.name}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <T muted>{ORG_KINDS[org.kind] ?? org.kind}</T>
            <OrgStatusChip status={org.status} />
            {org.legal_partner && (
              <Chip status="evidence" icon="shield">
                Legal partner
              </Chip>
            )}
            {role && <T v="caption">You are {role === 'team' ? 'field team' : `a ${role}`}</T>}
          </View>
        </View>
        {org.public_progress && (org.status === 'verified' || org.status === 'demo') && (
          <Button variant="ghost" size="sm" icon="megaphone" to={`/progress/${org.id}`}>
            Public progress page
          </Button>
        )}
      </View>

      <View style={{ gap: 12 }}>
        {org.status === 'demo' && (
          <Alert icon="star">
            <AlertText>
              This is a <B>demo organisation</B> with sample data. Everything it shows publicly is labelled as a sample.
            </AlertText>
          </Alert>
        )}
        {org.status === 'pending' && (
          <Alert kind="warning" icon="clock">
            <AlertText kind="warning">
              <B>Waiting for vetting.</B> You can set up your coverage area and add your team now. Cases, exact locations and
              dashboards switch on once a PawMap admin has checked your organisation.
            </AlertText>
          </Alert>
        )}
        {org.status === 'rejected' && (
          <Alert kind="error" icon="alert">
            This organisation wasn’t approved. If you think that’s a mistake, contact PawMap.
          </Alert>
        )}
      </View>

      <View accessibilityLabel="Organisation sections" style={{ marginTop: 16 }}>
        <Tabs
          items={tabs.map((t) => ({ value: t.to, label: t.label }))}
          value={current}
          onChange={(to) => {
            if (to !== current) router.replace(to ? `/org/${org.id}/${to}` : `/org/${org.id}`)
          }}
        />
      </View>
    </View>
  )
}

/**
 * The frame every organisation tab draws itself in: the shared header and
 * tabs, then the screen. Pull to refresh reloads the organisation and calls
 * the screen's own `onRefresh`.
 */
export function OrgPage({ children, onRefresh, footer }) {
  const { refetchOrg } = useOrg()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([refetchOrg?.(), onRefresh?.()])
    } finally {
      setRefreshing(false)
    }
  }
  return (
    <Page onRefresh={refresh} refreshing={refreshing} footer={footer}>
      <OrgHeader />
      {children}
    </Page>
  )
}
