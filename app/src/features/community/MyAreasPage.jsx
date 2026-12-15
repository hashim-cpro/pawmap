import { Link } from 'react-router'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { num, timeAgo } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Button, Card, Check, Empty, ErrorBox, Loading, Meter, Page, PageHeader, Skeleton } from '../../ui'
import { NeedAccount } from './shared'

export default function MyAreasPage() {
  const { ready, user, isAnonymous } = useAuth()
  if (!ready) return <Page narrow><Loading /></Page>
  if (!user) {
    return (
      <Page narrow>
        <PageHeader eyebrow="You" title="Areas you follow" />
        <NeedAccount anonymous={isAnonymous} title="Sign in to follow areas">
          Follow your street or patch to get a weekly update and safety alerts.
        </NeedAccount>
      </Page>
    )
  }
  return <Areas userId={user.id} />
}

function Areas({ userId }) {
  const qc = useQueryClient()
  const follows = useQuery({
    queryKey: ['area_follows', userId],
    queryFn: async () =>
      unwrap(await supabase.from('area_follows').select('area_id, safety_alerts, created_at').eq('user_id', userId).order('created_at')),
  })
  const list = follows.data ?? []
  const areas = useQueries({
    queries: list.map((f) => ({
      queryKey: ['area', f.area_id],
      queryFn: () => rpc('get_area', { aid: f.area_id }),
    })),
  })

  const unfollow = useMutation({
    mutationFn: (aid) => rpc('follow_area', { aid, follow: false }),
    onSuccess: (_d, aid) => {
      motion.toast('Unfollowed')
      qc.invalidateQueries({ queryKey: ['area_follows'] })
      qc.invalidateQueries({ queryKey: ['area', aid] })
    },
  })
  const alerts = useMutation({
    mutationFn: async ({ aid, on }) =>
      unwrap(await supabase.from('area_follows').update({ safety_alerts: on }).eq('user_id', userId).eq('area_id', aid)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['area_follows'] }),
  })

  return (
    <Page narrow>
      <PageHeader eyebrow="You" title="Areas you follow">
        Your weekly update covers these areas. We only store which areas you follow, never where you live.
      </PageHeader>

      {follows.isLoading && <Skeleton lines={3} />}
      <ErrorBox error={follows.error || unfollow.error || alerts.error} retry={follows.error ? follows.refetch : undefined} />

      {follows.isSuccess && !list.length && (
        <Empty icon="map" title="Not following any areas yet" action={<Button to="/map" icon="map">Open the map</Button>}>
          Tap an area on the map, or open an area page, and choose “Follow”. You’ll get a short weekly update and a heads-up about safety
          issues nearby.
        </Empty>
      )}

      {list.length > 0 && (
        <ul className="pm-list">
          {list.map((f, i) => {
            const a = areas[i]
            const st = a?.data?.stats
            return (
              <li key={f.area_id}>
                <Card className="pm-stack">
                  {a?.isLoading && <div className="pm-skeleton pm-skeleton--title" />}
                  {a?.error && <ErrorBox error={a.error} retry={a.refetch} />}
                  {a?.data && (
                    <>
                      <Link to={`/area/${f.area_id}`} className="pm-h4">
                        {a.data.name || `Area ${f.area_id}`}
                      </Link>
                      <Meter
                        label="Dogs marked (vaccinated)"
                        value={st?.coverage}
                        target={70}
                        caption={
                          st?.coverage == null
                            ? 'Not enough survey walks yet to measure this. A walk here would help.'
                            : [
                                st.dogs_per_km != null && `${st.dogs_per_km} dogs per km`,
                                st.last_survey_at && `last walk ${timeAgo(st.last_survey_at)}`,
                              ]
                                .filter(Boolean)
                                .join(' · ')
                        }
                      />
                      <p className="pm-body-sm pm-muted">
                        {[
                          st?.open_cases ? `${num(st.open_cases)} open case${st.open_cases === 1 ? '' : 's'}` : 'No open cases',
                          st?.resolved ? `${num(st.resolved)} helped this month` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </>
                  )}
                  <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
                    <Check
                      label="Safety alerts (bites, possible rabies)"
                      checked={f.safety_alerts}
                      disabled={alerts.isPending}
                      onChange={(e) => alerts.mutate({ aid: f.area_id, on: e.target.checked })}
                    />
                    <Button size="sm" variant="ghost" busy={unfollow.isPending && unfollow.variables === f.area_id}
                      onClick={() => unfollow.mutate(f.area_id)}>
                      Unfollow
                    </Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      <p className="pm-note" style={{ marginTop: 'var(--pm-space-6)' }}>
        Tip: follow areas from the map or from any area page.
      </p>
    </Page>
  )
}
