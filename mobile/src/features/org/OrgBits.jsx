// Small pieces shared by the organisation screens. The first two mirror
// app/src/features/org/OrgBits.jsx; the rest stand in for web-only controls
// (month inputs, range sliders, file inputs, tables) on the phone.
import { useRef, useState } from 'react'
import { Alert as RNAlert, Platform, ScrollView, Text, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { Image } from 'expo-image'
import { border, fonts, lift, radius, tap, text, useTheme } from '../../theme'
import { Button, Chip, Cluster, Field, Select, T } from '../../ui'
import { CASE_STATES } from '../../lib/format'
import { addMonths, monthKey, monthName, STATE_CHIP } from './shared'

/** Vetting status of an organisation. */
export function OrgStatusChip({ status }) {
  if (status === 'verified')
    return (
      <Chip status="resolved" icon="check">
        Verified
      </Chip>
    )
  if (status === 'demo')
    return (
      <Chip status="sighting" icon="star">
        Demo
      </Chip>
    )
  if (status === 'rejected') return <Chip>Not approved</Chip>
  return (
    <Chip status="litter" icon="clock">
      Waiting for vetting
    </Chip>
  )
}

export function CaseStateChip({ state }) {
  return <Chip status={STATE_CHIP[state]}>{CASE_STATES[state] ?? state}</Chip>
}

/** Bold run inside a line of text (`<b>`): keeps the parent's colour and size. */
export function B({ children }) {
  return <Text style={{ fontFamily: fonts.bodyBlack }}>{children}</Text>
}

/** `pm-h3/h4 pm-section__title`. */
export function H({ v = 'h4', children, style }) {
  return (
    <T v={v} accessibilityRole="header" style={style}>
      {children}
    </T>
  )
}

/** `pm-quote`: the reporter's words in the handwritten face. */
export function Quote({ children }) {
  const { c } = useTheme()
  return <T style={{ fontFamily: fonts.note, fontSize: text.xl * 1.15, lineHeight: text.xl * 1.4, color: c.text }}>{children}</T>
}

export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' })

/** Monospace text (`pm-mono`). */
export function Mono({ children, style }) {
  return <T v="bodySm" style={[{ fontFamily: MONO, fontSize: text.sm }, style]}>{children}</T>
}

/** `pm-photo-grid`: two photos a row at phone width. */
export function PhotoGrid({ children }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{children}</View>
}
export function PhotoCell({ children, style }) {
  return <View style={[{ flexBasis: '46%', flexGrow: 1, gap: 6 }, style]}>{children}</View>
}

/**
 * The web's `<input type="month">`: a select of months, newest first.
 * value/min/max are 'YYYY-MM'.
 */
export function MonthSelect({ value, onChange, min, max, title, back = 60 }) {
  const top = max ?? monthKey()
  const options = []
  for (let i = 0; i < back; i++) {
    const k = addMonths(top, -i)
    if (min && k < min) break
    options.push({ value: k, label: monthName(k) })
  }
  if (value && !options.some((o) => o.value === value)) options.unshift({ value, label: monthName(value) })
  return <Select value={value} onChange={onChange} options={options} title={title} />
}

/** The web's `<input type="range" class="pm-range">`: drag the knob or use the screen reader's adjust. */
export function RangeSlider({ value, onChange, min, max, step = 1, label }) {
  const { c } = useTheme()
  const track = useRef(null)
  const geo = useRef({ x: 0, w: 1 })
  const [w, setW] = useState(0)
  const clamp = (v) => Math.max(min, Math.min(max, Math.round(v / step) * step))
  const frac = (value - min) / (max - min)
  const fromPage = (pageX) => clamp(min + ((pageX - geo.current.x) / geo.current.w) * (max - min))
  const measure = () =>
    track.current?.measure((_x, _y, width, _h, pageX) => {
      geo.current = { x: pageX, w: Math.max(1, width) }
    })
  const knob = 28
  return (
    <View
      ref={track}
      onLayout={(e) => {
        setW(e.nativeEvent.layout.width)
        measure()
      }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(clamp(value + (e.nativeEvent.actionName === 'increment' ? step * 10 : -step * 10)))}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        measure()
        onChange(fromPage(e.nativeEvent.pageX))
      }}
      onResponderMove={(e) => onChange(fromPage(e.nativeEvent.pageX))}
      style={{ height: tap, justifyContent: 'center' }}
    >
      <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: c.surfaceSunk, borderWidth: 1, borderColor: c.outlineSoft }}>
        <View style={{ width: `${frac * 100}%`, height: '100%', borderRadius: radius.pill, backgroundColor: c.accentStrong }} />
      </View>
      <View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: Math.max(0, frac * w - knob / 2),
            width: knob,
            height: knob,
            borderRadius: knob / 2,
            borderWidth: border.thin,
            borderColor: c.outline,
            backgroundColor: c.accent,
          },
          lift(c.outline, 2),
        ]}
      />
    </View>
  )
}

