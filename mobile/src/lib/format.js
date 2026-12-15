// Labels, colour families and small formatters shared by every screen.

/** The five map colour families (build plan §6): urgent, sighting, litter, resolved, evidence. */
export const REPORT_TYPES = {
  injured: { label: 'Injured or sick', short: 'Injured', icon: 'heart', family: 'urgent', help: 'Needs help' },
  bite: { label: 'Bite or attack', short: 'Bite', icon: 'alert', family: 'urgent', help: 'A person was bitten or threatened' },
  rabies_suspect: {
    label: 'Possible rabies',
    short: 'Possible rabies',
    icon: 'alert',
    family: 'urgent',
    help: 'Drooling, biting at things, paralysis, unusual aggression',
  },
  sighting: { label: 'Sighting', short: 'Sighting', icon: 'paw', family: 'sighting', help: 'An animal or a group, seen while out' },
  litter: { label: 'Litter or puppies', short: 'Litter', icon: 'paw-pin', family: 'litter', help: 'A sign of breeding' },
  working_animal: {
    label: 'Working animal in distress',
    short: 'Working animal',
    icon: 'heart',
    family: 'urgent',
    help: 'Donkeys, horses, cattle',
  },
  dead: { label: 'Dead animal', short: 'Dead animal', icon: 'close', family: 'evidence', help: 'So it can be collected' },
  cruelty: {
    label: 'Cruelty, poisoning or culling',
    short: 'Cruelty',
    icon: 'shield',
    family: 'evidence',
    help: 'Logged as evidence with a timestamp. You can stay anonymous.',
  },
  lost_pet: { label: 'Lost pet', short: 'Lost pet', icon: 'search', family: 'lost', help: 'Your pet is missing' },
  found_pet: { label: 'Found pet', short: 'Found pet', icon: 'check', family: 'found', help: 'You found someone’s pet' },
}

export const PRIMARY_TYPES = ['injured', 'bite', 'rabies_suspect', 'sighting', 'litter']
export const MORE_TYPES = ['working_animal', 'dead', 'cruelty', 'lost_pet', 'found_pet']

export const SPECIES = {
  dog: { label: 'Dog', icon: 'dog' },
  cat: { label: 'Cat', icon: 'cat' },
  donkey_horse: { label: 'Donkey or horse', icon: 'paw' },
  cattle: { label: 'Cattle', icon: 'paw' },
  other: { label: 'Other', icon: 'bird' },
}

export const MARKS = {
  seen: 'Ear-notch or collar seen',
  not_seen: 'No mark',
  unsure: 'Can’t tell',
}

export const AGES = { puppy: 'Puppy', young: 'Young', adult: 'Adult', unknown: 'Not sure' }

export const OUTCOMES = {
  treated: 'Treated',
  vaccinated: 'Vaccinated',
  neutered: 'Neutered and vaccinated',
  rehomed: 'Rehomed',
  reunited: 'Reunited with owner',
  released: 'Treated and released',
  not_found: 'Couldn’t be found',
  died: 'Didn’t survive',
  other: 'Other',
}
export const HELPED = ['treated', 'vaccinated', 'neutered', 'rehomed', 'reunited', 'released']

export const CASE_STATES = {
  open: 'Waiting for a responder',
  accepted: 'Accepted',
  resolved: 'Resolved',
  declined: 'Declined',
  forwarded: 'Passed to another team',
  escalated: 'Escalated',
  no_responder: 'No responder nearby yet',
}

export const PLACE_KINDS = {
  vet_clinic: { label: 'Vet clinic', icon: 'hospital' },
  rabies_vaccine_centre: { label: 'Rabies vaccine centre (for people)', icon: 'syringe' },
  animal_hospital: { label: 'Animal hospital', icon: 'hospital' },
  shelter: { label: 'Shelter', icon: 'building' },
  ngo_office: { label: 'Rescue or NGO office', icon: 'users' },
  pharmacy: { label: 'Pharmacy', icon: 'plus' },
}

export const ORG_KINDS = {
  ngo: 'NGO',
  rescuer: 'Rescue team',
  vet: 'Vet practice',
  municipal: 'Municipal team',
  hospital: 'Hospital or health department',
  university: 'University',
  other: 'Other',
}

export const LEVELS = {
  spotter: { name: 'Spotter', how: 'Make your first report', unlocks: 'Your report history and area meters' },
  guardian: {
    name: 'Guardian',
    how: 'Look after a patch for 30 days and register the dogs there',
    unlocks: 'Dog profiles, the feeder badge and a direct line to NGOs',
  },
  surveyor: {
    name: 'Surveyor',
    how: 'Finish the short training and one survey walk checked by a mentor',
    unlocks: 'Survey mode and logged volunteer hours',
  },
  verifier: {
    name: 'Verifier',
    how: '10 reliable reports and 5 confirmations of others’ reports',
    unlocks: 'Confirm or reject reports, and review survey walks',
  },
  steward: { name: 'Area Steward', how: 'Chosen by a partner organisation', unlocks: 'Run drives and mentor surveyors' },
}

export const familyOf = (type) => REPORT_TYPES[type]?.family ?? 'sighting'

export function typeLabel(type, species, count = 1) {
  const sp = SPECIES[species]?.label?.toLowerCase() ?? 'animal'
  switch (type) {
    case 'injured':
      return `Injured ${sp}`
    case 'bite':
      return `${capital(sp)} bite`
    case 'rabies_suspect':
      return `${capital(sp)} with possible rabies signs`
    case 'litter':
      return species === 'cat' ? 'Litter of kittens' : 'Litter of puppies'
    case 'sighting':
      return count > 1 ? `${count} ${sp}s seen` : `${capital(sp)} seen`
    default:
      return REPORT_TYPES[type]?.label ?? 'Report'
  }
}

export const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

export function timeAgo(iso) {
  if (!iso) return ''
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 14) return `${d} day${d > 1 ? 's' : ''} ago`
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export const dateTime = (iso) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''
export const dateOnly = (iso) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''

export const pct = (v) => (v == null ? '—' : `${Math.round(Number(v))}%`)
export const num = (v) => (v == null ? '—' : Number(v).toLocaleString())

/** Save rows as a CSV file and open the share sheet (Files, Drive, email…). */
export async function downloadCsv(filename, rows, columns) {
  const cols = columns ?? Object.keys(rows[0] ?? {})
  const esc = (v) => {
    if (v == null) return ''
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
  const { File, Paths } = await import('expo-file-system')
  const Sharing = await import('expo-sharing')
  const file = new File(Paths.cache, filename)
  if (file.exists) file.delete()
  file.create()
  await file.write(csv)
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: filename, UTI: 'public.comma-separated-values-text' })
}

/** Share via the phone's share sheet. */
export async function shareLink({ title, text, url }) {
  const { Share } = await import('react-native')
  try {
    const res = await Share.share({ title, message: url ? `${text} ${url}` : text, url })
    return res.action !== Share.dismissedAction
  } catch {
    return false
  }
}

export const whatsappUrl = (text, url) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`
