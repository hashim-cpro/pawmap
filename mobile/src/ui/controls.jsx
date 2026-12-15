// Buttons, chips, cards and form controls: React Native versions of the
// design system's pm-btn, pm-chip, pm-card, pm-input, pm-check, pm-segmented.
import { forwardRef, useEffect, useRef, useState } from 'react'
import { Animated, Pressable, TextInput, View, Easing } from 'react-native'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { border, fonts, lift, palette, radius, tap, text, useTheme } from '../theme'
import { Icon, Signature, T } from './primitives'

const go = (to) => (typeof to === 'string' ? router.push(to) : router.push(to))

/** Three blobs in the band colours, hopping (`pm-loader-hop`). */
export function Hop({ dot = 12 }) {
  const { c, isNight } = useTheme()
  const anims = useRef([0, 1, 2].map(() => new Animated.Value(0))).current
  useEffect(() => {
    const loops = anims.map((a, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 120),
          Animated.timing(a, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(a, { toValue: 0, duration: 300, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
          Animated.delay(300 - i * 120),
        ]),
      ),
    )
    loops.forEach((l) => l.start())
    return () => loops.forEach((l) => l.stop())
  }, [anims])
  const cols = [c.signature[0], c.signature[2], c.signature[4]]
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: dot * 0.5, height: dot * 2.6 }} accessibilityLabel="Working">
      {anims.map((a, i) => (
        <Animated.View
          key={i}
          style={{
            width: dot,
            height: dot,
            borderRadius: dot,
            borderWidth: 2,
            borderColor: isNight ? '#000f12' : palette.teal600,
            backgroundColor: cols[i],
            transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, -dot * 1.2] }) }],
          }}
        />
      ))}
    </View>
  )
}

function buttonColours(c, variant) {
  switch (variant) {
    case 'alt':
      return { bg: c.accent2, fg: c.accentOn }
    case 'sun':
      return { bg: palette.sun300, fg: palette.ink }
    case 'pink':
      return { bg: palette.pink400, fg: palette.ink }
    case 'teal':
      return { bg: c.tertiary, fg: c.textOnTeal }
    case 'ghost':
      return { bg: c.surface, fg: c.text }
    case 'danger':
      return { bg: palette.coral400, fg: c.accentOn }
    case 'sunset':
      return { bg: 'transparent', fg: palette.ink, sunset: true }
    default:
      return { bg: c.accent, fg: c.accentOn }
  }
}

const SIZES = {
  sm: { drop: 3, minHeight: 36, px: 15, py: 5, font: text.sm, bw: border.thin, icon: 16 },
  md: { drop: 4, minHeight: tap, px: 21, py: 9, font: text.md, bw: border.thick, icon: 20 },
  lg: { drop: 6, minHeight: 56, px: 29, py: 11, font: text.lg, bw: border.thick, icon: 22 },
}

/**
 * Pressable sticker button. variant: primary (default) | sun | pink | teal |
 * ghost | danger | sunset | alt; size: sm | lg; `to` navigates.
 */
export const Button = forwardRef(function Button(
  { variant, size = 'md', block, icon, iconOnly, busy, to, onPress, disabled, children, style, accessibilityLabel, ...rest },
  ref,
) {
  const { c } = useTheme()
  const s = SIZES[size] ?? SIZES.md
  const col = buttonColours(c, variant)
  const off = disabled || busy
  const handle = (e) => {
    Haptics.selectionAsync().catch(() => {})
    if (to) go(to)
    onPress?.(e)
  }
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      accessibilityLabel={accessibilityLabel ?? (typeof children === 'string' ? children : undefined)}
      disabled={off}
      onPress={handle}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          minHeight: s.minHeight,
          paddingHorizontal: iconOnly ? 0 : s.px,
          paddingVertical: iconOnly ? 0 : s.py,
          width: iconOnly ? s.minHeight : undefined,
          height: iconOnly ? s.minHeight : undefined,
          alignSelf: block ? 'stretch' : 'flex-start',
          borderWidth: s.bw,
          borderColor: c.outline,
          borderRadius: radius.pill,
          backgroundColor: col.bg,
          overflow: col.sunset ? 'hidden' : 'visible',
          opacity: disabled ? 0.5 : 1,
        },
        !col.sunset && lift(c.outline, pressed && !off ? 0 : s.drop),
        pressed && !off && { transform: [{ translateY: s.drop }] },
        style,
      ]}
      {...rest}
    >
      {col.sunset && <Signature style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />}
      {icon && <Icon name={icon} size={iconOnly ? s.icon + 2 : s.icon} color={col.fg} />}
      {busy ? (
        <Hop dot={size === 'sm' ? 8 : 10} />
      ) : (
        !iconOnly &&
        children != null && (
          <T style={{ fontFamily: fonts.display, fontSize: s.font, lineHeight: s.font * 1.15, color: col.fg }} numberOfLines={1}>
            {children}
          </T>
        )
      )}
    </Pressable>
  )
})

