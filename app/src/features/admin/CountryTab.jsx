import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { timeAgo } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Button, Card, ErrorBox, Field, Input, Skeleton, Textarea } from '../../ui'

export default function CountryTab() {
  const [adding, setAdding] = useState(false)
  const q = useQuery({
    queryKey: ['admin_country_settings'],
    queryFn: async () => unwrap(await supabase.from('country_settings').select('*').order('code')),
  })
  if (q.isLoading) return <Skeleton lines={4} />
  if (q.error) return <ErrorBox error={q.error} retry={q.refetch} />
  // 'default' first, then countries A–Z.
  const rows = [...(q.data ?? [])].sort((a, b) => (a.code === 'default' ? -1 : b.code === 'default' ? 1 : a.code.localeCompare(b.code)))

  return (
    <div className="pm-stack">
      <p className="pm-muted">
        Emergency numbers and local rules shown to people in each country (for example on the “I was bitten” screen). The
        “default” row is used wherever no country row exists. Only add numbers you have checked.
      </p>
      {rows.map((r) => (
        <CountryForm key={r.code} row={r} />
      ))}
      {adding ? (
        <CountryForm isNew onDone={() => setAdding(false)} />
      ) : (
        <Button variant="ghost" icon="plus" onClick={() => setAdding(true)}>
          Add a country
        </Button>
      )}
    </div>
  )
}

function CountryForm({ row, isNew, onDone }) {
  const qc = useQueryClient()
  const [code, setCode] = useState(row?.code ?? '')
  const [name, setName] = useState(row?.name ?? '')
  const [numbers, setNumbers] = useState(() => (Array.isArray(row?.emergency_numbers) ? row.emergency_numbers : []))
  const [rules, setRules] = useState(row?.local_rules_md ?? '')

  const save = useMutation({
    mutationFn: async () => {
      const cleanCode = code.trim() === 'default' ? 'default' : code.trim().toUpperCase()
      if (cleanCode !== 'default' && !/^[A-Z]{2}$/.test(cleanCode)) {
        throw new Error('Use the two-letter country code, for example KE, PK or BR.')
      }
      const clean = numbers
        .map((n) => ({ label: (n.label ?? '').trim(), number: (n.number ?? '').trim() }))
        .filter((n) => n.label && n.number)
      const record = {
        code: cleanCode,
        name: name.trim(),
        emergency_numbers: clean,
        local_rules_md: rules.trim() || null,
        updated_at: new Date().toISOString(),
      }
      const query = isNew
        ? supabase.from('country_settings').insert(record)
        : supabase.from('country_settings').update(record).eq('code', row.code)
      return unwrap(await query)
    },
    onSuccess: () => {
      motion.toast('Saved')
      qc.invalidateQueries({ queryKey: ['admin_country_settings'] })
      onDone?.()
    },
  })

  const setNum = (i, k, v) => setNumbers((list) => list.map((n, j) => (j === i ? { ...n, [k]: v } : n)))
  const id = row?.code ?? 'new'

  return (
    <Card
      as="form"
      className="pm-stack"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate()
      }}
    >
      <div className="pm-admin-controls">
        <Field label="Code" htmlFor={`cc-code-${id}`} help={isNew ? 'Two letters (ISO 3166-1)' : undefined}>
          <Input
            id={`cc-code-${id}`}
            required
            maxLength={7}
            value={code}
            readOnly={!isNew}
            onChange={(e) => setCode(e.target.value)}
          />
        </Field>
        <Field label="Name" htmlFor={`cc-name-${id}`}>
          <Input id={`cc-name-${id}`} required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      </div>

      <fieldset className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)', border: 0, padding: 0, margin: 0 }}>
        <legend className="pm-label">Emergency numbers</legend>
        {!numbers.length && <p className="pm-caption pm-muted">None yet.</p>}
        {numbers.map((n, i) => (
          <div key={i} className="pm-admin-numbers">
            <Field label="Label" htmlFor={`cc-l-${id}-${i}`}>
              <Input
                id={`cc-l-${id}-${i}`}
                placeholder="Rabies helpline"
                value={n.label ?? ''}
                onChange={(e) => setNum(i, 'label', e.target.value)}
              />
            </Field>
            <Field label="Number" htmlFor={`cc-n-${id}-${i}`}>
              <Input
                id={`cc-n-${id}-${i}`}
                type="tel"
                value={n.number ?? ''}
                onChange={(e) => setNum(i, 'number', e.target.value)}
              />
            </Field>
            <Button
              variant="ghost"
              iconOnly
              icon="close"
              aria-label="Remove this number"
              onClick={() => setNumbers((list) => list.filter((_, j) => j !== i))}
            />
          </div>
        ))}
        <div>
          <Button size="sm" variant="ghost" icon="plus" onClick={() => setNumbers((list) => [...list, { label: '', number: '' }])}>
            Add a number
          </Button>
        </div>
      </fieldset>

      <Field label="Local rules and advice" optional htmlFor={`cc-rules-${id}`} help="Plain text or simple Markdown. Short sentences.">
        <Textarea id={`cc-rules-${id}`} rows={4} value={rules} onChange={(e) => setRules(e.target.value)} />
      </Field>

      <ErrorBox error={save.error} />
      <div className="pm-cluster">
        <Button type="submit" size="sm" busy={save.isPending}>
          {isNew ? 'Add country' : 'Save'}
        </Button>
        {isNew && (
          <Button size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
        {row?.updated_at && <span className="pm-caption pm-muted">Updated {timeAgo(row.updated_at)}</span>}
      </div>
    </Card>
  )
}
