import { useEffect, useState } from 'react'
import { View } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Clipboard from 'expo-clipboard'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc, supabase } from '../../lib/supabase'
import { webUrl } from '../../lib/config'
import { CASE_STATES, LEVELS, OUTCOMES, HELPED, familyOf, timeAgo, typeLabel, shareLink, REPORT_TYPES } from '../../lib/format'
import { border, fonts, useTheme } from '../../theme'
import {
  Alert,
  AlertText,
  Button,
  Card,
  Chip,
  Cluster,
  Empty,
  Icon,
  Loading,
  Page,
  PageHeader,
  Row,
  Section,
  Signature,
  Stack,
  Stat,
  Stats,
  T,
  TextLink,
  motion,
} from '../../ui'

// Mirrors app/src/features/me/MePage.jsx. Change it there first, then here.

const LEVEL_ORDER = ['spotter', 'guardian', 'surveyor', 'verifier', 'steward']

export default function MePage() {
  const { ready, user, isAnonymous, isMember, impact, profile, orgs, isAdmin, signOut, refreshProfile } = useAuth()
  const reports = useQuery({ queryKey: ['my_reports', user?.id], enabled: Boolean(user), queryFn: () => rpc('my_reports') })
  useInviteClaim(profile, user, refreshProfile)

  if (!ready) return <Loading />
  if (!user) {
    return (
      <Page>
        <Empty
          icon="user"
          sleepy={false}
          title="Your impact lives here"
          action={
            <Cluster justify="center">
              <Button to="/report" icon="plus">
                Make a report
              </Button>
              <Button to="/signin" variant="ghost">
                Sign in
              </Button>
            </Cluster>
          }
        >
          Report without signing up. Every report gets a page that shows what happened next.
        </Empty>
      </Page>
    )
  }

  const level = profile?.level ?? 'spotter'
  const next = LEVEL_ORDER[LEVEL_ORDER.indexOf(level) + 1]
  const helped = Number(impact?.animals_helped ?? 0)
  const hardWeek = profile?.hard_cases_seen_week >= 5

  return (
    <Page
      onRefresh={() => {
        refreshProfile()
        reports.refetch()
      }}
      refreshing={reports.isRefetching}
    >
      <PageHeader
        eyebrow={LEVELS[level]?.name ?? 'Spotter'}
        title={profile?.display_name ? `Hi, ${profile.display_name}` : 'Your impact'}
        actions={
          <>
            <Button to="/me/settings" variant="ghost" icon="menu" size="sm">
              Settings
            </Button>
            {isMember && (
              <Button variant="ghost" size="sm" onPress={signOut}>
                Sign out
              </Button>
            )}
          </>
        }
      >
        {helped > 0
          ? `${helped} ${helped === 1 ? 'animal' : 'animals'} got help because of you.`
          : 'When an animal you reported gets help, it shows up here.'}
      </PageHeader>

      {isAnonymous && (
        <Section first>
          <Alert icon="user">
            <AlertText>
              You’re reporting without an account. <TextLink to="/signin">Add your email</TextLink> to keep your reports on any phone, confirm others’
              reports, and walk surveys.
            </AlertText>
          </Alert>
        </Section>
      )}
      {hardWeek && (
        <Section first={!isAnonymous}>
          <Alert icon="heart">
            You’ve seen a lot of hard cases this week. It’s okay to take a break; you can pause notifications in Settings. You can’t save every
            animal, and that’s okay.
          </Alert>
        </Section>
      )}

      <Section first={!isAnonymous && !hardWeek}>
        <Stats>
          <Stat icon="heart" value={helped} label="Animals helped" />
          <Stat icon="paw" value={impact?.reports ?? 0} label="Reports" />
          <Stat icon="check" value={impact?.confirmations ?? 0} label="Reports confirmed" />
          <Stat icon="route" value={impact?.km_walked ?? 0} label="Km surveyed" />
          <Stat icon="map" value={impact?.areas_measured ?? 0} label="Areas measured" />
          <Stat icon="clock" value={impact?.hours ?? 0} label="Verified hours" />
          {Number(impact?.thanks) > 0 && <Stat icon="star" value={impact.thanks} label="Thank-yous" />}
          {Number(impact?.invited_helped) > 0 && <Stat icon="users" value={impact.invited_helped} label="Helped by people you invited" />}
        </Stats>
      </Section>

      <Section>
        <Stack gap={24}>
          <Stack>
            <T v="h3" accessibilityRole="header">
              Your reports
            </T>
            {reports.isLoading && <Loading />}
            {reports.data?.length === 0 && (
              <Empty title="No reports yet" action={<Button to="/report">Report something</Button>}>
                Your reports and what happened to each animal will appear here.
              </Empty>
            )}
            <Stack gap={12}>
              {reports.data?.map((r) => {
                const good = r.outcome && HELPED.includes(r.outcome)
                return (
                  <Row
                    key={r.id}
                    to={`/r/${r.receipt_code}`}
                    icon={REPORT_TYPES[r.type]?.icon ?? 'paw'}
                    title={
                      <ReportTitle title={typeLabel(r.type, r.species)} meta={` · ${r.place_label ?? 'Nearby'} · ${timeAgo(r.created_at)}`} />
                    }
                    right={
                      <Chip status={good ? 'resolved' : familyOf(r.type)}>
                        {r.outcome ? OUTCOMES[r.outcome] : r.case_state ? CASE_STATES[r.case_state] : r.status === 'confirmed' ? 'Confirmed' : 'Recorded'}
                      </Chip>
                    }
                  />
                )
              })}
            </Stack>
          </Stack>

          <Stack>
            <Card style={{ gap: 16 }}>
              <T v="caption">Your level</T>
              <T v="h3" accessibilityRole="header">
                {LEVELS[level]?.name}
              </T>
              <T v="bodySm">Unlocked: {LEVELS[level]?.unlocks}.</T>
              {next && next !== 'steward' && (
                <T v="bodySm" muted>
                  Next, <T style={{ fontFamily: fonts.bodyBlack }}>{LEVELS[next].name}</T>: {LEVELS[next].how}.
                </T>
              )}
            </Card>

            {impact?.badges?.length > 0 && (
              <Card style={{ gap: 16 }}>
                <T v="h4" accessibilityRole="header">
                  Badges
                </T>
                {impact.badges.map((b) => (
                  <BadgeTile key={b.code} badge={b} />
                ))}
              </Card>
            )}

            {Number(impact?.hours) > 0 && <CertificateCard hours={impact.hours} name={profile?.display_name} orgs={orgs} />}

            <Card style={{ gap: 16 }}>
              <T v="h4" accessibilityRole="header">
                Do more
              </T>
              <View style={{ gap: 0 }} accessibilityRole="menu">
                <NavLink to="/inbox">Updates</NavLink>
                <NavLink to="/me/areas">Areas I follow</NavLink>
                {isMember && <NavLink to="/verify">Confirm reports near me</NavLink>}
                {isMember && <NavLink to="/survey">Survey walks</NavLink>}
                {isMember && <NavLink to="/patch">My patch (Guardian)</NavLink>}
                <NavLink to="/leaderboards">Leaderboards</NavLink>
                <NavLink to="/places">Clinics and vaccine centres</NavLink>
                {orgs.length > 0 ? <NavLink to="/org">My team’s cases</NavLink> : isMember && <NavLink to="/org/new">Register a rescue team or NGO</NavLink>}
                {isAdmin && <NavLink to="/admin">Admin</NavLink>}
                <NavLink to="/about">About PawMap</NavLink>
              </View>
            </Card>

            {isMember && <InviteCard userId={user.id} />}
          </Stack>
        </Stack>
      </Section>
    </Page>
  )
}

