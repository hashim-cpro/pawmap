import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth, levelAtLeast } from '../../lib/auth'
import { pointWkt, rpc, signedUrl, supabase, unwrap, uploadPhoto } from '../../lib/supabase'
import { circlePolygon, lastPosition } from '../../lib/geo'
import { preparePhoto } from '../../lib/image'
import { AGES, LEVELS, SPECIES, dateOnly, timeAgo } from '../../lib/format'
import { motion } from '../../lib/motion'
import {
  Alert, Button, Card, Check, Chip, Empty, ErrorBox, Field, Icon, Input, Loading, Page, PageHeader, Select, Sheet, Skeleton, Textarea,
} from '../../ui'
import { NeedAccount, PickerMap } from '../community/shared'

const STATUS_LABEL = { active: 'Around', missing: 'Missing', rehomed: 'Rehomed', deceased: 'Passed away' }

/** patches.geom is a single Polygon (not Multi), so build the EWKT here. */
const polygon = (ring) => {
  const pts = ring.map(([x, y]) => `${x.toFixed(6)} ${y.toFixed(6)}`)
  pts[pts.length - 1] = pts[0]
  return `SRID=4326;POLYGON((${pts.join(',')}))`
}

export default function PatchPage() {
  const { ready, isMember, isAnonymous } = useAuth()
  if (!ready) return <Page narrow><Loading /></Page>
  if (!isMember) {
    return (
      <Page narrow>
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

  return (
    <Page narrow>
      <PageHeader
        eyebrow="Guardian"
        title="Your patch"
        actions={
          <Button variant="sun" icon="plus" onClick={() => setCreating(true)}>
            New patch
          </Button>
        }
      >
        The street or park where you feed and look after animals. This is private: it’s never shown on the public map.
      </PageHeader>

      {q.isLoading && <Skeleton lines={4} />}
      <ErrorBox error={q.error || share.error} retry={q.error ? q.refetch : undefined} />

      {q.isSuccess && !patches.length && (
        <Empty icon="heart" title="No patch yet" action={<Button variant="sun" icon="plus" onClick={() => setCreating(true)}>Start your patch</Button>}
          note="Every dog you know by name counts.">
          Add the place you look after, then the animals there. You’ll have a simple record of who’s vaccinated, neutered and doing well.
        </Empty>
      )}

      <div className="pm-stack">
        {patches.map((p) => (
          <Card key={p.id} className="pm-stack">
            <div className="pm-cluster" style={{ justifyContent: 'space-between' }}>
              <div>
                <h2 className="pm-h3">{p.name}</h2>
                <p className="pm-body-sm pm-muted">Since {dateOnly(p.created_at)}</p>
              </div>
              <Button size="sm" variant="teal" icon="plus" onClick={() => setAddTo(p)}>
                Add an animal
              </Button>
            </div>
            {p.animals?.length ? (
              <ul className="pm-list">
                {p.animals.map((a) => (
                  <li key={a.id}>
                    <Link className="pm-row" to={`/animals/${a.id}`}>
                      <Thumb path={a.photo_path} species={a.species} />
                      <div className="pm-row__main">
                        <div className="pm-row__title">
                          {a.name} {a.status !== 'active' && <Chip status={a.status === 'missing' ? 'lost' : undefined}>{STATUS_LABEL[a.status]}</Chip>}
                        </div>
                        <div className="pm-row__meta">
                          {[
                            a.vaccinated_at ? `Vaccinated ${dateOnly(a.vaccinated_at)}` : 'Not vaccinated yet',
                            a.neutered ? 'Neutered' : null,
                            a.last_seen_at ? `seen ${timeAgo(a.last_seen_at)}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <Icon name="arrow" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pm-muted">No animals yet. Add the ones you know.</p>
            )}
            <Check
              label="Let partner NGOs working here see this patch"
              checked={p.share_with_orgs}
              disabled={share.isPending}
              onChange={(e) => share.mutate({ id: p.id, on: e.target.checked })}
            />
            <p className="pm-body-sm pm-muted">
              Only verified organisations that cover this area can see it, so they can plan vaccination drives with you. It is never public, and
              you can switch it off at any time.
            </p>
          </Card>
        ))}
      </div>

      <section className="pm-section">
        <Card className="pm-stack">
          <div className="pm-cluster">
            <Icon name="shield" />
            <h2 className="pm-h4">Becoming a Guardian</h2>
          </div>
          <p>{LEVELS.guardian.how}.</p>
          <p className="pm-muted pm-body-sm">Unlocks: {LEVELS.guardian.unlocks}.</p>
          {levelAtLeast(level, 'guardian') ? (
            <Alert kind="success" icon="check">You’re a Guardian. Thank you for looking after your patch.</Alert>
          ) : first ? (
            <p className="pm-body-sm">
              Your first patch is {daysIn} day{daysIn === 1 ? '' : 's'} old
              {daysIn < 30 ? `; ${30 - daysIn} to go.` : '.'} {!patches.some((x) => x.animals?.length) && 'Add at least one animal.'}
            </p>
          ) : null}
        </Card>
      </section>

      {creating && <NewPatchSheet onClose={() => setCreating(false)} />}
      {addTo && <NewAnimalSheet patch={addTo} onClose={() => setAddTo(null)} />}
    </Page>
  )
}

function Thumb({ path, species }) {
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
      <span className="pm-thumb">
        <img src={url} alt="" loading="lazy" />
      </span>
    )
  }
  return (
    <span className="pm-row__icon">
      <Icon name={SPECIES[species]?.icon ?? 'paw'} />
    </span>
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
      labelledBy="new-patch-title"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="sun" busy={save.isPending} onClick={() => save.mutate()}>
            Save patch
          </Button>
        </>
      }
    >
      <Field label="Name" htmlFor="patch-name" help="Something you’ll recognise, like “Park behind the mosque” or “Block C lane”.">
        <Input id="patch-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </Field>
      <Field label="Centre of your patch">
        <PickerMap initial={initial} onChange={setAt} family="resolved" icon="heart" />
      </Field>
      <Field label="Roughly how big?" htmlFor="patch-radius">
        <Select id="patch-radius" value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
          <option value={0}>Just this spot</option>
          <option value={75}>A few houses (about 75 m around)</option>
          <option value={150}>A street or small park (about 150 m)</option>
          <option value={300}>A neighbourhood block (about 300 m)</option>
          <option value={600}>A big area (about 600 m)</option>
        </Select>
      </Field>
      <Check label="Let partner NGOs working here see this patch" checked={shareOrgs} onChange={(e) => setShareOrgs(e.target.checked)} />
      <p className="pm-body-sm pm-muted">
        Off by default. If you switch it on, only verified organisations covering this area can see it, to plan vaccination with you. It’s never
        public.
      </p>
      <ErrorBox error={save.error} />
    </Sheet>
  )
}

function NewAnimalSheet({ patch, onClose }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [f, setF] = useState({ name: '', species: 'dog', sex: 'unknown', age: 'adult', description: '', marks: '' })
  const [photo, setPhoto] = useState(null)
  const [preview, setPreview] = useState(null)
  const set = (k) => (e) => setF((cur) => ({ ...cur, [k]: e.target.value }))

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  async function pick(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const blob = await preparePhoto(file)
    setPhoto(blob)
    setPreview(URL.createObjectURL(blob))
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
      labelledBy="new-animal-title"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="sun" busy={save.isPending} onClick={() => save.mutate()}>
            Add
          </Button>
        </>
      }
    >
      <Field label="Name" htmlFor="an-name">
        <Input id="an-name" value={f.name} onChange={set('name')} maxLength={60} />
      </Field>
      <div className="pm-grid" style={{ '--pm-grid-min': '140px', '--pm-grid-gap': 'var(--pm-space-3)' }}>
        <Field label="Species" htmlFor="an-species">
          <Select id="an-species" value={f.species} onChange={set('species')}>
            {Object.entries(SPECIES).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Sex" htmlFor="an-sex">
          <Select id="an-sex" value={f.sex} onChange={set('sex')}>
            <option value="unknown">Not sure</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
          </Select>
        </Field>
        <Field label="Age" htmlFor="an-age">
          <Select id="an-age" value={f.age} onChange={set('age')}>
            {Object.entries(AGES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Marks" optional htmlFor="an-marks" help="Ear-notch, collar colour, tag, a white patch…">
        <Input id="an-marks" value={f.marks} onChange={set('marks')} maxLength={200} />
      </Field>
      <Field label="Description" optional htmlFor="an-desc">
        <Textarea id="an-desc" rows={3} value={f.description} onChange={set('description')} maxLength={400} />
      </Field>
      <Field label="Photo" optional htmlFor="an-photo" help="Location data is removed from the photo before it’s saved. Only you can see it.">
        <input id="an-photo" type="file" accept="image/*" onChange={pick} />
      </Field>
      {preview && (
        <span className="pm-thumb" style={{ width: 96, height: 96 }}>
          <img src={preview} alt="Chosen photo" />
        </span>
      )}
      <ErrorBox error={save.error} />
    </Sheet>
  )
}
