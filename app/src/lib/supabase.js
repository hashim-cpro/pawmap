import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  // Fails loudly in development rather than half-working.
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local.')
}

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

/** Throws the Supabase error with its human message, so screens can show it. */
export function unwrap({ data, error }) {
  if (error) {
    const e = new Error(error.message || 'Something went wrong')
    e.code = error.code
    e.details = error.details
    throw e
  }
  return data
}

/** Call a Postgres function and return its data (throws on error). */
export async function rpc(name, args) {
  return unwrap(await supabase.rpc(name, args))
}

/** EWKT for a lng/lat point, the format PostGIS accepts through the API. */
export const pointWkt = (lng, lat) => `SRID=4326;POINT(${lng} ${lat})`

/** Short-lived link to a private photo. */
export async function signedUrl(path, seconds = 3600) {
  if (!path) return null
  const { data, error } = await supabase.storage.from('media').createSignedUrl(path, seconds)
  if (error) return null
  return data.signedUrl
}

/**
 * Upload a prepared photo (see image.js) to the private bucket and return its
 * path. Paths are random (p/<uuid>.webp) so they never reveal who uploaded
 * them; ownership is tracked by Storage itself.
 */
export async function uploadPhoto(blob) {
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `p/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('media').upload(path, blob, { contentType: blob.type, upsert: false })
  if (error) throw error
  return path
}
