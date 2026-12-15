import 'react-native-url-polyfill/auto'
import { AppState } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'expo-crypto'
import { SUPABASE_KEY, SUPABASE_URL } from './config'

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.')
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    // PKCE so email links and the browser fallback come back as ?code= we can exchange.
    flowType: 'pkce',
  },
})

// Only refresh tokens while the app is in the foreground (Supabase's React Native guidance).
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh()
  else supabase.auth.stopAutoRefresh()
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
 * Upload a prepared photo (see image.js: `{ uri, type }`) to the private bucket
 * and return its path. Paths are random (p/<uuid>.jpg) so they never reveal who
 * uploaded them.
 */
export async function uploadPhoto(photo) {
  const type = photo.type || 'image/jpeg'
  const ext = type === 'image/webp' ? 'webp' : 'jpg'
  const path = `p/${randomUUID()}.${ext}`
  const body = await (await fetch(photo.uri)).arrayBuffer()
  const { error } = await supabase.storage.from('media').upload(path, body, { contentType: type, upsert: false })
  if (error) throw error
  return path
}
