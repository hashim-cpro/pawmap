import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth, levelAtLeast } from '../../lib/auth'
import { pointWkt, rpc, signedUrl, supabase, unwrap, uploadPhoto } from '../../lib/supabase'
import { circlePolygon, lastPosition } from '../../lib/geo'
import { preparePhoto } from '../../lib/image'
import { AGES, LEVELS, SPECIES, dateOnly, timeAgo } from '../../lib/format'
import { border, fonts, useTheme } from '../../theme'
import {
  Alert,
  AlertText,
  Button,
  Card,
  Check,
  Chip,
  Cluster,
  Empty,
  ErrorBox,
  Field,
  Icon,
  Input,
  Loading,
  Page,
  PageHeader,
  Row,
  Section,
  Select,
  Sheet,
  Skeleton,
  Stack,
  T,
  Textarea,
  motion,
} from '../../ui'
import { NeedAccount, PickerMap } from '../community/shared'

// Mirrors app/src/features/patch/PatchPage.jsx. Change it there first, then here.

const STATUS_LABEL = { active: 'Around', missing: 'Missing', rehomed: 'Rehomed', deceased: 'Passed away' }

/** patches.geom is a single Polygon (not Multi), so build the EWKT here. */
const polygon = (ring) => {
  const pts = ring.map(([x, y]) => `${x.toFixed(6)} ${y.toFixed(6)}`)
  pts[pts.length - 1] = pts[0]
  return `SRID=4326;POLYGON((${pts.join(',')}))`
}

const RADII = [
  { value: 0, label: 'Just this spot' },
  { value: 75, label: 'A few houses (about 75 m around)' },
  { value: 150, label: 'A street or small park (about 150 m)' },
  { value: 300, label: 'A neighbourhood block (about 300 m)' },
  { value: 600, label: 'A big area (about 600 m)' },
]
const SPECIES_OPTIONS = Object.entries(SPECIES).map(([k, v]) => ({ value: k, label: v.label }))
const SEX_OPTIONS = [
  { value: 'unknown', label: 'Not sure' },
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
]
const AGE_OPTIONS = Object.entries(AGES).map(([k, v]) => ({ value: k, label: v }))

export default function PatchPage() {
  const { ready, isMember, isAnonymous } = useAuth()
  if (!ready) return <Page><Loading /></Page>
  if (!isMember) {
    return (
      <Page>
        <PageHeader eyebrow="Guardian" title="Your patch" />
        <NeedAccount anonymous={isAnonymous} title="Your patch needs a free account">
          Feeders and carers can keep a private record of the animals they look after.
        </NeedAccount>
      </Page>
    )
  }
  return <Patches />
}

