import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { lastPosition } from '../../lib/geo'
import { ORG_KINDS, num, pct } from '../../lib/format'
import { border, fonts, lift, palette, radius, text, useTheme } from '../../theme'
import {
  Alert,
  AlertText,
  Button,
  Card,
  Check,
  Chip,
  Cluster,
  Empty,
  ErrorBox,
  Field,
  Icon,
  Input,
  Loading,
  Page,
  PageHeader,
  Section,
  Skeleton,
  Stack,
  T,
  motion,
} from '../../ui'
import { NeedAccount } from './shared'

// Mirrors app/src/features/community/LeaderboardsPage.jsx. Change it there first, then here.

export default function LeaderboardsPage() {
  const { ready, isMember, isAnonymous } = useAuth()
  if (!ready) return <Page><Loading /></Page>
  if (!isMember) {
    return (
      <Page>
        <PageHeader eyebrow="Community" title="Leaderboards" />
        <NeedAccount anonymous={isAnonymous} title="Sign in to see the boards">
          Leaderboards are opt-in and count only verified work.
        </NeedAccount>
      </Page>
    )
  }
  return <Boards />
}

/** `pm-rank`: the numbered tile at the start of a leaderboard row. */
function Rank({ n, me }) {
  const { c } = useTheme()
  return (
    <View
      style={{
        minWidth: 40,
        height: 40,
        paddingHorizontal: 6,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        borderWidth: border.thin,
        borderColor: c.outline,
        backgroundColor: me ? c.accent2 : c.surfaceSunk,
      }}
    >
      <T style={{ fontFamily: fonts.displayBold, fontSize: text.md, color: me ? palette.ink : c.text }}>{n}</T>
    </View>
  )
}

/** A leaderboard `pm-row`, optionally `.is-me` and optionally a link. */
function BoardRow({ rank, title, meta, right, me, to }) {
  const { c } = useTheme()
  const base = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: border.thin,
    borderColor: me ? c.outline : c.outlineSoft,
    borderRadius: radius.md,
    backgroundColor: me ? c.accentWash : c.surface,
  }
  const body = (
    <>
      <Rank n={rank} me={me} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {typeof title === 'string' ? <T style={{ fontFamily: fonts.bodyBlack }}>{title}</T> : title}
        <T v="bodySm" muted>
          {meta}
        </T>
      </View>
      {right}
    </>
  )
  if (to) {
    return (
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push(to)}
        style={({ pressed }) => [base, me && lift(c.outline, 3), pressed && { borderColor: c.outline, backgroundColor: c.accentWash }]}
      >
        {body}
      </Pressable>
    )
  }
  return <View style={[base, me && lift(c.outline, 3)]}>{body}</View>
}

function Score({ children }) {
  return <T style={{ fontFamily: fonts.displayBold, fontSize: text.lg }}>{children}</T>
}

