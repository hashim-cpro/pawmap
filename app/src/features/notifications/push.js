// Web push on this device.
//
// The service worker (src/sw.js) shows the notification; the `dispatch` Edge
// Function sends it. Here we only ask permission and store the subscription.
//
// iPhone and iPad: Safari only allows web push for an app that has been added
// to the Home Screen (Share → Add to Home Screen, iOS 16.4 or later) and is
// opened from there. In a normal Safari tab `PushManager` is missing, so
// pushSupported() is false and the screen should suggest installing the app.
import { supabase, unwrap } from '../../lib/supabase'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY

/** The VAPID public key is base64url; the Push API wants raw bytes. */
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** True when this browser can receive web push (on iPhone: only once installed to the Home Screen). */
export function pushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** True on iPhone/iPad when PawMap is running in a Safari tab rather than installed. */
export function needsHomeScreenInstall() {
  if (typeof navigator === 'undefined') return false
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
  return ios && !standalone
}

async function currentSubscription() {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return reg ? reg.pushManager.getSubscription() : null
}

/** 'unsupported' | 'denied' | 'on' | 'off' for this device. */
export async function pushState() {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const sub = await currentSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

/**
 * Ask permission, subscribe this device and save it for the signed-in person.
 * Returns the new state. Must be called from a tap (browsers block the prompt otherwise).
 */
export async function enablePush(userId) {
  if (!pushSupported()) {
    throw new Error(
      needsHomeScreenInstall()
        ? 'On iPhone, add PawMap to your Home Screen first (Share, then Add to Home Screen), then open it from there.'
        : 'This browser can’t receive notifications. You’ll still see updates in your inbox.',
    )
  }
  if (!userId) throw new Error('Sign in first so we know whose updates to send.')
  if (!VAPID_PUBLIC_KEY) throw new Error('Notifications aren’t set up on this server yet.')

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    if (permission === 'denied') return 'denied'
    return 'off'
  }

  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    })
  }

  const { endpoint, keys } = sub.toJSON()
  unwrap(
    await supabase.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: navigator.userAgent.slice(0, 300),
      },
      { onConflict: 'endpoint' },
    ),
  )
  return 'on'
}

/** Stop push on this device: forget it on the server and unsubscribe locally. */
export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return 'off'
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
  if (error) throw new Error(error.message)
  return 'off'
}
