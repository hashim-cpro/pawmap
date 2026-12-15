// The live walk is kept in AsyncStorage (localStorage on the web) so the app
// closing, a phone call or a flat battery mid-walk never loses the count.
import { useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

export const WALK_KEY = 'pm-survey-walk'

export const emptyWalk = () => ({
  phase: 'idle', // idle | walking | done
  startedAt: null,
  points: [], // [{lng, lat, t}]
  obs: [],
  weather: '',
  routeId: null,
  summary: null,
})

/** Async on the phone: resolves to the saved walk, or an empty one. */
export async function loadWalk() {
  try {
    const w = JSON.parse((await AsyncStorage.getItem(WALK_KEY)) || 'null')
    return w && w.phase ? { ...emptyWalk(), ...w } : emptyWalk()
  } catch {
    return emptyWalk()
  }
}

export function saveWalk(w) {
  const done = w.phase === 'idle' ? AsyncStorage.removeItem(WALK_KEY) : AsyncStorage.setItem(WALK_KEY, JSON.stringify(w))
  return done.catch(() => {
    /* storage full: the walk still works in memory */
  })
}

/** The saved walk, or null while it is being read. */
export function useSavedWalk() {
  const [walk, setWalk] = useState(null)
  useEffect(() => {
    let live = true
    loadWalk().then((w) => live && setWalk(w))
    return () => {
      live = false
    }
  }, [])
  return walk
}

export const BODY_SCORES = [
  { v: 1, label: 'Very thin', help: 'Ribs, spine and hips stick out' },
  { v: 2, label: 'Thin', help: 'Ribs easy to see' },
  { v: 3, label: 'Good', help: 'Ribs not seen, waist visible' },
  { v: 4, label: 'Heavy', help: 'No waist' },
  { v: 5, label: 'Very heavy', help: 'Round, fat pads' },
]
