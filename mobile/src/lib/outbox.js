import AsyncStorage from '@react-native-async-storage/async-storage'
import NetInfo from '@react-native-community/netinfo'
import { AppState } from 'react-native'
import { File, Directory, Paths } from 'expo-file-system'
import { randomUUID } from 'expo-crypto'
import { supabase, pointWkt, uploadPhoto } from './supabase'

/**
 * The offline outbox. Every field write (reports, survey walks, team logs)
 * goes here first, then sends when there's signal. Each item carries a
 * client_id so a retry after a dropped connection never creates a duplicate.
 * Items live in AsyncStorage; their photos are copied into the app's own
 * documents folder so they survive the app closing.
 */
const KEY = 'pm-outbox'
let items = null

async function load() {
  if (items) return items
  try {
    items = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]')
  } catch {
    items = []
  }
  return items
}
async function save() {
  await AsyncStorage.setItem(KEY, JSON.stringify(items ?? []))
}
async function update(id, patch) {
  await load()
  items = items.map((i) => (i.id === id ? { ...i, ...patch } : i))
  await save()
}

const listeners = new Set()
export function onOutboxChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const emit = () => listeners.forEach((fn) => fn())

async function keepPhoto(photo) {
  const dir = new Directory(Paths.document, 'outbox')
  if (!dir.exists) dir.create({ intermediates: true })
  const src = new File(photo.uri)
  const dest = new File(dir, `${randomUUID()}.jpg`)
  await src.copy(dest)
  return { uri: dest.uri, type: photo.type || 'image/jpeg', graphic: Boolean(photo.graphic) }
}
function dropPhotos(photos = []) {
  for (const p of photos) {
    try {
      const f = new File(p.uri)
      if (f.exists) f.delete()
    } catch {
      /* already gone */
    }
  }
}

/** Queue a write. photos: [{ uri, type, graphic }] from preparePhoto(). Returns the client id. */
export async function enqueue(kind, payload, photos = []) {
  await load()
  const id = randomUUID()
  const kept = await Promise.all(photos.map(keepPhoto))
  items.push({ id, kind, payload, photos: kept, status: 'queued', error: null, createdAt: Date.now() })
  await save()
  emit()
  flush()
  return id
}

/** Every item in the outbox (for per-kind counts such as queued walks or team logs). */
export const listItems = async () => [...(await load())]

export const pendingCount = async () => (await load()).filter((i) => i.status === 'queued' || i.status === 'failed').length
export const getItem = async (id) => (await load()).find((i) => i.id === id) ?? null

let flushing = null
/** Send everything queued. Safe to call often. */
export function flush() {
  if (flushing) return flushing
  flushing = (async () => {
    const net = await NetInfo.fetch()
    if (net.isConnected === false) return
    await load()
    const queue = items.filter((i) => i.status === 'queued' || i.status === 'failed').sort((a, b) => a.createdAt - b.createdAt)
    if (!queue.length) return
    let { data } = await supabase.auth.getSession()
    if (!data.session) {
      // Reports made offline before any session existed: sign in anonymously now.
      const res = await supabase.auth.signInAnonymously()
      if (res.error || !res.data.session) return
      data = { session: res.data.session }
    }
    for (const item of queue) {
      try {
        await update(item.id, { status: 'sending' })
        const result = await senders[item.kind](item)
        dropPhotos(item.photos)
        await update(item.id, { status: 'sent', result, photos: [], sentAt: Date.now() })
      } catch (e) {
        const permanent = e?.code && /^(23|42|P0)/.test(e.code)
        await update(item.id, { status: permanent ? 'error' : 'failed', error: e.message })
      }
      emit()
    }
    // Keep sent items for a day so the "sent" screen can find them.
    items = items.filter((i) => !(i.status === 'sent' && i.sentAt < Date.now() - 86400000))
    await save()
  })().finally(() => {
    flushing = null
  })
  return flushing
}

async function uploadPhotos(photos) {
  const paths = []
  for (const p of photos) {
    const path = await uploadPhoto(p)
    paths.push({ path, graphic: Boolean(p.graphic) })
  }
  return paths
}

function err(error) {
  const e = new Error(error.message)
  e.code = error.code
  return e
}

