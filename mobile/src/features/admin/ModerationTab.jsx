import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { familyOf, timeAgo, typeLabel } from '../../lib/format'
import { Button, Check, Chip, Empty, ErrorBox, Sheet, Skeleton, Stack, T, Textarea, TextLink, motion } from '../../ui'
import { Table } from './kit'

const PROMPT_HIDE = 'Why hide this report? (spam, abuse, personal details, duplicate…) This goes in the audit log.'
const PROMPT_SHOW = 'Why show it again? It will reopen as an open report. This goes in the audit log.'

export default function ModerationTab() {
  const qc = useQueryClient()
  const [hiddenOnly, setHiddenOnly] = useState(false)
  // `window.prompt` → a sheet with a text box (Alert.prompt is iOS-only).
  const [asking, setAsking] = useState(null)
  const [reason, setReason] = useState('')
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
    setReason('')
    setAsking({ rid: r.id, hide: r.status !== 'hidden' })
  }

  function submit() {
    const a = asking
    setAsking(null)
    setHidden.mutate({ rid: a.rid, hide: a.hide, reason: reason.trim() || null })
  }

  if (q.isLoading) return <Skeleton lines={5} />
  if (q.error) return <ErrorBox error={q.error} retry={q.refetch} />
  const rows = (q.data ?? []).filter((r) => !hiddenOnly || r.status === 'hidden')

  const columns = [
    { key: 'when', label: 'When', width: 100, render: (r) => <T v="bodySm">{timeAgo(r.created_at)}</T> },
    {
      key: 'what',
      label: 'What',
      width: 190,
      render: (r) => (
        <Stack gap={4}>
          <Chip status={familyOf(r.type)}>{typeLabel(r.type, r.species, r.count)}</Chip>
          {r.severe && <T v="bodySm">· severe</T>}
        </Stack>
      ),
    },
    {
      key: 'where',
      label: 'Where',
      width: 170,
      render: (r) => (
        <T v="bodySm">
          {r.place_label ?? '—'}
          {r.country_code ? ` (${r.country_code})` : ''}
        </T>
      ),
    },
    { key: 'note', label: 'Note', width: 240, render: (r) => <T v="bodySm">{r.note ?? ''}</T> },
    {
      key: 'status',
      label: 'Status',
      width: 110,
      render: (r) => (
        <Stack gap={4}>
          <T v="bodySm">{r.status}</T>
          <TextLink to={`/r/${r.receipt_code}`} caption>
            Receipt
          </TextLink>
        </Stack>
      ),
    },
    {
      key: 'action',
      label: '',
      width: 120,
      render: (r) => {
        const busy = setHidden.isPending && setHidden.variables?.rid === r.id
        return (
          <Button
            size="sm"
            variant={r.status === 'hidden' ? 'ghost' : 'danger'}
            icon={r.status === 'hidden' ? 'eye-off' : 'close'}
            busy={busy}
            onPress={() => toggle(r)}
            accessibilityLabel={r.status === 'hidden' ? 'Unhide' : 'Hide'}
          >
            {r.status === 'hidden' ? 'Unhide' : 'Hide'}
          </Button>
        )
      },
    },
  ]

  return (
    <Stack>
      <T muted>
        The latest 100 reports. Hiding removes a report from the map, counts and open data; the reporter keeps their receipt
        history. Showing a hidden report again reopens it as an open report.
      </T>
      <Check label="Only hidden reports" checked={hiddenOnly} onChange={setHiddenOnly} />
      <ErrorBox error={setHidden.error} />
      {!rows.length && (
        <Empty title="Nothing to moderate" icon="shield" sleepy={false}>
          No reports here.
        </Empty>
      )}
      {rows.length > 0 && <Table columns={columns} rows={rows} rowKey={(r) => r.id} />}

      <Sheet
        open={Boolean(asking)}
        onClose={() => setAsking(null)}
        title={asking?.hide ? 'Hide' : 'Unhide'}
        footer={
          <>
            <Button size="sm" variant={asking?.hide ? 'danger' : undefined} onPress={submit}>
              OK
            </Button>
            <Button size="sm" variant="ghost" onPress={() => setAsking(null)}>
              Cancel
            </Button>
          </>
        }
      >
        <T>{asking?.hide ? PROMPT_HIDE : PROMPT_SHOW}</T>
        <Textarea value={reason} onChangeText={setReason} autoFocus accessibilityLabel={asking?.hide ? PROMPT_HIDE : PROMPT_SHOW} />
      </Sheet>
    </Stack>
  )
}
