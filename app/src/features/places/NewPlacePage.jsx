import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { pointWkt, supabase, unwrap } from '../../lib/supabase'
import { lastPosition, reverseGeocode } from '../../lib/geo'
import { PLACE_KINDS } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, ErrorBox, Field, Input, Loading, Page, PageHeader, Select, Textarea } from '../../ui'
import { NeedAccount, PickerMap } from '../community/shared'

export default function NewPlacePage() {
  const { ready, isMember, isAnonymous } = useAuth()
  if (!ready) return <Page narrow><Loading /></Page>
  if (!isMember) {
    return (
      <Page narrow>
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
  const { user } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [initial] = useState(() => lastPosition())
  const [at, setAt] = useState(null)
  const [f, setF] = useState({ kind: 'vet_clinic', name: '', address: '', phone: '', hours: '', website: '', notes: '' })
  const [touched, setTouched] = useState(false)
  const set = (k) => (e) => setF((cur) => ({ ...cur, [k]: e.target.value }))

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
      navigate('/places')
    },
  })

  function submit(e) {
    e.preventDefault()
    setTouched(true)
    if (nameError) return
    save.mutate()
  }

  return (
    <Page narrow>
      <PageHeader eyebrow="Clinics and centres" title="Add a place">
        A vet, a rabies vaccine centre for people, a shelter or a rescue office.
      </PageHeader>
      <form className="pm-stack" onSubmit={submit} noValidate>
        <Alert icon="shield">
          It won’t show on the public map straight away. Three people, including a Verifier, need to confirm it first. That keeps the list
          trustworthy for someone in a hurry.
        </Alert>

        <Field label="What kind of place?" htmlFor="pl-kind">
          <Select id="pl-kind" value={f.kind} onChange={set('kind')}>
            {Object.entries(PLACE_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Name" htmlFor="pl-name" error={touched ? nameError : null}>
          <Input id="pl-name" value={f.name} onChange={set('name')} maxLength={140} required />
        </Field>

        <Field label="Where is it?">
          <PickerMap initial={initial} onChange={setAt} icon={PLACE_KINDS[f.kind]?.icon ?? 'pin'} />
        </Field>

        <Field label="Address" optional htmlFor="pl-address" help="As people would say it, with a landmark if that helps.">
          <Input id="pl-address" value={f.address} onChange={set('address')} maxLength={240} />
        </Field>
        <Field label="Phone" optional htmlFor="pl-phone">
          <Input id="pl-phone" type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} maxLength={40} />
        </Field>
        <Field label="Opening hours" optional htmlFor="pl-hours" help="For example: Mon–Sat 9am–8pm, emergencies 24h.">
          <Input id="pl-hours" value={f.hours} onChange={set('hours')} maxLength={120} />
        </Field>
        <Field label="Website" optional htmlFor="pl-web">
          <Input id="pl-web" type="url" inputMode="url" value={f.website} onChange={set('website')} maxLength={200} />
        </Field>
        <Field label="Notes" optional htmlFor="pl-notes" help="Anything useful: low-cost, treats strays, has rabies vaccine, speaks a language…">
          <Textarea id="pl-notes" rows={3} value={f.notes} onChange={set('notes')} maxLength={500} />
        </Field>

        <ErrorBox error={save.error} />
        <div className="pm-sticky-actions">
          <Button variant="ghost" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button type="submit" variant="sun" icon="plus" busy={save.isPending}>
            Add place
          </Button>
        </div>
      </form>
    </Page>
  )
}
