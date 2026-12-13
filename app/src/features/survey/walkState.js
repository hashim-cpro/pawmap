// The live walk is kept in localStorage so a reload, a phone call or a
// dead tab mid-walk never loses the count.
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

export function loadWalk() {
  try {
    const w = JSON.parse(localStorage.getItem(WALK_KEY) || 'null')
    return w && w.phase ? { ...emptyWalk(), ...w } : emptyWalk()
  } catch {
    return emptyWalk()
  }
}

export function saveWalk(w) {
  try {
    if (w.phase === 'idle') localStorage.removeItem(WALK_KEY)
    else localStorage.setItem(WALK_KEY, JSON.stringify(w))
  } catch {
    /* storage full or private mode: the walk still works in memory */
  }
}

export const BODY_SCORES = [
  { v: 1, label: 'Very thin', help: 'Ribs, spine and hips stick out' },
  { v: 2, label: 'Thin', help: 'Ribs easy to see' },
  { v: 3, label: 'Good', help: 'Ribs not seen, waist visible' },
  { v: 4, label: 'Heavy', help: 'No waist' },
  { v: 5, label: 'Very heavy', help: 'Round, fat pads' },
]
