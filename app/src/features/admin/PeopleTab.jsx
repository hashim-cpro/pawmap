import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { LEVELS } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Button, Card, Chip, Empty, ErrorBox, Field, Input, Select } from '../../ui'

export default function PeopleTab() {
  const [email, setEmail] = useState('')
  const find = useMutation({
    mutationFn: (q) => rpc('admin_find_user', { email_q: q.includes('%') ? q : `%${q}%` }),
  })

  return (
    <div className="pm-stack">
      <p className="pm-muted">
        Find someone by email to change their volunteer level, for example to make a trusted local volunteer a Verifier or an
        Area Steward. Levels are normally earned automatically.
      </p>
      <form
        className="pm-admin-controls"
        onSubmit={(e) => {
          e.preventDefault()
          if (email.trim()) find.mutate(email.trim())
        }}
      >
        <Field label="Email (or part of it)" htmlFor="people-q">
          <Input id="people-q" type="search" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Button type="submit" icon="search" busy={find.isPending} style={{ flex: '0 0 auto' }}>
          Find
        </Button>
      </form>
      <ErrorBox error={find.error} />
      {find.isSuccess && !find.data?.length && (
        <Empty title="No one found" icon="user" sleepy={false}>
          Only people who signed in with an email can be found. The search shows at most 5 matches.
        </Empty>
      )}
      <ul className="pm-list">
        {(find.data ?? []).map((p) => (
          <li key={p.id}>
            <Person person={p} />
          </li>
        ))}
      </ul>
    </div>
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
    <Card className="pm-stack">
      <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
        <div>
          <h3 className="pm-h4">{person.display_name || person.email}</h3>
          <p className="pm-body-sm pm-muted">{person.email}</p>
        </div>
        {person.is_admin && <Chip status="evidence">Admin</Chip>}
      </div>
      <div className="pm-admin-controls">
        <Field label="Level" htmlFor={`lvl-${person.id}`} help={LEVELS[level]?.unlocks}>
          <Select id={`lvl-${person.id}`} value={level} onChange={(e) => setLevel(e.target.value)}>
            {Object.entries(LEVELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.name}
              </option>
            ))}
          </Select>
        </Field>
        <Button size="sm" busy={save.isPending} disabled={level === saved} onClick={() => save.mutate()} style={{ flex: '0 0 auto' }}>
          Save level
        </Button>
      </div>
      <ErrorBox error={save.error} />
    </Card>
  )
}
