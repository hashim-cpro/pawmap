import { useState } from 'react'
import { View } from 'react-native'
import { useMutation } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { LEVELS } from '../../lib/format'
import { Button, Card, Chip, Cluster, Empty, ErrorBox, Field, Input, Select, Stack, T, motion } from '../../ui'
import { Controls, Grow } from './kit'

export default function PeopleTab() {
  const [email, setEmail] = useState('')
  const find = useMutation({
    mutationFn: (q) => rpc('admin_find_user', { email_q: q.includes('%') ? q : `%${q}%` }),
  })
  const submit = () => {
    if (email.trim()) find.mutate(email.trim())
  }

  return (
    <Stack>
      <T muted>
        Find someone by email to change their volunteer level, for example to make a trusted local volunteer a Verifier or an
        Area Steward. Levels are normally earned automatically.
      </T>
      <Controls>
        <Grow>
          <Field label="Email (or part of it)">
            <Input
              value={email}
              onChangeText={setEmail}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="search"
              onSubmitEditing={submit}
              accessibilityLabel="Email (or part of it)"
            />
          </Field>
        </Grow>
        <Button icon="search" busy={find.isPending} onPress={submit}>
          Find
        </Button>
      </Controls>
      <ErrorBox error={find.error} />
      {find.isSuccess && !find.data?.length && (
        <Empty title="No one found" icon="user" sleepy={false}>
          Only people who signed in with an email can be found. The search shows at most 5 matches.
        </Empty>
      )}
      <Stack gap={12}>
        {(find.data ?? []).map((p) => (
          <Person key={p.id} person={p} />
        ))}
      </Stack>
    </Stack>
  )
}

function Person({ person }) {
  const [level, setLevel] = useState(person.level)
  const [saved, setSaved] = useState(person.level)
  const save = useMutation({
    mutationFn: () => rpc('admin_set_level', { u: person.id, lvl: level }),
    onSuccess: () => {
      setSaved(level)
      motion.toast(`Level set to ${LEVELS[level]?.name ?? level}`)
    },
  })

  return (
    <Card style={{ gap: 16 }}>
      <Cluster justify="space-between" align="flex-start">
        <View style={{ flexShrink: 1, gap: 2 }}>
          <T v="h4">{person.display_name || person.email}</T>
          <T v="bodySm" muted>
            {person.email}
          </T>
        </View>
        {person.is_admin && <Chip status="evidence">Admin</Chip>}
      </Cluster>
      <Controls>
        <Grow>
          <Field label="Level" help={LEVELS[level]?.unlocks}>
            <Select
              title="Level"
              value={level}
              onChange={setLevel}
              options={Object.entries(LEVELS).map(([k, v]) => ({ value: k, label: v.name }))}
            />
          </Field>
        </Grow>
        <Button size="sm" busy={save.isPending} disabled={level === saved} onPress={() => save.mutate()}>
          Save level
        </Button>
      </Controls>
      <ErrorBox error={save.error} />
    </Card>
  )
}