/** The sunset button carries its drop on an outer wrapper (the gradient face clips). */
export function SunsetButton(props) {
  const { c } = useTheme()
  const s = SIZES[props.size ?? 'md']
  return (
    <View style={[{ borderRadius: radius.pill, alignSelf: props.block ? 'stretch' : 'flex-start' }, lift(c.outline, s.drop), props.wrapStyle]}>
      <Button {...props} variant="sunset" />
    </View>
  )
}

/** Status chip. status: urgent | sighting | litter | resolved | evidence | lost | found | injured. */
export function Chip({ status, solid, icon, children, onPress, pressed: isOn, style }) {
  const { c, isNight } = useTheme()
  const st = status ? c.status[status] : null
  let bg = st?.bg ?? c.surfaceSunk
  let fg = st?.fg ?? (isNight ? palette.teal100 : palette.teal700)
  let bc = fg
  if (solid) {
    bg = st?.solid ?? c.accent
    fg = palette.ink
    bc = palette.teal600
  }
  if (isOn) {
    bg = palette.teal600
    fg = palette.cream
    bc = palette.teal600
  }
  const body = (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: 5,
          paddingHorizontal: 12,
          paddingTop: 3,
          paddingBottom: 4,
          minHeight: onPress ? 36 : undefined,
          borderWidth: border.thin,
          borderColor: bc,
          borderRadius: radius.pill,
          backgroundColor: bg,
        },
        solid && [lift(palette.teal600, 2), { transform: [{ rotate: '-3deg' }] }],
        style,
      ]}
    >
      {icon && <Icon name={icon} size={14} color={fg} />}
      <T style={{ fontFamily: fonts.display, fontSize: text.sm, lineHeight: text.sm * 1.3, color: fg }} numberOfLines={1}>
        {children}
      </T>
    </View>
  )
  if (!onPress) return body
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(isOn) }} onPress={onPress} hitSlop={4}>
      {body}
    </Pressable>
  )
}

/** The sticker card: thick outline, slightly uneven corners, solid lift. */
export function Card({ variant, onPress, to, style, children, pad = 16, ...rest }) {
  const { c } = useTheme()
  const flat = variant === 'flat'
  const base = [
    {
      padding: pad,
      borderWidth: border.thick,
      borderColor: flat ? c.outlineSoft : c.outline,
      ...radius.stickerUneven,
      backgroundColor: variant === 'teal' ? palette.teal600 : c.surface,
      overflow: variant === 'sunset' ? 'hidden' : 'visible',
    },
    !flat && lift(c.outline, 5),
  ]
  const inner = (
    <>
      {variant === 'sunset' && <Signature style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />}
      {children}
    </>
  )
  if (onPress || to) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={(e) => {
          if (to) go(to)
          onPress?.(e)
        }}
        style={({ pressed }) => [...base, pressed && [{ transform: [{ translateY: 3 }] }, lift(c.outline, 2)], style]}
        {...rest}
      >
        {inner}
      </Pressable>
    )
  }
  return (
    <View style={[...base, style]} {...rest}>
      {inner}
    </View>
  )
}

/** Label + control + help/error text (`pm-field`). */
export function Field({ label, optional, help, error, children, style }) {
  const { c } = useTheme()
  return (
    <View style={[{ gap: 8 }, style]}>
      {label && (
        <T v="label">
          {label} {optional && <T style={{ fontFamily: fonts.body, color: c.textMuted, fontSize: text.sm }}>(optional)</T>}
        </T>
      )}
      {children}
      {(error || help) && (
        <T v="bodySm" color={error ? c.status.injured.fg : c.textMuted} style={error && { fontFamily: fonts.bodyBold }}>
          {error || help}
        </T>
      )}
    </View>
  )
}

