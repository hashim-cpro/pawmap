import { useState } from 'react'
import { Alert as Dialog, Pressable, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import * as Haptics from 'expo-haptics'
import NetInfo from '@react-native-community/netinfo'
import { useAuth } from '../../lib/auth'
import { enqueue } from '../../lib/outbox'
import { preparePhoto } from '../../lib/image'
import { AGES, MARKS, MORE_TYPES, PRIMARY_TYPES, REPORT_TYPES, SPECIES } from '../../lib/format'
import { border, fonts, lift, palette, radius, text, useTheme } from '../../theme'
import { Alert, AlertText, Button, Check, Field, Icon, Page, Segmented, Stack, Stepper, SunsetButton, T, TextLink, Textarea } from '../../ui'
import { FirstAidSteps, NearestCentres, SafetyNote } from '../bitten/FirstAid'
import LocationPicker from './LocationPicker'

// Mirrors app/src/features/report/ReportPage.jsx. Change it there first, then here.

const GRAPHIC_TYPES = ['injured', 'dead', 'cruelty', 'working_animal']

/** The progress dashes over the flow (`pm-steps`). */
function Steps({ count, idx }) {
  const { c } = useTheme()
  return (
    <View style={{ flexDirection: 'row', gap: 6, marginBottom: 20 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 6,
            borderRadius: 99,
            borderWidth: 1.5,
            borderColor: i <= idx ? c.outline : c.outlineSoft,
            backgroundColor: i <= idx ? c.accent : c.surfaceSunk,
          }}
        />
      ))}
    </View>
  )
}

