import { View } from 'react-native'
import * as Linking from 'expo-linking'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { fromGeo } from '../../lib/geo'
import { PLACE_KINDS, timeAgo } from '../../lib/format'
import { Button, Card, Chip, Cluster, Empty, ErrorBox, KV, Skeleton, Stack, T, TextLink, motion } from '../../ui'

export default function PlacesTab() {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['admin_places_pending'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('places')
          .select('*, place_votes(vote)')
          .eq('status', 'pending')
          .order('created_at', { ascending: true }),
      ),
  })

  const decide = useMutation({
    mutationFn: async ({ id, status }) =>
      unwrap(await supabase.from('places').update({ status }).eq('id', id).select('id').single()),
    onSuccess: (_d, v) => {
      motion.toast(v.status === 'verified' ? 'Place verified. It now shows on the map.' : 'Place rejected')
      qc.invalidateQueries({ queryKey: ['admin_places_pending'] })
      qc.invalidateQueries({ queryKey: ['admin_overview'] })
    },
  })

  if (q.isLoading) return <Skeleton lines={4} />
  if (q.error) return <ErrorBox error={q.error} retry={q.refetch} />
  const places = q.data ?? []

  return (
    <Stack>
      <T muted>
        Places people suggested. They show on the public map only once verified. The community can also verify a place (3
        confirmations including a Verifier).
      </T>
      <ErrorBox error={decide.error} />
      {!places.length && (
        <Empty title="No places waiting" icon="hospital" sleepy={false}>
          New suggestions will appear here.
        </Empty>
      )}
      <Stack gap={12}>
        {places.map((p) => {
          const yes = p.place_votes?.filter((v) => v.vote === 'confirm').length ?? 0
          const no = p.place_votes?.filter((v) => v.vote === 'reject').length ?? 0
          const pt = fromGeo(p.location)
          const busy = decide.isPending && decide.variables?.id === p.id
          return (
            <Card key={p.id} style={{ gap: 16 }}>
              <Cluster justify="space-between" align="flex-start">
                <View style={{ flexShrink: 1, gap: 2 }}>
                  <T v="h4">{p.name}</T>
                  <T v="bodySm" muted>
                    {PLACE_KINDS[p.kind]?.label ?? p.kind} · suggested {timeAgo(p.created_at)}
                  </T>
                </View>
                <Cluster gap={8}>
                  <Chip status="resolved">{yes} confirm</Chip>
                  <Chip status="urgent">{no} reject</Chip>
                </Cluster>
              </Cluster>
              <KV
                items={[
                  p.address && ['Address', p.address],
                  p.phone && ['Phone', p.phone],
                  p.hours && ['Hours', p.hours],
                  p.website && ['Website', <TextLink key="w" onPress={() => Linking.openURL(p.website)}>{p.website}</TextLink>],
                  pt && [
                    'On the map',
                    <TextLink
                      key="osm"
                      onPress={() => Linking.openURL(`https://www.openstreetmap.org/?mlat=${pt.lat}&mlon=${pt.lng}#map=18/${pt.lat}/${pt.lng}`)}
                    >
                      Open in OpenStreetMap
                    </TextLink>,
                  ],
                ]}
              />
              {p.notes && <T v="bodySm">{p.notes}</T>}
              <Cluster>
                <Button
                  size="sm"
                  variant="teal"
                  icon="check"
                  busy={busy && decide.variables?.status === 'verified'}
                  disabled={busy}
                  onPress={() => decide.mutate({ id: p.id, status: 'verified' })}
                >
                  Verify
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="close"
                  busy={busy && decide.variables?.status === 'rejected'}
                  disabled={busy}
                  onPress={() => decide.mutate({ id: p.id, status: 'rejected' })}
                >
                  Reject
                </Button>
              </Cluster>
            </Card>
          )
        })}
      </Stack>
    </Stack>
  )
}
