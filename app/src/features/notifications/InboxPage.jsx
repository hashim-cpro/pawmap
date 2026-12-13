import { useEffect } from 'react'
import { Link, Navigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { timeAgo } from '../../lib/format'
import { Button, Empty, ErrorBox, Icon, Loading, Page, PageHeader } from '../../ui'
import PushToggle from './PushToggle'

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
  if (!user) return <Navigate to="/signin" replace />

  return (
    <Page narrow>
      <PageHeader eyebrow="Updates" title="What happened" actions={<Button to="/me/settings" variant="ghost" size="sm" icon="menu">Settings</Button>} />
      <div className="pm-stack">
        <PushToggle />
        {q.isLoading && <Loading />}
        <ErrorBox error={q.error} retry={q.refetch} />
        {q.data?.length === 0 && <Empty title="No updates yet">When something happens with your reports or areas, you’ll see it here.</Empty>}
        <ul className="pm-list">
          {q.data?.map((n) => {
            const Row = n.link ? Link : 'div'
            return (
              <li key={n.id}>
                <Row to={n.link ?? undefined} className={`pm-row ${n.read_at ? '' : 'is-unread'}`}>
                  <span className="pm-row__icon">
                    <Icon name={ICONS[n.category] ?? 'paw'} />
                  </span>
                  <span className="pm-row__main">
                    <span className="pm-row__title">{n.title}</span>
                    {n.body && <span className="pm-row__meta" style={{ display: 'block' }}>{n.body}</span>}
                    <span className="pm-caption pm-muted">{timeAgo(n.created_at)}</span>
                  </span>
                </Row>
              </li>
            )
          })}
        </ul>
      </div>
    </Page>
  )
}
