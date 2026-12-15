import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { lastPosition } from '../../lib/geo'
import { ORG_KINDS, num, pct } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Check, Chip, Empty, ErrorBox, Field, Icon, Input, Loading, Page, PageHeader, Skeleton } from '../../ui'
import { NeedAccount } from './shared'

export default function LeaderboardsPage() {
  const { ready, isMember, isAnonymous } = useAuth()
  if (!ready) return <Page narrow><Loading /></Page>
  if (!isMember) {
    return (
      <Page narrow>
        <PageHeader eyebrow="Community" title="Leaderboards" />
        <NeedAccount anonymous={isAnonymous} title="Sign in to see the boards">
          Leaderboards are opt-in and count only verified work.
        </NeedAccount>
      </Page>
    )
  }
  return <Boards />
}

function Boards() {
  const pos = lastPosition()
  const lng = pos?.lng ?? null
  const lat = pos?.lat ?? null
  const q = useQuery({
    queryKey: ['leaderboards', lng, lat],
    queryFn: () => rpc('get_leaderboards', { lng, lat }),
  })
  const data = q.data

  return (
    <Page narrow>
      <PageHeader eyebrow="Community" title="Leaderboards">
        {data?.season ? `Season: ${data.season}. Everyone starts fresh each month.` : 'Monthly seasons, so newcomers can win too.'}
      </PageHeader>

      <OptIn />

      {q.isLoading && <Skeleton lines={5} />}
      <ErrorBox error={q.error} retry={q.refetch} />

      {data && (
        <>
          <section className="pm-section">
            <h2 className="pm-h3 pm-section__title">Your area: most improved</h2>
            <p className="pm-muted pm-body-sm" style={{ marginBottom: 'var(--pm-space-3)' }}>
              Neighbourhoods near you whose share of vaccinated dogs went up in the last 30 days. This is the board that matters most: it belongs
              to everyone who lives there.
            </p>
            {data.areas?.length ? (
              <ol className="pm-list">
                {data.areas.map((a, i) => (
                  <li key={a.area_id}>
                    <Link className="pm-row" to={`/area/${a.area_id}`}>
                      <span className="pm-rank">{i + 1}</span>
                      <div className="pm-row__main">
                        <div className="pm-row__title">{a.name || `Area ${a.area_id}`}</div>
                        <div className="pm-row__meta">Now {pct(a.coverage)} marked{Number(a.coverage) >= 70 ? ' · past the 70% target' : ''}</div>
                      </div>
                      <span className="pm-gain">+{Number(a.gain).toFixed(1)} pts</span>
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty icon="route" title="No change measured yet" action={<Button to="/survey" variant="teal" icon="route">About survey walks</Button>}>
                Areas move up when survey walks show more marked dogs. A walk near you this month could put your area on the board.
              </Empty>
            )}
          </section>

          <section className="pm-section">
            <h2 className="pm-h3 pm-section__title">Teams</h2>
            {data.teams?.length ? (
              <ol className="pm-list">
                {data.teams.map((t, i) => (
                  <li key={`${t.name}-${i}`} className="pm-row">
                    <span className="pm-rank">{i + 1}</span>
                    <div className="pm-row__main">
                      <div className="pm-row__title">
                        {t.name}
                        {t.demo && <> <Chip>Demo</Chip></>}
                      </div>
                      <div className="pm-row__meta">
                        {ORG_KINDS[t.kind] ?? 'Team'} · {num(t.members)} member{Number(t.members) === 1 ? '' : 's'}
                      </div>
                    </div>
                    <span className="pm-row__score">{num(t.score)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="pm-muted">No team has scored yet this season. Universities, NGOs and rescue teams appear here once their members do verified work.</p>
            )}
          </section>

          <section className="pm-section">
            <h2 className="pm-h3 pm-section__title">People near your rank</h2>
            {data.me ? (
              <p className="pm-muted pm-body-sm" style={{ marginBottom: 'var(--pm-space-3)' }}>
                You have {num(data.me.score)} points this season.
                {!data.me.opted_in && ' Only you can see your own row until you join the board.'}
              </p>
            ) : (
              <p className="pm-muted pm-body-sm" style={{ marginBottom: 'var(--pm-space-3)' }}>
                You haven’t scored yet this season. A confirmed sighting or a survey walk is a good start.
              </p>
            )}
            {data.nearby?.length ? (
              <ol className="pm-list">
                {data.nearby.map((p) => (
                  <li key={`${p.rank}-${p.name}-${p.is_me}`} className={p.is_me ? 'pm-row is-me' : 'pm-row'}>
                    <span className="pm-rank">{p.rank}</span>
                    <div className="pm-row__main">
                      <div className="pm-row__title">{p.is_me ? `${p.name} (you)` : p.name}</div>
                      <div className="pm-row__meta">{breakdown(p)}</div>
                    </div>
                    <span className="pm-row__score">{num(p.score)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="pm-muted">Nobody nearby has joined the board yet this season.</p>
            )}
          </section>
        </>
      )}

      <section className="pm-section">
        <Card className="pm-stack">
          <h2 className="pm-h4">What counts</h2>
          <ul className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)', margin: 0, paddingInlineStart: '1.2em' }}>
            <li><b>Verified sightings</b>: 1 point each, once someone else or a responder confirms them.</li>
            <li><b>Survey walks</b>: 3 points per km, once a reviewer approves the walk.</li>
            <li><b>Cases resolved</b>: 3 points each, for responders.</li>
            <li><b>People you invited</b>: 2 points when their reports turn out to be real.</li>
          </ul>
          <Alert icon="heart">
            Reports of injured animals, bites and cruelty <b>never</b> count. We don’t want anyone to go looking for suffering. Those reports still
            matter enormously; they just aren’t a game.
          </Alert>
        </Card>
      </section>
    </Page>
  )
}

function breakdown(p) {
  const parts = []
  if (Number(p.sightings)) parts.push(`${p.sightings} sighting${Number(p.sightings) === 1 ? '' : 's'}`)
  if (Number(p.km)) parts.push(`${p.km} km walked`)
  if (Number(p.resolved)) parts.push(`${p.resolved} resolved`)
  if (Number(p.invites)) parts.push(`${p.invites} invited`)
  return parts.join(' · ') || 'Just getting started'
}

function OptIn() {
  const { profile } = useAuth()
  if (!profile) return <Skeleton lines={2} />
  // Re-mount with fresh values whenever the saved profile changes.
  return <OptInForm key={`${profile.leaderboard_opt_in}-${profile.public_name ?? ''}`} profile={profile} />
}

function OptInForm({ profile }) {
  const { user, refreshProfile } = useAuth()
  const qc = useQueryClient()
  const [optIn, setOptIn] = useState(Boolean(profile.leaderboard_opt_in))
  const [name, setName] = useState(profile.public_name ?? '')

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase
          .from('profiles')
          .update({ leaderboard_opt_in: optIn, public_name: name.trim() || null })
          .eq('id', user.id),
      ),
    onSuccess: () => {
      refreshProfile()
      qc.invalidateQueries({ queryKey: ['leaderboards'] })
      motion.toast(optIn ? 'You’re on the board' : 'You’re off the board')
    },
  })

  const dirty = (optIn !== Boolean(profile.leaderboard_opt_in) || (name.trim() || null) !== (profile.public_name ?? null))

  return (
    <Card className="pm-stack">
      <div className="pm-cluster">
        <Icon name="star" />
        <h2 className="pm-h4">Join the board</h2>
      </div>
      <p className="pm-muted pm-body-sm">
        It’s off unless you switch it on. Others only see the name you choose here, never your email or where you live.
      </p>
      <Check label="Show me on the leaderboards" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
      <Field label="Name to show" optional htmlFor="lb-name" help="A nickname is best. Leave it empty to show as “Volunteer”.">
        <Input id="lb-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Night Owl" autoComplete="off" />
      </Field>
      <ErrorBox error={save.error} />
      <div>
        <Button variant="sun" busy={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>
          Save
        </Button>
      </div>
    </Card>
  )
}