const senders = {
  async report(item) {
    const p = item.payload
    // Upsert on client_id: if a previous attempt reached the server, this is a no-op.
    const { error } = await supabase.from('reports').upsert(
      {
        client_id: item.id,
        type: p.type,
        species: p.species,
        count: p.count,
        mark: p.mark,
        age: p.age,
        behaviour: p.behaviour || null,
        severe: Boolean(p.severe),
        note: p.note || null,
        place_label: p.placeLabel || null,
        country_code: p.countryCode || null,
        location: pointWkt(p.lng, p.lat),
        accuracy_m: p.accuracy ?? null,
        is_anonymous: Boolean(p.anonymous),
        allow_contact: Boolean(p.allowContact),
        observed_at: new Date(p.observedAt || item.createdAt).toISOString(),
      },
      { onConflict: 'client_id', ignoreDuplicates: true },
    )
    if (error) throw err(error)
    const { data: row, error: e2 } = await supabase
      .from('reports')
      .select('id, receipt_code, status, merged_into')
      .eq('client_id', item.id)
      .single()
    if (e2) throw err(e2)
    if (item.photos?.length) {
      const paths = await uploadPhotos(item.photos)
      const { error: e3 } = await supabase
        .from('report_media')
        .insert(paths.map((x) => ({ report_id: row.id, path: x.path, graphic: x.graphic })))
      if (e3) throw err(e3)
    }
    return row
  },

  async survey(item) {
    const p = item.payload
    const { error } = await supabase.from('surveys').upsert(
      {
        client_id: item.id,
        route_id: p.routeId || null,
        track: p.trackWkt,
        started_at: new Date(p.startedAt).toISOString(),
        ended_at: new Date(p.endedAt).toISOString(),
        weather: p.weather || null,
      },
      { onConflict: 'client_id', ignoreDuplicates: true },
    )
    if (error) throw err(error)
    const { data: s, error: e2 } = await supabase.from('surveys').select('id, area_id').eq('client_id', item.id).single()
    if (e2) throw err(e2)
    const { count } = await supabase.from('survey_observations').select('id', { count: 'exact', head: true }).eq('survey_id', s.id)
    if (!count && p.observations.length) {
      const rows = p.observations.map((o) => ({
        survey_id: s.id,
        species: o.species,
        marked: o.marked,
        age: o.age,
        sex: o.sex,
        nursing: o.nursing,
        body_score: o.bodyScore ?? null,
        skin_problem: o.skin,
        injured: o.injured,
        owned: o.owned ?? null,
        location: o.lng != null ? pointWkt(o.lng, o.lat) : null,
        observed_at: new Date(o.t).toISOString(),
      }))
      const { error: e3 } = await supabase.from('survey_observations').insert(rows)
      if (e3) throw err(e3)
    }
    return s
  },

  async animal_event(item) {
    const p = item.payload
    const { error } = await supabase.from('animal_events').upsert(
      {
        client_id: item.id,
        animal_id: p.animalId || null,
        org_id: p.orgId || null,
        kind: p.kind,
        species: p.species || 'dog',
        source: p.source || (p.orgId ? 'team' : 'guardian'),
        location: p.lng != null ? pointWkt(p.lng, p.lat) : null,
        note: p.note || null,
        occurred_at: new Date(p.occurredAt || item.createdAt).toISOString(),
      },
      { onConflict: 'client_id', ignoreDuplicates: true },
    )
    if (error) throw err(error)
    return { ok: true }
  },
}


// Send when the connection comes back, when the app returns to the front, and every minute.
NetInfo.addEventListener((s) => {
  if (s.isConnected) flush()
})
AppState.addEventListener('change', (s) => {
  if (s === 'active') flush()
})
setInterval(() => flush(), 60_000)

// Small offline cache for things the Bitten screen needs with no signal.
export async function cachePut(key, value) {
  await AsyncStorage.setItem(`pm-cache:${key}`, JSON.stringify({ value, at: Date.now() }))
}
export async function cacheGet(key) {
  try {
    return JSON.parse((await AsyncStorage.getItem(`pm-cache:${key}`)) || 'null')?.value ?? null
  } catch {
    return null
  }
}
