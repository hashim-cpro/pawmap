// Low-level building blocks: text styles, icons, the sunset gradient and the
// sticker drop. Everything else in src/ui is built from these.
import { Text as RNText, View, StyleSheet } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { LinearGradient } from 'expo-linear-gradient'
import MaskedView from '@react-native-masked-view/masked-view'
import { fonts, text, leading, useTheme } from '../theme'
import ICONS from '../theme/icons'

/** Text variants that mirror the web's typography classes. */
const VARIANTS = {
  display: { fontFamily: fonts.displayBold, fontSize: text['4xl'], lineHeight: text['4xl'] },
  h1: { fontFamily: fonts.display, fontSize: text['3xl'], lineHeight: text['3xl'] * leading.tight },
  h2: { fontFamily: fonts.display, fontSize: text['2xl'], lineHeight: text['2xl'] * leading.tight },
  h3: { fontFamily: fonts.display, fontSize: text.xl, lineHeight: text.xl * leading.snug },
  h4: { fontFamily: fonts.display, fontSize: text.lg, lineHeight: text.lg * leading.snug },
  body: { fontFamily: fonts.body, fontSize: text.md, lineHeight: text.md * leading.body },
  bodyLg: { fontFamily: fonts.body, fontSize: text.lg, lineHeight: text.lg * leading.body },
  bodySm: { fontFamily: fonts.body, fontSize: text.sm, lineHeight: text.sm * leading.body },
  caption: {
    fontFamily: fonts.bodyBold,
    fontSize: text.xs,
    lineHeight: text.xs * 1.5,
    letterSpacing: text.xs * 0.06,
    textTransform: 'uppercase',
  },
  label: { fontFamily: fonts.display, fontSize: text.sm, lineHeight: text.sm * 1.3 },
  note: { fontFamily: fonts.note, fontSize: text.lg * 1.2, lineHeight: text.lg * 1.2 * 1.1, fontWeight: '600' },
}

/**
 * `<T v="h2">`, `<T muted>`, `<T bold>`. Defaults to body text in the theme's
 * text colour; captions default to muted like the web.
 */
export function T({ v = 'body', muted, bold, color, center, style, children, ...rest }) {
  const { c } = useTheme()
  const base = VARIANTS[v] ?? VARIANTS.body
  const col = color ?? (muted || v === 'caption' ? c.textMuted : v === 'note' ? c.accent2Strong : c.text)
  return (
    <RNText
      style={[
        base,
        { color: col },
        bold && { fontFamily: v.startsWith('h') || v === 'display' ? fonts.displayBold : fonts.bodyBlack },
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    >
      {children}
    </RNText>
  )
}

/** Line icon from the design system's sprite, stroke = colour. */
export function Icon({ name, size = 20, color, strokeWidth = 2, style }) {
  const { c } = useTheme()
  const icon = ICONS[name] ?? ICONS.paw
  const col = color ?? c.text
  const body = icon.body.replace(/currentColor/g, col)
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.viewBox}" fill="none" stroke="${col}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
  return <SvgXml xml={xml} width={size} height={size} style={style} />
}

/** Hard-stop gradient stops: each band is a solid block, never a blend. */
function hardStops(colors, stops) {
  const outColors = []
  const outLocs = []
  colors.forEach((col, i) => {
    outColors.push(col, col)
    outLocs.push(stops[i], stops[i + 1])
  })
  return { colors: outColors, locations: outLocs }
}

/**
 * The signature banded fill: "sunset" by day, "dusk" by night.
 * `horizontal` lays the bands sideways (progress bars, wide strips).
 */
export function Signature({ horizontal, style, children, ...rest }) {
  const { c } = useTheme()
  const g = horizontal ? hardStops(c.signatureX, c.signatureXStops) : hardStops(c.signature, c.signatureStops)
  return (
    <LinearGradient
      colors={g.colors}
      locations={g.locations}
      start={horizontal ? { x: 0, y: 0 } : { x: 0, y: 0 }}
      end={horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 }}
      style={style}
      {...rest}
    >
      {children}
    </LinearGradient>
  )
}

/** Big display text painted with the sunset bands (`pm-sunset-text`). */
export function SunsetText({ v = 'h1', style, children }) {
  return (
    <MaskedView maskElement={<T v={v} style={[style, { color: '#000' }]}>{children}</T>}>
      <Signature>
        <T v={v} style={[style, { opacity: 0 }]}>
          {children}
        </T>
      </Signature>
    </MaskedView>
  )
}

export const hairline = StyleSheet.hairlineWidth

/** A vertical stack with a gap (`pm-stack`). */
export function Stack({ gap = 16, style, children, ...rest }) {
  return (
    <View style={[{ gap }, style]} {...rest}>
      {children}
    </View>
  )
}

/** A wrapping row with a gap (`pm-cluster`). */
export function Cluster({ gap = 12, align = 'center', justify, style, children, ...rest }) {
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: align, justifyContent: justify, gap }, style]} {...rest}>
      {children}
    </View>
  )
}
