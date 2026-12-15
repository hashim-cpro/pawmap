import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { num, ORG_KINDS } from '../../lib/format'
import { Button, Card, Chip, Cluster, Empty, ErrorBox, Loading, Meter, Page, PageHeader, Stat, Stats, T } from '../../ui'

// Mirrors app/src/features/public/ProgressPage.jsx. Change it there first, then here.

/** Optional public progress page an organisation chooses to publish. Area-level only. */
export default function ProgressPage() {
  const { orgId } = useLocalSearchParams()
  const q = useQuery({
    queryKey: ['public-progress', orgId],
    queryFn: () => rpc('public_progress', { o: orgId }),
    staleTime: 300_000,
  })

  if (q.isLoading) {
    return (
      <Page>
        <Loading />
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
  const d = q.data
  if (!d) {
    return (
      <Page>
        <Empty title="This progress page isn’t public" icon="eye-off" action={<Button to="/map">Open the map</Button>}>
          The organisation hasn’t chosen to publish its progress, or it doesn’t exist.
        </Empty>
      </Page>
    )
  }

  const demo = d.org?.demo
  const coverage = d.coverage == null ? null : Number(d.coverage)

  return (
    <Page onRefresh={q.refetch} refreshing={q.isRefetching}>
      <PageHeader eyebrow={`${ORG_KINDS[d.org?.kind] ?? 'Organisation'} · public progress`} title={`${d.org?.name ?? ''}${demo ? ' (sample)' : ''}`}>
        How the humane approach is working: vaccinating and neutering street dogs so they stay healthy, calm and
        rabies-free.
      </PageHeader>

      {demo && (
        <Cluster gap={8} style={{ marginBottom: 16 }}>
          <Chip status="sighting" icon="star">
            Demo
          </Chip>
          <T muted>These are sample figures.</T>
        </Cluster>
      )}

      <Card>
        <Meter
          label="Street dogs vaccinated"
          value={coverage}
          target={70}
          caption={
            coverage == null
              ? 'Not measured yet. Volunteers are walking survey routes to count marked dogs.'
              : coverage >= 70
                ? 'Above 70%: the level at which rabies stops spreading between dogs.'
                : 'When 70% of dogs are vaccinated, rabies stops spreading between them.'
          }
        />
      </Card>

      <View style={{ marginTop: 40 }}>
        <Stats>
          <Stat icon="map" value={num(d.areas_measured)} label="Areas measured" />
          <Stat icon="shield" value={num(d.areas_at_70)} label="Areas at 70% or more" />
          <Stat icon="syringe" value={num(d.vaccinated_12m)} label="Dogs vaccinated (12 months)" />
          <Stat icon="heart" value={num(d.neutered_12m)} label="Dogs neutered (12 months)" />
          <Stat icon="paw" value={num(d.helped_30d)} label="Animals helped (30 days)" />
        </Stats>
      </View>

      <View style={{ marginTop: 40 }}>
        <T v="h4" accessibilityRole="header" style={{ marginBottom: 16 }}>
          About these numbers
        </T>
        <T muted>
          Coverage comes from volunteers who walk set routes and note whether each dog has an ear-notch or collar.
          Figures are shown by area and the last day is held back, so no animal or person can be located. Anyone can
          help: report an animal, or join a survey walk.
        </T>
        <Cluster style={{ marginTop: 16 }}>
          <Button to="/map" icon="map">
            Open the map
          </Button>
          <Button to="/survey" variant="ghost" icon="route">
            Join a survey walk
          </Button>
        </Cluster>
      </View>
    </Page>
  )
}
