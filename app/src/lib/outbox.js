import Dexie from 'dexie'
import { supabase, pointWkt, uploadPhoto } from './supabase'

/**
 * The offline outbox. Every field write (reports, survey walks, team logs)
 * goes here first, then sends when there's signal. Each item carries a
 * client_id so a retry after a dropped connection never creates a duplicate.
 */
export const db = new Dexie('pawmap')
db.version(1).stores({
  outbox: 'id, kind, status, createdAt',
  cache: 'key',
})

const listeners = new Set()
export function onOutboxChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const emit = () => listeners.forEach((fn) => fn())

export async function enqueue(kind, payload, photos = []) {
  const id = crypto.randomUUID()
  await db.outbox.put({ id, kind, payload, photos, status: 'queued', error: null, createdAt: Date.now() })
  emit()
  flush()
  return id
}

export const pendingCount = () => db.outbox.where('status').anyOf('queued', 'failed').count()
export const getItem = (id) => db.outbox.get(id)

let flushing = null
/** Send everything queued. Safe to call often. */
export function flush() {
  if (flushing) return flushing
  flushing = (async () => {
    if (!navigator.onLine) return
    const items = await db.outbox.where('status').anyOf('queued', 'failed').sortBy('createdAt')
    if (!items.length) return
    let { data } = await supabase.auth.getSession()
    if (!data.session) {
      // Reports made offline before any session existed: sign in anonymously now.
      const res = await supabase.auth.signInAnonymously()
      if (res.error || !res.data.session) return
      data = { session: res.data.session }
    }
    for (const item of items) {
      try {
        await db.outbox.update(item.id, { status: 'sending' })
        const result = await senders[item.kind](item)
        await db.outbox.update(item.id, { status: 'sent', result, photos: [], sentAt: Date.now() })
      } catch (e) {
        const permanent = e?.code && /^(23|42|P0)/.test(e.code)
        await db.outbox.update(item.id, { status: permanent ? 'error' : 'failed', error: e.message })
      }
      emit()
    }
    // Keep sent items for a day so the "sent" screen can find them.
    await db.outbox.where('status').equals('sent').filter((i) => i.sentAt < Date.now() - 86400000).delete()
  })().finally(() => {
    flushing = null
  })
  return flushing
}

async function uploadPhotos(photos) {
  const paths = []
  for (const p of photos) {
    const path = await uploadPhoto(p.blob)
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

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => flush())
  setInterval(() => flush(), 60_000)
}

// Small offline cache for things the Bitten screen needs with no signal.
export async function cachePut(key, value) {
  await db.cache.put({ key, value, at: Date.now() })
}
export async function cacheGet(key) {
  return (await db.cache.get(key))?.value ?? null
}