function Patches() {
  const { user, level, refreshProfile } = useAuth()
  const [creating, setCreating] = useState(false)
  const [addTo, setAddTo] = useState(null)
  const qc = useQueryClient()

  const q = useQuery({
    queryKey: ['patches', user.id],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('patches')
          .select('id, name, share_with_orgs, created_at, animals(id, name, species, sex, age, status, photo_path, vaccinated_at, neutered, last_seen_at)')
          .eq('guardian_id', user.id)
          .order('created_at'),
      ),
  })
  const patches = q.data ?? []
  const [now] = useState(() => Date.now())

  // Guardian is earned after 30 days with registered animals. Ask the server
  // to re-check once someone qualifies, so the level appears without waiting.
  const qualifies = patches.some((p) => p.animals?.length && now - new Date(p.created_at) > 30 * 86400000)
  const checked = useRef(false)
  useEffect(() => {
    if (qualifies && !levelAtLeast(level, 'guardian') && !checked.current) {
      checked.current = true
      rpc('refresh_my_level').then(refreshProfile).catch(() => {})
    }
  }, [qualifies, level, refreshProfile])

  const share = useMutation({
    mutationFn: async ({ id, on }) => unwrap(await supabase.from('patches').update({ share_with_orgs: on }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['patches'] }),
  })

  const first = patches[0]
  const daysIn = first ? Math.floor((now - new Date(first.created_at)) / 86400000) : 0
  const error = q.error || share.error

  return (
    <Page onRefresh={q.refetch} refreshing={q.isRefetching}>
      <PageHeader
        eyebrow="Guardian"
        title="Your patch"
        actions={
          <Button variant="sun" icon="plus" onPress={() => setCreating(true)}>
            New patch
          </Button>
        }
      >
        The street or park where you feed and look after animals. This is private: it’s never shown on the public map.
      </PageHeader>

      <Stack>
        {q.isLoading && <Skeleton lines={4} />}
        {error && <ErrorBox error={error} retry={q.error ? q.refetch : undefined} />}

        {q.isSuccess && !patches.length && (
          <Empty
            icon="heart"
            title="No patch yet"
            action={
              <Button variant="sun" icon="plus" onPress={() => setCreating(true)}>
                Start your patch
              </Button>
            }
            note="Every dog you know by name counts."
          >
            Add the place you look after, then the animals there. You’ll have a simple record of who’s vaccinated, neutered and doing well.
          </Empty>
        )}

        {patches.map((p) => (
          <Card key={p.id} style={{ gap: 16 }}>
            <Cluster style={{ justifyContent: 'space-between' }}>
              <View style={{ gap: 2 }}>
                <T v="h3" accessibilityRole="header">
                  {p.name}
                </T>
                <T v="bodySm" muted>
                  Since {dateOnly(p.created_at)}
                </T>
              </View>
              <Button size="sm" variant="teal" icon="plus" onPress={() => setAddTo(p)}>
                Add an animal
              </Button>
            </Cluster>
            {p.animals?.length ? (
              <Stack gap={12}>
                {p.animals.map((a) => (
                  <Row
                    key={a.id}
                    to={`/animals/${a.id}`}
                    title={
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <Thumb path={a.photo_path} species={a.species} />
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Cluster gap={6}>
                            <T style={{ fontFamily: fonts.bodyBlack }}>{a.name}</T>
                            {a.status !== 'active' && <Chip status={a.status === 'missing' ? 'lost' : undefined}>{STATUS_LABEL[a.status]}</Chip>}
                          </Cluster>
                          <T v="bodySm" muted>
                            {[
                              a.vaccinated_at ? `Vaccinated ${dateOnly(a.vaccinated_at)}` : 'Not vaccinated yet',
                              a.neutered ? 'Neutered' : null,
                              a.last_seen_at ? `seen ${timeAgo(a.last_seen_at)}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </T>
                        </View>
                      </View>
                    }
                    right={<Icon name="arrow" />}
                  />
                ))}
              </Stack>
            ) : (
              <T muted>No animals yet. Add the ones you know.</T>
            )}
            <Check
              label="Let partner NGOs working here see this patch"
              checked={p.share_with_orgs}
              disabled={share.isPending}
              onChange={(on) => share.mutate({ id: p.id, on })}
            />
            <T v="bodySm" muted>
              Only verified organisations that cover this area can see it, so they can plan vaccination drives with you. It is never public, and
              you can switch it off at any time.
            </T>
          </Card>
        ))}
      </Stack>

      <Section>
        <Card style={{ gap: 16 }}>
          <Cluster>
            <Icon name="shield" />
            <T v="h4" accessibilityRole="header">
              Becoming a Guardian
            </T>
          </Cluster>
          <T>{LEVELS.guardian.how}.</T>
          <T v="bodySm" muted>
            Unlocks: {LEVELS.guardian.unlocks}.
          </T>
          {levelAtLeast(level, 'guardian') ? (
            <Alert kind="success" icon="check">
              <AlertText kind="success">You’re a Guardian. Thank you for looking after your patch.</AlertText>
            </Alert>
          ) : first ? (
            <T v="bodySm">
              Your first patch is {daysIn} day{daysIn === 1 ? '' : 's'} old
              {daysIn < 30 ? `; ${30 - daysIn} to go.` : '.'} {!patches.some((x) => x.animals?.length) && 'Add at least one animal.'}
            </T>
          ) : null}
        </Card>
      </Section>

      {creating && <NewPatchSheet onClose={() => setCreating(false)} />}
      {addTo && <NewAnimalSheet patch={addTo} onClose={() => setAddTo(null)} />}
    </Page>
  )
}

/** `pm-thumb`: 56 px photo square, or the species icon in a `pm-row__icon` tile. */
function Thumb({ path, species, size = 56 }) {
  const { c } = useTheme()
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let live = true
    if (path) signedUrl(path).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [path])
  if (url) {
    return (
      <View style={{ width: size, height: size, borderRadius: 12, overflow: 'hidden', borderWidth: border.thin, borderColor: c.outline, backgroundColor: c.surfaceSunk }}>
        <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityIgnoresInvertColors />
      </View>
    )
  }
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.accentSoft,
        borderWidth: 2,
        borderColor: c.outline,
      }}
    >
      <Icon name={SPECIES[species]?.icon ?? 'paw'} color={c.text} />
    </View>
  )
}

function NewPatchSheet({ onClose }) {
  const qc = useQueryClient()
  const [initial] = useState(() => lastPosition())
  const [at, setAt] = useState(null)
  const [name, setName] = useState('')
  const [radius, setRadius] = useState(150)
  const [shareOrgs, setShareOrgs] = useState(false)

  const save = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error('Give your patch a name.')
      if (!at) throw new Error('Move the map so the pin is on your patch.')
      return unwrap(
        await supabase.from('patches').insert({
          name: name.trim(),
          center: pointWkt(at.lng, at.lat),
          geom: radius ? polygon(circlePolygon(at.lng, at.lat, radius)) : null,
          share_with_orgs: shareOrgs,
        }),
      )
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patches'] })
      motion.toast('Patch saved')
      onClose()
    },
  })

  return (
    <Sheet
      open
      onClose={onClose}
      title="New patch"
      footer={
        <>
          <Button variant="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button variant="sun" busy={save.isPending} onPress={() => save.mutate()}>
            Save patch
          </Button>
        </>
      }
    >
      <Field label="Name" help="Something you’ll recognise, like “Park behind the mosque” or “Block C lane”.">
        <Input accessibilityLabel="Name" value={name} onChangeText={setName} maxLength={80} />
      </Field>
      <Field label="Centre of your patch">
        <PickerMap initial={initial} onChange={setAt} family="resolved" icon="heart" />
      </Field>
      <Field label="Roughly how big?">
        <Select title="Roughly how big?" value={radius} onChange={(v) => setRadius(Number(v))} options={RADII} />
      </Field>
      <Check label="Let partner NGOs working here see this patch" checked={shareOrgs} onChange={setShareOrgs} />
      <T v="bodySm" muted>
        Off by default. If you switch it on, only verified organisations covering this area can see it, to plan vaccination with you. It’s never
        public.
      </T>
      <ErrorBox error={save.error} />
    </Sheet>
  )
}

function NewAnimalSheet({ patch, onClose }) {
  const { c } = useTheme()
  const qc = useQueryClient()
  const [f, setF] = useState({ name: '', species: 'dog', sex: 'unknown', age: 'adult', description: '', marks: '' })
  const [photo, setPhoto] = useState(null)
  const [pickError, setPickError] = useState(null)
  const set = (k) => (v) => setF((cur) => ({ ...cur, [k]: v }))

  async function pick(camera) {
    setPickError(null)
    try {
      const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!perm.granted) throw new Error(camera ? 'Camera access is switched off for PawMap.' : 'Photo access is switched off for PawMap.')
      const opts = { mediaTypes: ['images'], quality: 1, exif: false }
      const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
      if (res.canceled || !res.assets?.[0]) return
      setPhoto(await preparePhoto(res.assets[0]))
    } catch (e) {
      setPickError(e)
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!f.name.trim()) throw new Error('Give them a name, even a nickname.')
      let photo_path = null
      if (photo) {
        photo_path = await uploadPhoto(photo)
      }
      return unwrap(
        await supabase.from('animals').insert({
          patch_id: patch.id,
          name: f.name.trim(),
          species: f.species,
          sex: f.sex,
          age: f.age,
          description: f.description.trim() || null,
          marks: f.marks.trim() || null,
          photo_path,
        }),
      )
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['patches'] })
      motion.toast(`${f.name.trim()} added`)
      onClose()
    },
  })

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Add an animal to ${patch.name}`}
      footer={
        <>
          <Button variant="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button variant="sun" busy={save.isPending} onPress={() => save.mutate()}>
            Add
          </Button>
        </>
      }
    >
      <Field label="Name">
        <Input accessibilityLabel="Name" value={f.name} onChangeText={set('name')} maxLength={60} />
      </Field>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Field label="Species" style={{ flexGrow: 1, flexBasis: 140 }}>
          <Select title="Species" value={f.species} onChange={set('species')} options={SPECIES_OPTIONS} />
        </Field>
        <Field label="Sex" style={{ flexGrow: 1, flexBasis: 140 }}>
          <Select title="Sex" value={f.sex} onChange={set('sex')} options={SEX_OPTIONS} />
        </Field>
        <Field label="Age" style={{ flexGrow: 1, flexBasis: 140 }}>
          <Select title="Age" value={f.age} onChange={set('age')} options={AGE_OPTIONS} />
        </Field>
      </View>
      <Field label="Marks" optional help="Ear-notch, collar colour, tag, a white patch…">
        <Input accessibilityLabel="Marks" value={f.marks} onChangeText={set('marks')} maxLength={200} />
      </Field>
      <Field label="Description" optional>
        <Textarea accessibilityLabel="Description" value={f.description} onChangeText={set('description')} maxLength={400} />
      </Field>
      <Field label="Photo" optional help="Location data is removed from the photo before it’s saved. Only you can see it.">
        <Cluster>
          <Button size="sm" variant="ghost" icon="camera" onPress={() => pick(true)}>
            Take a photo
          </Button>
          <Button size="sm" variant="ghost" icon="plus" onPress={() => pick(false)}>
            Choose a photo
          </Button>
        </Cluster>
      </Field>
      {photo && (
        <View style={{ width: 96, height: 96, borderRadius: 12, overflow: 'hidden', borderWidth: border.thin, borderColor: c.outline, backgroundColor: c.surfaceSunk }}>
          <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityLabel="Chosen photo" />
        </View>
      )}
      <ErrorBox error={pickError || save.error} />
    </Sheet>
  )
}
