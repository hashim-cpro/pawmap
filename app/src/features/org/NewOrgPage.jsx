import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { ORG_KINDS } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, Empty, ErrorBox, Field, Input, Loading, Page, PageHeader, Select, Textarea } from '../../ui'
import { friendly } from './shared'
import './org.css'

export default function NewOrgPage() {
  const { ready, user, isMember, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', kind: 'ngo', about: '', phone: '', website: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const create = useMutation({
    mutationFn: async () => {
      const name = form.name.trim()
      if (name.length < 2) throw new Error('Please give your organisation’s name.')
      let website = form.website.trim()
      if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`
      return unwrap(
        await supabase
          .from('orgs')
          .insert({
            name,
            kind: form.kind,
            about: form.about.trim() || null,
            phone: form.phone.trim() || null,
            website: website || null,
            created_by: user.id,
          })
          .select('id')
          .single(),
      )
    },
    onSuccess: async (row) => {
      await refreshProfile()
      motion.toast('Registered. We’ll check it soon.')
      navigate(`/org/${row.id}`)
    },
  })

  if (!ready) return <Loading />

  if (!isMember) {
    return (
      <Page narrow>
        <Empty
          title="Sign in first"
          icon="user"
          action={<Button to="/signin">Sign in with email</Button>}
        >
          Registering an organisation needs a signed-in account with an email, so we can reach you when we vet it.
        </Empty>
      </Page>
    )
  }

  return (
    <Page narrow>
      <PageHeader eyebrow={<Link to="/org">Your organisations</Link>} title="Register an organisation">
        NGOs, rescue teams, vet practices, city teams, hospitals and universities can all join.
      </PageHeader>

      <Alert icon="shield">
        New organisations start as <b>waiting for vetting</b>. A PawMap admin checks that you are real before you
        receive cases or see exact locations. You become this organisation’s admin and can add your team straight away.
      </Alert>

      <Card
        as="form"
        className="pm-stack pm-section"
        onSubmit={(e) => {
          e.preventDefault()
          create.mutate()
        }}
      >
        <Field label="Name" htmlFor="org-name">
          <Input id="org-name" required minLength={2} maxLength={120} value={form.name} onChange={set('name')} />
        </Field>
        <Field label="What kind of organisation?" htmlFor="org-kind">
          <Select id="org-kind" value={form.kind} onChange={set('kind')}>
            {Object.entries(ORG_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="About" optional htmlFor="org-about" help="What you do and where. This helps us vet you quickly.">
          <Textarea id="org-about" rows={4} maxLength={1000} value={form.about} onChange={set('about')} />
        </Field>
        <Field label="Phone" optional htmlFor="org-phone" help="Only shown to PawMap admins while we vet you.">
          <Input id="org-phone" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
        </Field>
        <Field label="Website or social page" optional htmlFor="org-web">
          <Input id="org-web" type="text" inputMode="url" value={form.website} onChange={set('website')} />
        </Field>
        <ErrorBox error={friendly(create.error)} />
        <Button type="submit" variant="sun" size="lg" block busy={create.isPending}>
          Register
        </Button>
      </Card>
    </Page>
  )
}
