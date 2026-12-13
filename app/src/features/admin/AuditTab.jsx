import { useQuery } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { dateTime } from '../../lib/format'
import { Empty, ErrorBox, Skeleton } from '../../ui'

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
    <div className="pm-stack">
      <p className="pm-muted">The latest 200 entries. The log can’t be edited from the app.</p>
      <div className="pm-table-wrap">
        <table className="pm-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Action</th>
              <th scope="col">Target</th>
              <th scope="col">Details</th>
              <th scope="col">By</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{dateTime(r.created_at)}</td>
                <td>
                  <b>{r.action.replaceAll('_', ' ')}</b>
                </td>
                <td className="pm-admin-mono">
                  {r.target_table}
                  {r.target_id ? ` ${r.target_id}` : ''}
                </td>
                <td className="pm-admin-mono pm-admin-details">{r.details ? JSON.stringify(r.details) : ''}</td>
                <td className="pm-admin-mono" title={r.actor_id ?? 'System'}>
                  {r.actor_id ? r.actor_id.slice(0, 8) : 'system'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