/** Text input with the design system's focus ring. `icon` adds a leading icon. */
export const Input = forwardRef(function Input({ icon, multiline, style, inputStyle, error, pill, onFocus, onBlur, ...rest }, ref) {
  const { c } = useTheme()
  const [focus, setFocus] = useState(false)
  return (
    <View style={[{ position: 'relative' }, style]}>
      {icon && (
        <View style={{ position: 'absolute', left: pill ? 18 : 15, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 }} pointerEvents="none">
          <Icon name={icon} color={palette.teal600} />
        </View>
      )}
      <TextInput
        ref={ref}
        multiline={multiline}
        placeholderTextColor={c.textMuted + 'cc'}
        onFocus={(e) => {
          setFocus(true)
          onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocus(false)
          onBlur?.(e)
        }}
        style={[
          {
            minHeight: multiline ? 112 : 48,
            paddingHorizontal: 16,
            paddingTop: multiline ? 11 : 0,
            paddingBottom: multiline ? 11 : 0,
            paddingLeft: icon ? (pill ? 48 : 45) : 16,
            borderWidth: pill ? border.thick : border.thin,
            borderColor: error ? palette.coral700 : focus ? c.inputFocus : c.outline,
            borderRadius: pill ? radius.pill : radius.md,
            backgroundColor: c.surface,
            color: c.text,
            fontFamily: fonts.body,
            fontSize: 16,
            textAlignVertical: multiline ? 'top' : 'center',
          },
          focus ? { boxShadow: `0 0 0 4px ${c.inputRing}` } : { boxShadow: 'inset 0 3px 0 0 rgba(5,97,110,0.08)' },
          inputStyle,
        ]}
        {...rest}
      />
    </View>
  )
})

export const Textarea = forwardRef(function Textarea(props, ref) {
  return <Input ref={ref} multiline {...props} />
})

/** Checkbox (`pm-check`). */
export function Check({ label, checked, onChange, radio, disabled, children }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole={radio ? 'radio' : 'checkbox'}
      accessibilityState={{ checked: Boolean(checked), disabled }}
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {})
        onChange?.(!checked)
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: tap, opacity: disabled ? 0.5 : 1 }}
    >
      <View
        style={[
          {
            width: 24,
            height: 24,
            borderWidth: border.thin,
            borderColor: c.outline,
            borderRadius: radio ? 12 : 8,
            backgroundColor: checked ? c.accent : c.surface,
            alignItems: 'center',
            justifyContent: 'center',
          },
          lift(c.outline, 2),
        ]}
      >
        {checked && !radio && <Icon name="check" size={16} color={palette.ink} strokeWidth={3.2} />}
        {checked && radio && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette.ink }} />}
      </View>
      <View style={{ flex: 1 }}>
        {typeof label === 'string' ? <T style={{ fontFamily: fonts.bodySemi }}>{label}</T> : label}
        {children}
      </View>
    </Pressable>
  )
}

/**
 * Choose one of a few (`pm-segmented`). options: [{ value, label, status?, icon? }].
 * Two columns by default, `cols` to change.
 */
export function Segmented({ legend, value, onChange, options, cols = 2, style }) {
  const { c } = useTheme()
  return (
    <View style={[{ gap: 8 }, style]} accessibilityRole="radiogroup">
      {legend && <T v="label">{legend}</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const on = value === o.value
          const seg = o.status ? c.status[o.status]?.solid : c.accent
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {})
                onChange(o.value)
              }}
              style={[
                {
                  flexBasis: `${100 / cols - 3}%`,
                  flexGrow: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  minHeight: tap,
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderWidth: border.thin,
                  borderColor: on ? c.outline : c.outlineSoft,
                  borderRadius: radius.md,
                  backgroundColor: on ? seg : c.surface,
                },
                on && [lift(c.outline, 3), { transform: [{ translateY: -2 }, { rotate: '-1.5deg' }] }],
              ]}
            >
              {o.icon && <Icon name={o.icon} size={18} color={on ? palette.ink : c.text} />}
              <T style={{ fontFamily: fonts.display, color: on ? palette.ink : c.text, textAlign: 'center' }}>{o.label}</T>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/** Pill tabs (`pm-tabs`). items: [{ value, label }] */
export function Tabs({ items, value, onChange, style }) {
  const { c } = useTheme()
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 20 }, style]}>
      {items.map((it) => {
        const on = it.value === value
        return (
          <Pressable
            key={it.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(it.value)}
            style={{
              paddingVertical: 6,
              paddingHorizontal: 14,
              borderRadius: radius.pill,
              borderWidth: 2,
              borderColor: on ? c.outline : c.outlineSoft,
              backgroundColor: on ? c.accent : c.surface,
            }}
          >
            <T style={{ fontFamily: fonts.bodyBold, fontSize: text.sm, color: on ? c.accentOn : c.text }}>{it.label}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

/** – / count / + (`pm-stepper`). */
export function Stepper({ value, onChange, min = 1, max = 99, label }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Button
        variant="ghost"
        accessibilityLabel={`Fewer ${label ?? ''}`}
        style={{ width: tap, height: tap, paddingHorizontal: 0, paddingVertical: 0 }}
        onPress={() => onChange(Math.max(min, value - 1))}
      >
        –
      </Button>
      <T style={{ minWidth: 36, textAlign: 'center', fontFamily: fonts.displayBold, fontSize: text.xl }}>{value}</T>
      <Button variant="ghost" iconOnly icon="plus" accessibilityLabel={`More ${label ?? ''}`} onPress={() => onChange(Math.min(max, value + 1))} />
    </View>
  )
}
