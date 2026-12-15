// Small helpers shared by the organisation screens.
// Mirrors app/src/features/org/shared.js. Change it there first, then here.
import { createContext, useContext } from 'react'
import { useAuth } from '../../lib/auth'
import { uploadPhoto as uploadPrepared } from '../../lib/supabase'
import { preparePhoto } from '../../lib/image'

/**
 * The organisation loaded by `org/[orgId]/_layout.jsx`. Stands in for the web's
 * `useOutletContext()`: `const { org } = useOrg()`.
 */
export const OrgContext = createContext({ org: null })
export const useOrg = () => useContext(OrgContext)

/** What the signed-in person may do inside one organisation. */
export function useOrgRole(orgId) {
  const { orgs, isAdmin, user } = useAuth()
  const m = orgs.find((o) => o.id === orgId)
  const role = m?.role ?? null
  return {
    role,
    member: Boolean(m),
    isOrgAdmin: isAdmin || role === 'admin',
    canRespond: isAdmin || role === 'admin' || role === 'responder',
    canLog: role === 'admin' || role === 'responder' || role === 'team',
    userId: user?.id ?? null,
  }
}

/** States a case can be in while it still needs someone. */
export const OPEN_STATES = ['open', 'accepted', 'escalated', 'no_responder', 'forwarded']
export const ACTIONABLE_STATES = ['open', 'escalated', 'no_responder', 'forwarded']

/** Chip colour for a case state. */
export const STATE_CHIP = {
  open: 'urgent',
  escalated: 'urgent',
  no_responder: 'urgent',
  forwarded: 'sighting',
  accepted: 'found',
  resolved: 'resolved',
}

/** Turn database errors into kind, plain messages. */
export function friendly(e) {
  if (!e) return null
  const msg = e.message || String(e)
  if (e.code === '42501' || /not allowed|row-level security|permission denied/i.test(msg)) {
    return new Error('You don’t have permission to do this. Ask an admin of your organisation.')
  }
  if (/Failed to fetch|NetworkError|Network request failed/i.test(msg)) {
    return new Error('No connection right now. Please try again when you have signal.')
  }
  return e instanceof Error ? e : new Error(msg)
}

/**
 * Strip metadata, compress and upload a photo (an image-picker asset) to the
 * private media bucket. Paths are random (p/<uuid>), never containing the
 * uploader's id. The userId argument is kept for callers but not used.
 */
export async function uploadPhoto(_userId, asset) {
  return uploadPrepared(await preparePhoto(asset))
}

/** 'YYYY-MM' for a date, in local time. */
export function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
/** First day of a 'YYYY-MM' month as 'YYYY-MM-01'. */
export const monthDate = (key) => `${key}-01`
/** 'YYYY-MM' n months before the given key. */
export function addMonths(key, n) {
  const [y, m] = key.split('-').map(Number)
  return monthKey(new Date(y, m - 1 + n, 1))
}
export function monthName(key) {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
}

/** Safe file-name slug. */
export const slug = (s) =>
  String(s || 'pawmap')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'pawmap'
