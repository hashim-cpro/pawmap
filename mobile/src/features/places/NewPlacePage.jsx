import { useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { pointWkt, supabase, unwrap } from '../../lib/supabase'
import { lastPosition, reverseGeocode } from '../../lib/geo'
import { PLACE_KINDS } from '../../lib/format'
import { border, useTheme } from '../../theme'
import { Alert, Button, ErrorBox, Field, Input, Loading, Page, PageHeader, Select, Stack, Textarea, motion } from '../../ui'
import { NeedAccount, PickerMap } from '../community/shared'

// Mirrors app/src/features/places/NewPlacePage.jsx.

const KIND_OPTIONS = Object.entries(PLACE_KINDS).map(([k, v]) => ({ value: k, label: v.label }))

export default function NewPlacePage() {
  const { ready, isMember, isAnonymous } = useAuth()
  if (!ready) return <Page><Loading /></Page>
  if (!isMember) {
    return (
      <Page>
        <PageHeader eyebrow="Clinics and centres" title="Add a place" />
        <NeedAccount anonymous={isAnonymous} title="Adding a place needs a free account">
          So neighbours can trust the list, every suggestion comes from a person with an account.
        </NeedAccount>
      </Page>
    )
  }
  return <PlaceForm />
}

function PlaceForm() {
  const { c } = useTheme()
  const { user } = useAuth()
  const qc = useQueryClient()
  const [initial] = useState(() => lastPosition())
  const [at, setAt] = useState(null)
  const [f, setF] = useState({ kind: 'vet_clinic', name: '', address: '', phone: '', hours: '', website: '', notes: '' })
  const [touched, setTouched] = useState(false)
  const set = (k) => (v) => setF((cur) => ({ ...cur, [k]: v }))

  const nameError = f.name.trim().length < 2 ? 'Give it a name (at least 2 letters).' : null

  const save = useMutation({
    mutationFn: async () => {
      if (!at) throw new Error('Move the map so the pin is on the place.')
      const { countryCode } = await reverseGeocode(at.lng, at.lat)
      const site = f.website.trim()
      return unwrap(
        await supabase.from('places').insert({
          kind: f.kind,
          name: f.name.trim(),
          address: f.address.trim() || null,
          phone: f.phone.trim() || null,
          hours: f.hours.trim() || null,
          website: site ? (/^https?:\/\//i.test(site) ? site : `https://${site}`) : null,
          notes: f.notes.trim() || null,
          location: pointWkt(at.lng, at.lat),
          country_code: countryCode ?? null,
          submitted_by: user.id,
        }),
      )
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my_pending_places'] })
      qc.invalidateQueries({ queryKey: ['places_pending'] })
      motion.celebrate('Thanks! Neighbours will check it.')
      router.replace('/places')
    },
  })

  function submit() {
    setTouched(true)
    if (nameError) return
    save.mutate()
  }

  const footer = (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'flex-end',
        flexWrap: 'wrap',
        gap: 12,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 12,
        borderTopWidth: border.thin,
        borderColor: c.outlineSoft,
        backgroundColor: c.surface,
      }}
    >
      <Button variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/places'))}>
        Cancel
      </Button>
      <Button variant="sun" icon="plus" busy={save.isPending} onPress={submit}>
        Add place
      </Button>
    </View>
  )

  return (
    <Page footer={footer}>
      <PageHeader eyebrow="Clinics and centres" title="Add a place">
        A vet, a rabies vaccine centre for people, a shelter or a rescue office.
      </PageHeader>
      <Stack>
        <Alert icon="shield">
          It won’t show on the public map straight away. Three people, including a Verifier, need to confirm it first. That keeps the list
          trustworthy for someone in a hurry.
        </Alert>

        <Field label="What kind of place?">
          <Select value={f.kind} onChange={set('kind')} options={KIND_OPTIONS} title="What kind of place?" />
        </Field>
        <Field label="Name" error={touched ? nameError : null}>
          <Input value={f.name} onChangeText={set('name')} maxLength={140} accessibilityLabel="Name" error={Boolean(touched && nameError)} />
        </Field>

        <Field label="Where is it?">
          <PickerMap initial={initial} onChange={setAt} icon={PLACE_KINDS[f.kind]?.icon ?? 'pin'} />
        </Field>

        <Field label="Address" optional help="As people would say it, with a landmark if that helps.">
          <Input value={f.address} onChangeText={set('address')} maxLength={240} accessibilityLabel="Address" />
        </Field>
        <Field label="Phone" optional>
          <Input value={f.phone} onChangeText={set('phone')} maxLength={40} keyboardType="phone-pad" textContentType="telephoneNumber" accessibilityLabel="Phone" />
        </Field>
        <Field label="Opening hours" optional help="For example: Mon–Sat 9am–8pm, emergencies 24h.">
          <Input value={f.hours} onChangeText={set('hours')} maxLength={120} accessibilityLabel="Opening hours" />
        </Field>
        <Field label="Website" optional>
          <Input
            value={f.website}
            onChangeText={set('website')}
            maxLength={200}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="URL"
            accessibilityLabel="Website"
          />
        </Field>
        <Field label="Notes" optional help="Anything useful: low-cost, treats strays, has rabies vaccine, speaks a language…">
          <Textarea value={f.notes} onChangeText={set('notes')} maxLength={500} numberOfLines={3} accessibilityLabel="Notes" />
        </Field>

        <ErrorBox error={save.error} />
      </Stack>
    </Page>
  )
}