function Boards() {
  const { c } = useTheme()
  const pos = lastPosition()
  const lng = pos?.lng ?? null
  const lat = pos?.lat ?? null
  const q = useQuery({
    queryKey: ['leaderboards', lng, lat],
    queryFn: () => rpc('get_leaderboards', { lng, lat }),
  })
  const data = q.data

  return (
    <Page onRefresh={q.refetch} refreshing={q.isRefetching}>
      <PageHeader eyebrow="Community" title="Leaderboards">
        {data?.season ? `Season: ${data.season}. Everyone starts fresh each month.` : 'Monthly seasons, so newcomers can win too.'}
      </PageHeader>

      <OptIn />

      {q.isLoading && (
        <View style={{ marginTop: 16 }}>
          <Skeleton lines={5} />
        </View>
      )}
      {q.error && (
        <View style={{ marginTop: 16 }}>
          <ErrorBox error={q.error} retry={q.refetch} />
        </View>
      )}

      {data && (
        <>
          <Section title="Your area: most improved">
            <T v="bodySm" muted>
              Neighbourhoods near you whose share of vaccinated dogs went up in the last 30 days. This is the board that matters most: it belongs
              to everyone who lives there.
            </T>
            {data.areas?.length ? (
              <Stack gap={12}>
                {data.areas.map((a, i) => (
                  <BoardRow
                    key={a.area_id}
                    to={`/area/${a.area_id}`}
                    rank={i + 1}
                    title={a.name || `Area ${a.area_id}`}
                    meta={`Now ${pct(a.coverage)} marked${Number(a.coverage) >= 70 ? ' · past the 70% target' : ''}`}
                    right={<T style={{ color: c.status.found.fg, fontFamily: fonts.bodyBlack }}>+{Number(a.gain).toFixed(1)} pts</T>}
                  />
                ))}
              </Stack>
            ) : (
              <Empty
                icon="route"
                title="No change measured yet"
                action={
                  <Button to="/survey" variant="teal" icon="route">
                    About survey walks
                  </Button>
                }
              >
                Areas move up when survey walks show more marked dogs. A walk near you this month could put your area on the board.
              </Empty>
            )}
          </Section>

          <Section title="Teams">
            {data.teams?.length ? (
              <Stack gap={12}>
                {data.teams.map((t, i) => (
                  <BoardRow
                    key={`${t.name}-${i}`}
                    rank={i + 1}
                    title={
                      <Cluster gap={6}>
                        <T style={{ fontFamily: fonts.bodyBlack }}>{t.name}</T>
                        {t.demo && <Chip>Demo</Chip>}
                      </Cluster>
                    }
                    meta={`${ORG_KINDS[t.kind] ?? 'Team'} · ${num(t.members)} member${Number(t.members) === 1 ? '' : 's'}`}
                    right={<Score>{num(t.score)}</Score>}
                  />
                ))}
              </Stack>
            ) : (
              <T muted>No team has scored yet this season. Universities, NGOs and rescue teams appear here once their members do verified work.</T>
            )}
          </Section>

          <Section title="People near your rank">
            {data.me ? (
              <T v="bodySm" muted>
                You have {num(data.me.score)} points this season.
                {!data.me.opted_in && ' Only you can see your own row until you join the board.'}
              </T>
            ) : (
              <T v="bodySm" muted>
                You haven’t scored yet this season. A confirmed sighting or a survey walk is a good start.
              </T>
            )}
            {data.nearby?.length ? (
              <Stack gap={12}>
                {data.nearby.map((p) => (
                  <BoardRow
                    key={`${p.rank}-${p.name}-${p.is_me}`}
                    me={p.is_me}
                    rank={p.rank}
                    title={p.is_me ? `${p.name} (you)` : p.name}
                    meta={breakdown(p)}
                    right={<Score>{num(p.score)}</Score>}
                  />
                ))}
              </Stack>
            ) : (
              <T muted>Nobody nearby has joined the board yet this season.</T>
            )}
          </Section>
        </>
      )}

      <Section>
        <Card style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            What counts
          </T>
          <Bullets
            items={[
              [<B key="b">Verified sightings</B>, ': 1 point each, once someone else or a responder confirms them.'],
              [<B key="b">Survey walks</B>, ': 3 points per km, once a reviewer approves the walk.'],
              [<B key="b">Cases resolved</B>, ': 3 points each, for responders.'],
              [<B key="b">People you invited</B>, ': 2 points when their reports turn out to be real.'],
            ]}
          />
          <Alert icon="heart">
            <AlertText>
              Reports of injured animals, bites and cruelty <AlertText style={{ fontFamily: fonts.bodyBlack }}>never</AlertText> count. We don’t want
              anyone to go looking for suffering. Those reports still matter enormously; they just aren’t a game.
            </AlertText>
          </Alert>
        </Card>
      </Section>
    </Page>
  )
}

const B = ({ children }) => <T style={{ fontFamily: fonts.bodyBlack }}>{children}</T>

/** A bulleted list (`<ul>` with `pm-stack` gap 8). items: [nodes] */
function Bullets({ items }) {
  return (
    <View style={{ gap: 8 }}>
      {items.map((parts, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <T>•</T>
          <T style={{ flex: 1 }}>{parts}</T>
        </View>
      ))}
    </View>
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

  const dirty = optIn !== Boolean(profile.leaderboard_opt_in) || (name.trim() || null) !== (profile.public_name ?? null)

  return (
    <Card style={{ gap: 16 }}>
      <Cluster>
        <Icon name="star" />
        <T v="h4" accessibilityRole="header">
          Join the board
        </T>
      </Cluster>
      <T v="bodySm" muted>
        It’s off unless you switch it on. Others only see the name you choose here, never your email or where you live.
      </T>
      <Check label="Show me on the leaderboards" checked={optIn} onChange={setOptIn} />
      <Field label="Name to show" optional help="A nickname is best. Leave it empty to show as “Volunteer”.">
        <Input
          accessibilityLabel="Name to show"
          maxLength={40}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Night Owl"
          autoComplete="off"
          autoCorrect={false}
        />
      </Field>
      <ErrorBox error={save.error} />
      <Button variant="sun" busy={save.isPending} disabled={!dirty} onPress={() => save.mutate()}>
        Save
      </Button>
    </Card>
  )
}