/** Row title with the meta inline after it, like the web's `pm-row__title` + `pm-row__meta` spans. */
function ReportTitle({ title, meta }) {
  const { c } = useTheme()
  return (
    <T style={{ fontFamily: fonts.bodyBlack }}>
      {title}
      <T v="bodySm" style={{ fontFamily: fonts.body, color: c.textMuted }}>
        {meta}
      </T>
    </T>
  )
}

/** A link in the "Do more" list, padded to a full tap target. */
function NavLink({ to, children }) {
  return (
    <View style={{ minHeight: 44, justifyContent: 'center' }}>
      <TextLink to={to}>{children}</TextLink>
    </View>
  )
}

/** `pm-badge-tile`: the icon sits on the sunset bands. */
function BadgeTile({ badge }) {
  const { c } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: border.thin,
          borderColor: c.outline,
        }}
      >
        <Signature style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        <Icon name={badge.icon} color={c.text} />
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: fonts.bodyBlack }}>{badge.name}</T>
        <T v="bodySm" muted>
          {badge.description}
        </T>
      </View>
    </View>
  )
}

function CertificateCard({ hours, name, orgs }) {
  const [busy, setBusy] = useState(false)
  const download = async () => {
    setBusy(true)
    try {
      const { downloadCertificate } = await import('./certificate')
      await downloadCertificate({
        name: name || 'PawMap volunteer',
        hours,
        orgName: orgs.find((o) => o.status === 'verified')?.name ?? 'PawMap',
        issuedOn: new Date().toISOString(),
      })
    } catch (e) {
      motion.toast(e.message || 'Couldn’t make the certificate')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card style={{ gap: 16 }}>
      <T v="h4" accessibilityRole="header">
        Volunteer hours
      </T>
      <T v="bodySm">{hours} verified hours. Download a certificate to share or submit for community-service credit.</T>
      <Button size="sm" variant="ghost" icon="star" busy={busy} onPress={download}>
        Download certificate
      </Button>
    </Card>
  )
}

function InviteCard({ userId }) {
  const url = webUrl(`/?invite=${userId}`)
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(url)
      motion.toast('Invite link copied')
    } catch {
      motion.toast(url)
    }
  }
  return (
    <Card variant="flat" style={{ gap: 16 }}>
      <T v="h4" accessibilityRole="header">
        Bring a friend
      </T>
      <T v="bodySm">When someone you invite helps an animal, you’ll see it here.</T>
      <Button size="sm" variant="ghost" icon="users" onPress={copy}>
        Copy invite link
      </Button>
    </Card>
  )
}

/** Links a new member to whoever invited them (stored from ?invite= on first visit). */
function useInviteClaim(profile, user, refresh) {
  useEffect(() => {
    if (!profile || !user || profile.invited_by) return
    let live = true
    AsyncStorage.getItem('pm-invite').then((inviter) => {
      if (!live || !inviter || inviter === user.id) return
      supabase
        .from('profiles')
        .update({ invited_by: inviter })
        .eq('id', user.id)
        .then(() => {
          AsyncStorage.removeItem('pm-invite')
          refresh()
        })
    })
    return () => {
      live = false
    }
  }, [profile, user, refresh])
}
