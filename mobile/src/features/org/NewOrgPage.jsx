// Mirrors app/src/features/org/NewOrgPage.jsx. Change it there first, then here.
import { useState } from 'react'
import { router } from 'expo-router'
import { useMutation } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { supabase, unwrap } from '../../lib/supabase'
import { ORG_KINDS } from '../../lib/format'
import { Alert, AlertText, Button, Card, Empty, ErrorBox, Field, Input, Loading, Page, PageHeader, Select, Textarea, TextLink, motion } from '../../ui'
import { B } from './OrgBits'
import { friendly } from './shared'

const KIND_OPTIONS = Object.entries(ORG_KINDS).map(([value, label]) => ({ value, label }))

export default function NewOrgPage() {
  const { ready, user, isMember, refreshProfile } = useAuth()
  const [form, setForm] = useState({ name: '', kind: 'ngo', about: '', phone: '', website: '' })
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))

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
      router.replace(`/org/${row.id}`)
    },
  })

  if (!ready) return <Loading />

  if (!isMember) {
    return (
      <Page>
        <Empty title="Sign in first" icon="user" action={<Button to="/signin">Sign in with email</Button>}>
          Registering an organisation needs a signed-in account with an email, so we can reach you when we vet it.
        </Empty>
      </Page>
    )
  }

  return (
    <Page>
      <PageHeader eyebrow={<TextLink to="/org" caption>Your organisations</TextLink>} title="Register an organisation">
        NGOs, rescue teams, vet practices, city teams, hospitals and universities can all join.
      </PageHeader>

      <Alert icon="shield">
        <AlertText>
          New organisations start as <B>waiting for vetting</B>. A PawMap admin checks that you are real before you receive
          cases or see exact locations. You become this organisation’s admin and can add your team straight away.
        </AlertText>
      </Alert>

      <Card style={{ gap: 16, marginTop: 40 }}>
        <Field label="Name">
          <Input maxLength={120} value={form.name} onChangeText={set('name')} accessibilityLabel="Name" returnKeyType="next" />
        </Field>
        <Field label="What kind of organisation?">
          <Select value={form.kind} onChange={set('kind')} options={KIND_OPTIONS} title="What kind of organisation?" />
        </Field>
        <Field label="About" optional help="What you do and where. This helps us vet you quickly.">
          <Textarea maxLength={1000} value={form.about} onChangeText={set('about')} accessibilityLabel="About" />
        </Field>
        <Field label="Phone" optional help="Only shown to PawMap admins while we vet you.">
          <Input
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={form.phone}
            onChangeText={set('phone')}
            accessibilityLabel="Phone"
          />
        </Field>
        <Field label="Website or social page" optional>
          <Input
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            value={form.website}
            onChangeText={set('website')}
            accessibilityLabel="Website or social page"
          />
        </Field>
        <ErrorBox error={friendly(create.error)} />
        <Button variant="sun" size="lg" block busy={create.isPending} onPress={() => create.mutate()}>
          Register
        </Button>
      </Card>
    </Page>
  )
}
