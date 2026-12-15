import { useQuery } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { dateTime } from '../../lib/format'
import { fonts } from '../../theme'
import { Empty, ErrorBox, Skeleton, Stack, T } from '../../ui'
import { Table, mono } from './kit'

const COLUMNS = [
  { key: 'when', label: 'When', width: 130, render: (r) => <T v="bodySm">{dateTime(r.created_at)}</T> },
  {
    key: 'action',
    label: 'Action',
    width: 150,
    render: (r) => (
      <T v="bodySm" style={{ fontFamily: fonts.bodyBlack }}>
        {r.action.replaceAll('_', ' ')}
      </T>
    ),
  },
  {
    key: 'target',
    label: 'Target',
    width: 200,
    render: (r) => (
      <T selectable style={mono}>
        {r.target_table}
        {r.target_id ? ` ${r.target_id}` : ''}
      </T>
    ),
  },
  {
    key: 'details',
    label: 'Details',
    width: 280,
    render: (r) => (
      <T selectable style={mono}>
        {r.details ? JSON.stringify(r.details) : ''}
      </T>
    ),
  },
  {
    key: 'by',
    label: 'By',
    width: 90,
    render: (r) => (
      <T selectable style={mono} accessibilityLabel={r.actor_id ?? 'System'}>
        {r.actor_id ? r.actor_id.slice(0, 8) : 'system'}
      </T>
    ),
  },
]

export default function AuditTab() {
  const q = useQuery({
    queryKey: ['admin_audit_log'],
    queryFn: async () =>
      unwrap(await supabase.from('audit_log').select('*').order('id', { ascending: false }).limit(200)),
    staleTime: 0,
  })
  if (q.isLoading) return <Skeleton lines={6} />
  if (q.error) return <ErrorBox error={q.error} retry={q.refetch} />
  const rows = q.data ?? []
  if (!rows.length) {
    return (
      <Empty title="Nothing logged yet" icon="list" sleepy={false}>
        Vetting, moderation and level changes will be listed here.
      </Empty>
    )
  }

  return (
    <Stack>
      <T muted>The latest 200 entries. The log can’t be edited from the app.</T>
      <Table columns={COLUMNS} rows={rows} rowKey={(r) => r.id} />
    </Stack>
  )
}