/**
 * The web's optional photo `<input type="file">` inside a Field. The photo is
 * an image-picker asset; `uploadPhoto()` in shared.js strips and uploads it.
 */
export function PhotoField({ file, onChange, label = 'Photo' }) {
  const { c } = useTheme()
  const pick = async (camera) => {
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync()
        if (!perm.granted) {
          RNAlert.alert('Camera is switched off', 'Allow PawMap to use the camera in your phone’s settings, or choose a photo instead.')
          return
        }
      }
      const opts = { mediaTypes: ['images'], quality: 1, exif: false }
      const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
      if (!res.canceled && res.assets?.[0]) onChange(res.assets[0])
    } catch (e) {
      RNAlert.alert('Couldn’t add the photo', e.message)
    }
  }
  return (
    <Field label={label} optional help={file ? file.fileName || 'Photo added' : 'Location data is removed before upload.'}>
      {file ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image
            source={{ uri: file.uri }}
            style={{ width: 84, height: 84, borderRadius: 14, borderWidth: 2, borderColor: c.outline }}
            contentFit="cover"
            accessibilityLabel="Chosen photo"
          />
          <Button size="sm" variant="ghost" icon="close" onPress={() => onChange(null)}>
            Remove
          </Button>
        </View>
      ) : (
        <Cluster gap={8}>
          <Button size="sm" variant="ghost" icon="camera" onPress={() => pick(true)}>
            Take a photo
          </Button>
          <Button size="sm" variant="ghost" icon="plus" onPress={() => pick(false)}>
            Choose a photo
          </Button>
        </Cluster>
      )}
    </Field>
  )
}

/**
 * `pm-table` in a `pm-table-wrap`: scrolls sideways when the columns don't fit.
 * cols: [{ label, width, mono }]; rows: arrays of cell values (strings or nodes).
 */
export function Table({ cols, rows }) {
  const { c } = useTheme()
  const cell = { paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderColor: c.outlineSoft }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator bounces={false}>
      <View style={{ minWidth: '100%' }}>
        <View style={{ flexDirection: 'row' }}>
          {cols.map((col) => (
            <View key={col.label} style={[cell, { width: col.width ?? 120, flexGrow: col.grow ? 1 : 0 }]}>
              <T style={{ fontFamily: fonts.bodyBlack, fontSize: text.xs, letterSpacing: text.xs * 0.04, textTransform: 'uppercase', color: c.textMuted }}>
                {col.label}
              </T>
            </View>
          ))}
        </View>
        {rows.map((row, i) => (
          <View key={i} style={{ flexDirection: 'row' }}>
            {row.map((v, j) => (
              <View key={j} style={[cell, { width: cols[j].width ?? 120, flexGrow: cols[j].grow ? 1 : 0 }]}>
                {typeof v === 'string' || typeof v === 'number' ? (
                  <T v="bodySm" style={cols[j].mono ? { fontFamily: MONO } : undefined}>
                    {v}
                  </T>
                ) : (
                  v
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  )
}
