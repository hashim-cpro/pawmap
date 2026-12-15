import { Linking, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { webUrl } from '../../lib/config'
import { OUTCOMES, dateOnly, typeLabel, whatsappUrl } from '../../lib/format'
import { Button, Card, Chip, ErrorBox, Loading, Meter, Page, PageHeader, Row, Stack, Stat, Stats, T } from '../../ui'

// Mirrors app/src/features/areas/AreaPage.jsx.

export default function AreaPage() {
  const { id } = useLocalSearchParams()
  const aid = Number(id)
  const { isMember, user } = useAuth()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['area', aid, user?.id], queryFn: () => rpc('get_area', { aid }) })
  const follow = useMutation({
    mutationFn: (on) => rpc('follow_area', { aid, follow: on }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['area', aid] }),
  })

  if (q.isLoading) return <Page><Loading /></Page>
  if (q.error) return <Page><ErrorBox error={q.error} retry={q.refetch} /></Page>
  const a = q.data
  if (!a) return <Page><ErrorBox error={new Error('Area not found')} /></Page>
  const s = a.stats ?? {}
  const prev = a.previous ?? {}
  const change = s.coverage != null && prev.coverage != null ? Math.round(s.coverage - prev.coverage) : null
  const url = webUrl(`/area/${aid}`)

  return (
    <Page onRefresh={q.refetch} refreshing={q.isRefetching}>
      <PageHeader
        eyebrow="Safe Streets meter"
        title={a.name || 'This area'}
        actions={
          isMember && (
            <Button variant={a.following ? 'ghost' : 'teal'} icon={a.following ? 'check' : 'plus'} busy={follow.isPending} onPress={() => follow.mutate(!a.following)}>
              {a.following ? 'Following' : 'Follow this area'}
            </Button>
          )
        }
      >
        About half a kilometre across. Numbers are shown a day late and small counts are hidden, to keep animals safe.
      </PageHeader>

      <Stack gap={24}>
        <Card style={{ gap: 16 }}>
          <Meter
            label="Dogs vaccinated"
            value={s.coverage}
            target={70}
            caption={
              s.coverage == null
                ? 'Not measured yet. Survey walks give this number.'
                : change
                  ? `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} points in the last month. 70% stops rabies spreading.`
                  : '70% stops rabies spreading.'
            }
          />
          {s.coverage >= 70 && <T v="note">This area is in the 70% Club ✿</T>}
          <Stats>
            <Stat value={s.dogs_per_km ?? '—'} label="Dogs per km of street" />
            <Stat value={s.last_survey_at ? dateOnly(s.last_survey_at) : 'Never'} label="Last survey walk" />
            <Stat value={s.open_cases ?? 0} label="Open cases" />
            <Stat value={a.outcomes?.helped ?? 0} label="Animals helped (30 days)" />
            <Stat value={s.vaccinated_logged ?? 0} label="Vaccinations logged (12 months)" />
            <Stat value={s.bites ?? 0} label="Bites reported (30 days)" />
          </Stats>
          {(a.outcomes?.died > 0 || a.outcomes?.not_found > 0) && (
            <T v="bodySm" muted>
              Last month, honestly: {a.outcomes.helped} helped
              {a.outcomes.died ? `, ${a.outcomes.died} didn’t survive` : ''}
              {a.outcomes.not_found ? `, ${a.outcomes.not_found} couldn’t be found` : ''}.
            </T>
          )}
        </Card>

        {a.stories?.length > 0 && (
          <Stack>
            <T v="h3" accessibilityRole="header">
              Good news from here
            </T>
            <View style={{ gap: 8 }}>
              {a.stories.map((st) => (
                <Row
                  key={st.code}
                  to={`/r/${st.code}`}
                  icon="heart"
                  title={typeLabel(st.type, st.species)}
                  meta={`${OUTCOMES[st.outcome]} · ${dateOnly(st.at)}`}
                  right={<Chip status="resolved">Helped</Chip>}
                />
              ))}
            </View>
          </Stack>
        )}

        <Card variant="flat" style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            Help this area reach 70%
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Button to="/report" icon="plus">
              Report what you see
            </Button>
            <Button to="/survey" variant="ghost" icon="route">
              Do a survey walk
            </Button>
            <Button
              variant="ghost"
              icon="chat"
              onPress={() =>
                Linking.openURL(
                  whatsappUrl(`${a.name || 'Our area'} is ${s.coverage != null ? `${Math.round(s.coverage)}% vaccinated` : 'not measured yet'}. Target 70%.`, url),
                )
              }
            >
              Share with your WhatsApp group
            </Button>
          </View>
        </Card>
      </Stack>
    </Page>
  )
}
