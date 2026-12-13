import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { fromGeo } from '../../lib/geo'
import { PLACE_KINDS, timeAgo } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Button, Card, Chip, Empty, ErrorBox, Skeleton } from '../../ui'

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
    <div className="pm-stack">
      <p className="pm-muted">
        Places people suggested. They show on the public map only once verified. The community can also verify a place (3
        confirmations including a Verifier).
      </p>
      <ErrorBox error={decide.error} />
      {!places.length && (
        <Empty title="No places waiting" icon="hospital" sleepy={false}>
          New suggestions will appear here.
        </Empty>
      )}
      <ul className="pm-list">
        {places.map((p) => {
          const yes = p.place_votes?.filter((v) => v.vote === 'confirm').length ?? 0
          const no = p.place_votes?.filter((v) => v.vote === 'reject').length ?? 0
          const pt = fromGeo(p.location)
          const busy = decide.isPending && decide.variables?.id === p.id
          return (
            <li key={p.id}>
              <Card className="pm-stack">
                <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <h3 className="pm-h4">{p.name}</h3>
                    <p className="pm-body-sm pm-muted">
                      {PLACE_KINDS[p.kind]?.label ?? p.kind} · suggested {timeAgo(p.created_at)}
                    </p>
                  </div>
                  <div className="pm-cluster">
                    <Chip status="resolved">{yes} confirm</Chip>
                    <Chip status="urgent">{no} reject</Chip>
                  </div>
                </div>
                <dl className="pm-kv">
                  {p.address && (
                    <>
                      <dt>Address</dt>
                      <dd>{p.address}</dd>
                    </>
                  )}
                  {p.phone && (
                    <>
                      <dt>Phone</dt>
                      <dd>{p.phone}</dd>
                    </>
                  )}
                  {p.hours && (
                    <>
                      <dt>Hours</dt>
                      <dd>{p.hours}</dd>
                    </>
                  )}
                  {p.website && (
                    <>
                      <dt>Website</dt>
                      <dd>
                        <a href={p.website} target="_blank" rel="noreferrer noopener">
                          {p.website}
                        </a>
                      </dd>
                    </>
                  )}
                  {pt && (
                    <>
                      <dt>On the map</dt>
                      <dd>
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${pt.lat}&mlon=${pt.lng}#map=18/${pt.lat}/${pt.lng}`}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          Open in OpenStreetMap
                        </a>
                      </dd>
                    </>
                  )}
                </dl>
                {p.notes && <p className="pm-body-sm">{p.notes}</p>}
                <div className="pm-cluster">
                  <Button
                    size="sm"
                    variant="teal"
                    icon="check"
                    busy={busy && decide.variables?.status === 'verified'}
                    disabled={busy}
                    onClick={() => decide.mutate({ id: p.id, status: 'verified' })}
                  >
                    Verify
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="close"
                    busy={busy && decide.variables?.status === 'rejected'}
                    disabled={busy}
                    onClick={() => decide.mutate({ id: p.id, status: 'rejected' })}
                  >
                    Reject
                  </Button>
                </div>
              </Card>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
