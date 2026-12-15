import { useState } from 'react'
import { View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '../../lib/supabase'
import { timeAgo } from '../../lib/format'
import { Button, Card, Cluster, ErrorBox, Field, Input, Skeleton, Stack, T, Textarea, motion } from '../../ui'
import { Controls, Grow } from './kit'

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
    <Stack>
      <T muted>
        Emergency numbers and local rules shown to people in each country (for example on the “I was bitten” screen). The
        “default” row is used wherever no country row exists. Only add numbers you have checked.
      </T>
      {rows.map((r) => (
        <CountryForm key={r.code} row={r} />
      ))}
      {adding ? (
        <CountryForm isNew onDone={() => setAdding(false)} />
      ) : (
        <Button variant="ghost" icon="plus" onPress={() => setAdding(true)}>
          Add a country
        </Button>
      )}
    </Stack>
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
      // The web form's `required` fields.
      if (!code.trim() || !name.trim()) throw new Error('Fill in the code and the name.')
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

  return (
    <Card style={{ gap: 16 }}>
      <Controls>
        <Grow>
          <Field label="Code" help={isNew ? 'Two letters (ISO 3166-1)' : undefined}>
            <Input
              maxLength={7}
              value={code}
              editable={Boolean(isNew)}
              autoCapitalize="characters"
              autoCorrect={false}
              onChangeText={setCode}
              accessibilityLabel="Code"
            />
          </Field>
        </Grow>
        <Grow>
          <Field label="Name">
            <Input value={name} onChangeText={setName} accessibilityLabel="Name" />
          </Field>
        </Grow>
      </Controls>

      <Stack gap={8}>
        <T v="label">Emergency numbers</T>
        {!numbers.length && <T v="caption">None yet.</T>}
        {numbers.map((n, i) => (
          // `.pm-admin-numbers`: label | number | remove
          <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <Field label="Label" style={{ flex: 1 }}>
              <Input placeholder="Rabies helpline" value={n.label ?? ''} onChangeText={(v) => setNum(i, 'label', v)} accessibilityLabel="Label" />
            </Field>
            <Field label="Number" style={{ flex: 1 }}>
              <Input keyboardType="phone-pad" value={n.number ?? ''} onChangeText={(v) => setNum(i, 'number', v)} accessibilityLabel="Number" />
            </Field>
            <Button
              variant="ghost"
              iconOnly
              icon="close"
              accessibilityLabel="Remove this number"
              onPress={() => setNumbers((list) => list.filter((_, j) => j !== i))}
            />
          </View>
        ))}
        <View>
          <Button size="sm" variant="ghost" icon="plus" onPress={() => setNumbers((list) => [...list, { label: '', number: '' }])}>
            Add a number
          </Button>
        </View>
      </Stack>

      <Field label="Local rules and advice" optional help="Plain text or simple Markdown. Short sentences.">
        <Textarea value={rules} onChangeText={setRules} accessibilityLabel="Local rules and advice" />
      </Field>

      <ErrorBox error={save.error} />
      <Cluster>
        <Button size="sm" busy={save.isPending} onPress={() => save.mutate()}>
          {isNew ? 'Add country' : 'Save'}
        </Button>
        {isNew && (
          <Button size="sm" variant="ghost" onPress={onDone}>
            Cancel
          </Button>
        )}
        {row?.updated_at && <T v="caption">Updated {timeAgo(row.updated_at)}</T>}
      </Cluster>
    </Card>
  )
}
