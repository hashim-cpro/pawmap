import { useEffect } from 'react'
import { Redirect } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { timeAgo } from '../../lib/format'
import { Button, Empty, ErrorBox, Loading, Page, PageHeader, Row, Stack, T } from '../../ui'
import PushToggle from './PushToggle'

// Mirrors app/src/features/notifications/InboxPage.jsx. Change it there first, then here.

const ICONS = {
  good_news: 'heart',
  sad_news: 'heart',
  thanks: 'star',
  safety: 'alert',
  new_case: 'users',
  milestone: 'star',
  digest_weekly: 'map',
  bundle: 'list',
  reengage: 'paw',
  case_update: 'paw',
}

export default function InboxPage() {
  const { ready, user } = useAuth()
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['inbox', user?.id],
    enabled: Boolean(user),
    queryFn: async () =>
      unwrap(
        await supabase
          .from('notifications')
          .select('id, tier, category, title, body, link, created_at, read_at')
          .eq('bundled', false)
          .order('created_at', { ascending: false })
          .limit(100),
      ),
  })

  // Opening the inbox marks everything as read.
  useEffect(() => {
    if (!q.data?.some((n) => !n.read_at)) return
    supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .is('read_at', null)
      .then(() => qc.invalidateQueries({ queryKey: ['unread'] }))
  }, [q.data, qc])

  if (!ready) return <Loading />
  if (!user) return <Redirect href="/signin" />

  return (
    <Page onRefresh={q.refetch} refreshing={q.isRefetching}>
      <PageHeader
        eyebrow="Updates"
        title="What happened"
        actions={
          <Button to="/me/settings" variant="ghost" size="sm" icon="menu">
            Settings
          </Button>
        }
      />
      <Stack>
        <PushToggle />
        {q.isLoading && <Loading />}
        <ErrorBox error={q.error} retry={q.refetch} />
        {q.data?.length === 0 && <Empty title="No updates yet">When something happens with your reports or areas, you’ll see it here.</Empty>}
        <Stack gap={12}>
          {q.data?.map((n) => (
            <Row key={n.id} icon={ICONS[n.category] ?? 'paw'} title={n.title} unread={!n.read_at} to={n.link ?? undefined}>
              {n.body ? (
                <T v="bodySm" muted>
                  {n.body}
                </T>
              ) : null}
              <T v="caption" muted>
                {timeAgo(n.created_at)}
              </T>
            </Row>
          ))}
        </Stack>
      </Stack>
    </Page>
  )
}
