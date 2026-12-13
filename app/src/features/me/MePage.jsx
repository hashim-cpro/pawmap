import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc, supabase } from '../../lib/supabase'
import { CASE_STATES, LEVELS, OUTCOMES, HELPED, familyOf, timeAgo, typeLabel, REPORT_TYPES } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Chip, Empty, Icon, Loading, Page, PageHeader, Stat } from '../../ui'

const LEVEL_ORDER = ['spotter', 'guardian', 'surveyor', 'verifier', 'steward']

export default function MePage() {
  const { ready, user, isAnonymous, isMember, impact, profile, orgs, isAdmin, signOut, refreshProfile } = useAuth()
  const reports = useQuery({ queryKey: ['my_reports', user?.id], enabled: Boolean(user), queryFn: () => rpc('my_reports') })
  useInviteClaim(profile, user, refreshProfile)

  if (!ready) return <Loading />
  if (!user) {
    return (
      <Page narrow>
        <Empty
          icon="user"
          sleepy={false}
          title="Your impact lives here"
          action={
            <div className="pm-cluster">
              <Button to="/report" icon="plus">
                Make a report
              </Button>
              <Button to="/signin" variant="ghost">
                Sign in
              </Button>
            </div>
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

  return (
    <Page>
      <PageHeader
        eyebrow={LEVELS[level]?.name ?? 'Spotter'}
        title={profile?.display_name ? `Hi, ${profile.display_name}` : 'Your impact'}
        actions={
          <>
            <Button to="/me/settings" variant="ghost" icon="menu" size="sm">
              Settings
            </Button>
            {isMember && (
              <Button variant="ghost" size="sm" onClick={signOut}>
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
        <Alert icon="user" className="pm-section">
          You’re reporting without an account. <Link to="/signin">Add your email</Link> to keep your reports on any phone, confirm others’ reports, and
          walk surveys.
        </Alert>
      )}
      {profile?.hard_cases_seen_week >= 5 && (
        <Alert icon="heart" className="pm-section">
          You’ve seen a lot of hard cases this week. It’s okay to take a break; you can pause notifications in Settings. You can’t save every animal,
          and that’s okay.
        </Alert>
      )}

      <section className="pm-section">
        <div className="pm-stats">
          <Stat icon="heart" value={helped} label="Animals helped" />
          <Stat icon="paw" value={impact?.reports ?? 0} label="Reports" />
          <Stat icon="check" value={impact?.confirmations ?? 0} label="Reports confirmed" />
          <Stat icon="route" value={impact?.km_walked ?? 0} label="Km surveyed" />
          <Stat icon="map" value={impact?.areas_measured ?? 0} label="Areas measured" />
          <Stat icon="clock" value={impact?.hours ?? 0} label="Verified hours" />
          {Number(impact?.thanks) > 0 && <Stat icon="star" value={impact.thanks} label="Thank-yous" />}
          {Number(impact?.invited_helped) > 0 && <Stat icon="users" value={impact.invited_helped} label="Helped by people you invited" />}
        </div>
      </section>

      <div className="pm-two-col pm-section">
        <section className="pm-stack">
          <h2 className="pm-h3">Your reports</h2>
          {reports.isLoading && <Loading />}
          {reports.data?.length === 0 && (
            <Empty title="No reports yet" action={<Button to="/report">Report something</Button>}>
              Your reports and what happened to each animal will appear here.
            </Empty>
          )}
          <ul className="pm-list">
            {reports.data?.map((r) => {
              const good = r.outcome && HELPED.includes(r.outcome)
              return (
                <li key={r.id}>
                  <Link to={`/r/${r.receipt_code}`} className="pm-row">
                    <span className="pm-row__icon">
                      <Icon name={REPORT_TYPES[r.type]?.icon ?? 'paw'} />
                    </span>
                    <span className="pm-row__main">
                      <span className="pm-row__title">{typeLabel(r.type, r.species)}</span>
                      <span className="pm-row__meta">
                        {' '}
                        · {r.place_label ?? 'Nearby'} · {timeAgo(r.created_at)}
                      </span>
                    </span>
                    <Chip status={good ? 'resolved' : familyOf(r.type)}>
                      {r.outcome ? OUTCOMES[r.outcome] : r.case_state ? CASE_STATES[r.case_state] : r.status === 'confirmed' ? 'Confirmed' : 'Recorded'}
                    </Chip>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>

        <aside className="pm-stack">
          <Card className="pm-stack">
            <span className="pm-caption">Your level</span>
            <h2 className="pm-h3">{LEVELS[level]?.name}</h2>
            <p className="pm-body-sm">Unlocked: {LEVELS[level]?.unlocks}.</p>
            {next && next !== 'steward' && (
              <p className="pm-body-sm pm-muted">
                Next, <b>{LEVELS[next].name}</b>: {LEVELS[next].how}.
              </p>
            )}
          </Card>

          {impact?.badges?.length > 0 && (
            <Card className="pm-stack">
              <h2 className="pm-h4">Badges</h2>
              {impact.badges.map((b) => (
                <div key={b.code} className="pm-badge-tile">
                  <span className="pm-row__icon">
                    <Icon name={b.icon} />
                  </span>
                  <div>
                    <b>{b.name}</b>
                    <div className="pm-body-sm pm-muted">{b.description}</div>
                  </div>
                </div>
              ))}
            </Card>
          )}

          {Number(impact?.hours) > 0 && <CertificateCard hours={impact.hours} name={profile?.display_name} orgs={orgs} />}

          <Card className="pm-stack">
            <h2 className="pm-h4">Do more</h2>
            <nav className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
              <Link to="/inbox">Updates</Link>
              <Link to="/me/areas">Areas I follow</Link>
              {isMember && <Link to="/verify">Confirm reports near me</Link>}
              {isMember && <Link to="/survey">Survey walks</Link>}
              {isMember && <Link to="/patch">My patch (Guardian)</Link>}
              <Link to="/leaderboards">Leaderboards</Link>
              <Link to="/places">Clinics and vaccine centres</Link>
              {orgs.length > 0 ? <Link to="/org">My team’s cases</Link> : isMember && <Link to="/org/new">Register a rescue team or NGO</Link>}
              {isAdmin && <Link to="/admin">Admin</Link>}
              <Link to="/about">About PawMap</Link>
            </nav>
          </Card>

          {isMember && <InviteCard userId={user.id} />}
        </aside>
      </div>
    </Page>
  )
}

function CertificateCard({ hours, name, orgs }) {
  const [busy, setBusy] = useState(false)
  const download = async () => {
    setBusy(true)
    try {
      const { downloadCertificate } = await import('../org/pdf/certificate')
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
    <Card className="pm-stack">
      <h2 className="pm-h4">Volunteer hours</h2>
      <p className="pm-body-sm">{hours} verified hours. Download a certificate to share or submit for community-service credit.</p>
      <Button size="sm" variant="ghost" icon="star" busy={busy} onClick={download}>
        Download certificate
      </Button>
    </Card>
  )
}

function InviteCard({ userId }) {
  const url = `${window.location.origin}/?invite=${userId}`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      motion.toast('Invite link copied')
    } catch {
      motion.toast(url)
    }
  }
  return (
    <Card variant="flat" className="pm-stack">
      <h2 className="pm-h4">Bring a friend</h2>
      <p className="pm-body-sm">When someone you invite helps an animal, you’ll see it here.</p>
      <Button size="sm" variant="ghost" icon="users" onClick={copy}>
        Copy invite link
      </Button>
    </Card>
  )
}

/** Links a new member to whoever invited them (stored from ?invite= on first visit). */
function useInviteClaim(profile, user, refresh) {
  useEffect(() => {
    const inviter = localStorage.getItem('pm-invite')
    if (!profile || !user || profile.invited_by || !inviter || inviter === user.id) return
    supabase
      .from('profiles')
      .update({ invited_by: inviter })
      .eq('id', user.id)
      .then(() => {
        localStorage.removeItem('pm-invite')
        refresh()
      })
  }, [profile, user, refresh])
}
