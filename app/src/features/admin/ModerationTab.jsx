import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { familyOf, timeAgo, typeLabel } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Button, Check, Chip, ErrorBox, Empty, Skeleton } from '../../ui'

export default function ModerationTab() {
  const qc = useQueryClient()
  const [hiddenOnly, setHiddenOnly] = useState(false)
  const q = useQuery({
    queryKey: ['admin_reports'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('reports')
          .select('id, type, species, count, severe, status, note, place_label, country_code, receipt_code, created_at')
          .order('created_at', { ascending: false })
          .limit(100),
      ),
  })

  const setHidden = useMutation({
    mutationFn: ({ rid, hide, reason }) => rpc('admin_set_report_hidden', { rid, hide, reason }),
    onSuccess: (_d, v) => {
      motion.toast(v.hide ? 'Report hidden' : 'Report shown again')
      qc.invalidateQueries({ queryKey: ['admin_reports'] })
    },
  })

  function toggle(r) {
    const hide = r.status !== 'hidden'
    const reason = window.prompt(
      hide
        ? 'Why hide this report? (spam, abuse, personal details, duplicate…) This goes in the audit log.'
        : 'Why show it again? It will reopen as an open report. This goes in the audit log.',
    )
    if (reason === null) return
    setHidden.mutate({ rid: r.id, hide, reason: reason.trim() || null })
  }

  if (q.isLoading) return <Skeleton lines={5} />
  if (q.error) return <ErrorBox error={q.error} retry={q.refetch} />
  const rows = (q.data ?? []).filter((r) => !hiddenOnly || r.status === 'hidden')

  return (
    <div className="pm-stack">
      <p className="pm-muted">
        The latest 100 reports. Hiding removes a report from the map, counts and open data; the reporter keeps their receipt
        history. Showing a hidden report again reopens it as an open report.
      </p>
      <Check label="Only hidden reports" checked={hiddenOnly} onChange={(e) => setHiddenOnly(e.target.checked)} />
      <ErrorBox error={setHidden.error} />
      {!rows.length && (
        <Empty title="Nothing to moderate" icon="shield" sleepy={false}>
          No reports here.
        </Empty>
      )}
      {rows.length > 0 && (
        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">What</th>
                <th scope="col">Where</th>
                <th scope="col">Note</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="pm-visually-hidden">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const busy = setHidden.isPending && setHidden.variables?.rid === r.id
                return (
                  <tr key={r.id}>
                    <td>{timeAgo(r.created_at)}</td>
                    <td>
                      <Chip status={familyOf(r.type)}>{typeLabel(r.type, r.species, r.count)}</Chip>
                      {r.severe && ' · severe'}
                    </td>
                    <td>
                      {r.place_label ?? '—'}
                      {r.country_code ? ` (${r.country_code})` : ''}
                    </td>
                    <td className="pm-admin-details">{r.note ?? ''}</td>
                    <td>
                      {r.status}
                      <br />
                      <Link to={`/r/${r.receipt_code}`} className="pm-caption">
                        Receipt
                      </Link>
                    </td>
                    <td>
                      <Button
                        size="sm"
                        variant={r.status === 'hidden' ? 'ghost' : 'danger'}
                        icon={r.status === 'hidden' ? 'eye-off' : 'close'}
                        busy={busy}
                        onClick={() => toggle(r)}
                      >
                        {r.status === 'hidden' ? 'Unhide' : 'Hide'}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