/** A big "what did you see" choice (`pm-type-tile`). */
function TypeTile({ family, icon, label, help, onPress }) {
  const { c } = useTheme()
  const tint = family ? c.status[family]?.solid ?? c.accentSoft : c.accentSoft
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${help}`}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {})
        onPress()
      }}
      style={({ pressed }) => [
        {
          flex: 1,
          minHeight: 112,
          alignItems: 'flex-start',
          gap: 6,
          padding: 16,
          borderWidth: border.thick,
          borderColor: c.outline,
          ...radius.sticker,
          backgroundColor: c.surface,
        },
        lift(c.outline, pressed ? 3 : 5),
        pressed && { transform: [{ translateY: 3 }] },
      ]}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: tint,
          borderWidth: 2,
          borderColor: c.outline,
        }}
      >
        <Icon name={icon} color={c.text} />
      </View>
      <T style={{ fontFamily: fonts.displayBold, fontSize: text.lg, lineHeight: text.lg * 1.15 }}>{label}</T>
      <T style={{ fontSize: text.xs, lineHeight: text.xs * 1.3, color: c.textMuted }}>{help}</T>
    </Pressable>
  )
}

/** Two tiles per row, like `pm-type-grid` at phone width. */
function TypeGrid({ tiles }) {
  const rows = []
  for (let i = 0; i < tiles.length; i += 2) rows.push(tiles.slice(i, i + 2))
  return (
    <View style={{ gap: 12 }}>
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
          {row}
          {row.length === 1 && <View style={{ flex: 1 }} />}
        </View>
      ))}
    </View>
  )
}

/** The action bar under the flow (`pm-sticky-actions`), sitting above the tab bar. */
function StickyActions({ children }) {
  const { c } = useTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        marginHorizontal: 16,
        marginTop: 8,
        marginBottom: 8,
        backgroundColor: c.bg,
        borderWidth: border.thin,
        borderColor: c.outlineSoft,
        borderRadius: radius.lg,
      }}
    >
      {children}
    </View>
  )
}

/**
 * The quick report: What → Where → Details → Send. Aim: under 20 seconds,
 * no sign-up. Saved to the phone first, so it works with no signal.
 */
export default function ReportPage() {
  const params = useLocalSearchParams()
  const { c } = useTheme()
  const { ensureSession } = useAuth()
  const initialType = REPORT_TYPES[params.type] ? params.type : null
  const [step, setStep] = useState(initialType ? (initialType === 'bite' ? 'aid' : 'where') : 'what')
  const [showMore, setShowMore] = useState(false)
  const [r, setR] = useState({
    type: initialType,
    species: 'dog',
    count: 1,
    mark: 'unsure',
    age: 'adult',
    behaviour: null,
    severe: false,
    note: '',
    anonymous: initialType === 'cruelty',
    allowContact: false,
  })
  const [where, setWhere] = useState(null)
  const [photos, setPhotos] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (patch) => setR((x) => ({ ...x, ...patch }))

  const pickType = (t) => {
    set({ type: t, anonymous: t === 'cruelty' ? true : r.anonymous, age: t === 'litter' ? 'puppy' : r.age })
    setStep(t === 'bite' ? 'aid' : 'where')
  }

  const addPhotos = async (assets) => {
    const room = 3 - photos.length
    const out = []
    for (const a of assets.slice(0, room)) {
      try {
        const p = await preparePhoto(a)
        out.push({ uri: p.uri, type: p.type, graphic: GRAPHIC_TYPES.includes(r.type) })
      } catch {
        setError(new Error('That photo couldn’t be read. Try another one.'))
      }
    }
    setPhotos((p) => [...p, ...out].slice(0, 3))
  }

  // The web's file input offers camera or library on phones; so do we.
  const pickFrom = async (source) => {
    const room = 3 - photos.length
    if (room <= 0) return
    try {
      let res
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync()
        if (!perm.granted) {
          setError(new Error('Camera access is off for PawMap. Turn it on in Settings, or choose a photo from your library.'))
          return
        }
        res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
      } else {
        res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 1 })
      }
      if (!res.canceled && res.assets?.length) await addPhotos(res.assets)
    } catch {
      setError(new Error('That photo couldn’t be read. Try another one.'))
    }
  }
  const addPhoto = () =>
    Dialog.alert('Add photo', undefined, [
      { text: 'Take photo', onPress: () => pickFrom('camera') },
      { text: 'Choose from library', onPress: () => pickFrom('library') },
      { text: 'Cancel', style: 'cancel' },
    ])

  const send = async () => {
    if (!where) {
      setError(new Error('Set the spot on the map first.'))
      setStep('where')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const net = await NetInfo.fetch()
      if (net.isConnected !== false) await ensureSession()
      const id = await enqueue(
        'report',
        {
          ...r,
          lng: where.lng,
          lat: where.lat,
          accuracy: where.accuracy,
          placeLabel: where.label,
          countryCode: where.countryCode,
          observedAt: Date.now(),
        },
        photos.map(({ uri, type, graphic }) => ({ uri, type, graphic })),
      )
      router.replace(`/report/sent/${id}`)
    } catch (e) {
      setError(e)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {})
      setBusy(false)
    }
  }

  const steps = ['what', 'where', 'details']
  const idx = step === 'aid' ? 0 : steps.indexOf(step)
  const meta = REPORT_TYPES[r.type]

  let footer = null
  if (step === 'aid') {
    footer = (
      <StickyActions>
        <Button variant="ghost" onPress={() => setStep('what')}>
          Back
        </Button>
        <Button style={{ flex: 1 }} onPress={() => setStep('where')}>
          Now report the dog
        </Button>
      </StickyActions>
    )
  } else if (step === 'where') {
    footer = (
      <StickyActions>
        <Button variant="ghost" onPress={() => setStep(r.type === 'bite' ? 'aid' : 'what')}>
          Back
        </Button>
        <Button style={{ flex: 1 }} onPress={() => setStep('details')} disabled={!where}>
          This is the spot
        </Button>
      </StickyActions>
    )
  } else if (step === 'details' && meta) {
    footer = (
      <StickyActions>
        <Button variant="ghost" onPress={() => setStep('where')}>
          Back
        </Button>
        <SunsetButton wrapStyle={{ flex: 1 }} block size="lg" icon="paw" busy={busy} onPress={send}>
          Send report
        </SunsetButton>
      </StickyActions>
    )
  }

  const types = showMore ? [...PRIMARY_TYPES, ...MORE_TYPES] : PRIMARY_TYPES
  const tiles = types.map((t) => (
    <TypeTile key={t} family={REPORT_TYPES[t].family} icon={REPORT_TYPES[t].icon} label={REPORT_TYPES[t].label} help={REPORT_TYPES[t].help} onPress={() => pickType(t)} />
  ))
  if (!showMore) {
    tiles.push(
      <TypeTile key="more" icon="menu" label="Something else" help="Dead animal, cruelty, working animal, lost or found pet" onPress={() => setShowMore(true)} />,
    )
  }

  return (
    <Page key={step} footer={footer} contentStyle={footer ? { paddingBottom: 16 } : undefined}>
      <Steps count={steps.length} idx={idx} />

      {step === 'what' && (
        <Stack>
          <T v="h2" accessibilityRole="header">
            What did you see?
          </T>
          <TypeGrid tiles={tiles} />
          <SafetyNote />
        </Stack>
      )}

      {step === 'aid' && (
        <Stack>
          <T v="h2" accessibilityRole="header">
            Bitten or scratched? Do this first
          </T>
          <FirstAidSteps />
          <T v="h4" accessibilityRole="header">
            Nearest rabies vaccine centres
          </T>
          <NearestCentres limit={3} />
        </Stack>
      )}

      {step === 'where' && (
        <Stack>
          <T v="h2" accessibilityRole="header">
            Where?
          </T>
          <LocationPicker value={where} onChange={setWhere} tall />
          {where?.label && <T v="bodySm">Near {where.label}</T>}
          <T v="caption" muted>
            The exact spot is only shared with vetted rescuers. The public map shows areas, never pins.
          </T>
        </Stack>
      )}

      {step === 'details' && meta && (
        <Stack gap={20}>
          <View>
            <T v="caption">{meta.label}</T>
            <T v="h2" accessibilityRole="header">
              A few quick details
            </T>
            <T muted>All optional. Send as soon as you like.</T>
          </View>

          <Segmented
            legend="Animal"
            value={r.species}
            onChange={(v) => set({ species: v })}
            options={Object.entries(SPECIES).map(([value, s]) => ({ value, label: s.label }))}
          />

          {r.type !== 'cruelty' && (
            <Field label="How many?">
              <Stepper value={r.count} min={1} max={200} label="animals" onChange={(v) => set({ count: v })} />
            </Field>
          )}

          {['sighting', 'injured', 'bite', 'rabies_suspect', 'litter', 'working_animal'].includes(r.type) && r.species === 'dog' && (
            <Segmented
              legend={
                <>
                  Vaccination mark (ear-notch or collar)? <TextLink to="/learn/marks">What’s that?</TextLink>
                </>
              }
              value={r.mark}
              onChange={(v) => set({ mark: v })}
              options={Object.entries(MARKS).map(([value, label]) => ({
                value,
                label,
                status: value === 'seen' ? 'found' : value === 'not_seen' ? 'injured' : undefined,
              }))}
            />
          )}

          {r.type !== 'litter' && r.type !== 'cruelty' && (
            <Segmented legend="Age" value={r.age} onChange={(v) => set({ age: v })} options={Object.entries(AGES).map(([value, label]) => ({ value, label }))} />
          )}

          {['sighting', 'bite', 'rabies_suspect'].includes(r.type) && (
            <Segmented
              legend="How was it behaving?"
              value={r.behaviour}
              onChange={(v) => set({ behaviour: v })}
              options={[
                { value: 'calm', label: 'Calm' },
                { value: 'fearful', label: 'Fearful' },
                { value: 'aggressive', label: 'Aggressive', status: 'injured' },
              ]}
            />
          )}
          {r.type === 'sighting' && r.behaviour === 'aggressive' && (
            <Alert icon="megaphone">This will be sent to the local animal team, if one is on PawMap here, to catch, vaccinate and assess the dog.</Alert>
          )}

          {['injured', 'working_animal'].includes(r.type) && (
            <Check label="It looks serious (can’t walk, bleeding heavily, very weak)" checked={r.severe} onChange={(v) => set({ severe: v })} />
          )}

          <Field label="Anything that helps someone find or recognise it" optional>
            <Textarea maxLength={600} value={r.note} onChangeText={(v) => set({ note: v })} placeholder="e.g. brown dog, limping, near the bus stop" />
          </Field>

          <View style={{ gap: 8 }}>
            <T v="label">
              Photos <T style={{ fontFamily: fonts.body, color: c.textMuted, fontSize: text.sm }}>(optional, up to 3)</T>
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {photos.map((p, i) => (
                <View key={p.uri} style={{ width: 84, height: 84, borderRadius: 14, overflow: 'hidden', borderWidth: 2, borderColor: c.outline }}>
                  <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityLabel={`Photo ${i + 1}`} />
                  <Button
                    size="sm"
                    iconOnly
                    variant="ghost"
                    icon="close"
                    accessibilityLabel="Remove photo"
                    style={{ position: 'absolute', top: 2, right: 2 }}
                    onPress={() => setPhotos((ps) => ps.filter((x) => x !== p))}
                  />
                </View>
              ))}
              {photos.length < 3 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add photo"
                  onPress={addPhoto}
                  style={({ pressed }) => ({
                    minHeight: 84,
                    minWidth: 84,
                    padding: 12,
                    gap: 8,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: border.thick,
                    borderStyle: 'dashed',
                    borderColor: pressed ? c.inputFocus : palette.teal300,
                    ...radius.sticker,
                    backgroundColor: pressed ? c.accentWash : c.surfaceSunk,
                  })}
                >
                  <Icon name="camera" size={32} color={c.iconAccent} />
                  <T style={{ fontFamily: fonts.bodyBlack, color: c.textMuted }}>Add photo</T>
                </Pressable>
              )}
            </View>
            <T v="bodySm" muted>
              Location data is removed from photos on your phone before they’re sent. Avoid faces and number plates.
            </T>
          </View>

          <Stack gap={8}>
            <Check label="Don’t show my name to anyone, even responders" checked={r.anonymous} onChange={(v) => set({ anonymous: v })} />
            {!r.anonymous && <Check label="Responders may contact me about this" checked={r.allowContact} onChange={(v) => set({ allowContact: v })} />}
          </Stack>

          {r.type === 'cruelty' && (
            <Alert icon="shield">
              This is logged as evidence with a timestamp and shared only with vetted legal and NGO partners. Stay safe: don’t confront anyone.
            </Alert>
          )}
          {r.type === 'rabies_suspect' && (
            <Alert kind="warning" icon="alert">
              Keep everyone, especially children, away from the animal. People who follow this area will get a safety alert.
            </Alert>
          )}

          {error && (
            <Alert kind="error" icon="alert">
              <AlertText kind="error">
                {error.message}
                {error.code === 'anon_disabled' && (
                  <>
                    {' '}
                    <TextLink to="/signin">Sign in</TextLink>
                  </>
                )}
              </AlertText>
            </Alert>
          )}
        </Stack>
      )}
    </Page>
  )
}
