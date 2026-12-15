// Brand devices: the teardrop map marker, the logo, the day/night switch and
// highlighter links.
import { useEffect, useRef } from 'react'
import { Animated, Easing, Pressable, View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { fonts, palette, useTheme } from '../theme'
import { logoSvg, markSvg } from '../theme/logos'
import { Icon, T } from './primitives'

/**
 * Teardrop pin in the logo's style (`pm-marker`).
 * family: urgent | sighting | litter | resolved | evidence | lost | found | injured | place | draft
 */
export function Marker({ family = 'sighting', icon = 'paw', size = 44, active, style }) {
  const { c } = useTheme()
  const draft = family === 'draft'
  const fill = draft ? c.surface : family === 'place' ? c.surface : c.status[family]?.solid ?? c.accent2
  const head = size * (40 / 44)
  const bob = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!draft) return
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -5, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    )
    l.start()
    return () => l.stop()
  }, [draft, bob])
  return (
    <Animated.View
      style={[
        { width: size, height: size * (56 / 44), transform: [{ translateY: bob }, { scale: active ? 1.12 : 1 }] },
        style,
      ]}
      pointerEvents="none"
    >
      {/* drop shadow */}
      <View
        style={{
          position: 'absolute',
          top: size * 0.045 + 3,
          left: size * 0.045,
          width: head,
          height: head,
          borderTopLeftRadius: head / 2,
          borderTopRightRadius: head / 2,
          borderBottomRightRadius: head / 2,
          borderBottomLeftRadius: 0,
          backgroundColor: palette.teal800,
          transform: [{ rotate: '-45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: size * 0.045,
          left: size * 0.045,
          width: head,
          height: head,
          borderWidth: 3,
          borderStyle: draft ? 'dashed' : 'solid',
          borderColor: palette.teal600,
          borderTopLeftRadius: head / 2,
          borderTopRightRadius: head / 2,
          borderBottomRightRadius: head / 2,
          borderBottomLeftRadius: 0,
          backgroundColor: fill,
          transform: [{ rotate: '-45deg' }],
        }}
      />
      <View style={{ position: 'absolute', top: size * 0.27, left: 0, right: 0, alignItems: 'center' }}>
        <Icon name={icon} size={size * 0.45} strokeWidth={2.4} color={draft ? palette.teal600 : family === 'place' ? c.text : palette.ink} />
      </View>
    </Animated.View>
  )
}

/** The full PawMap wordmark. */
export function Logo({ height = 40 }) {
  return <SvgXml xml={logoSvg} height={height} width={(height * 213) / 58} accessibilityLabel="PawMap" />
}

/** The paw-pin mark on its own. */
export function LogoMark({ size = 44 }) {
  return <SvgXml xml={markSvg} height={size} width={size} accessibilityLabel="PawMap" />
}

/** The day/night switch from the design system: a sun that becomes a crescent moon. */
export function DayNight() {
  const { isNight, toggle } = useTheme()
  const a = useRef(new Animated.Value(isNight ? 1 : 0)).current
  useEffect(() => {
    Animated.spring(a, { toValue: isNight ? 1 : 0, friction: 6, tension: 80, useNativeDriver: false }).start()
  }, [isNight, a])
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="Night map"
      accessibilityState={{ checked: isNight }}
      hitSlop={6}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
        toggle()
      }}
      style={{
        width: 72,
        height: 38,
        borderRadius: 99,
        borderWidth: 2,
        borderColor: isNight ? '#000f12' : palette.teal800,
        overflow: 'hidden',
        boxShadow: `0 3px 0 0 ${isNight ? '#000f12' : palette.teal800}`,
      }}
    >
      <LinearGradient
        colors={isNight ? [palette.teal950, palette.teal800] : ['#ffe7b8', palette.sun200]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      {/* cloud by day, stars by night */}
      {!isNight && (
        <View style={{ position: 'absolute', right: 8, top: 14, width: 22, height: 9, borderRadius: 99, backgroundColor: '#fff', boxShadow: '6px -4px 0 -1px #fff' }} />
      )}
      {isNight && (
        <>
          <Icon name="star" size={8} color={palette.aqua300} style={{ position: 'absolute', left: 10, top: 8 }} />
          <Icon name="star" size={6} color={palette.aqua300} style={{ position: 'absolute', left: 20, top: 20 }} />
        </>
      )}
      <Animated.View
        style={{
          position: 'absolute',
          top: 4,
          left: 4,
          width: 26,
          height: 26,
          borderRadius: 13,
          overflow: 'hidden',
          backgroundColor: a.interpolate({ inputRange: [0, 1], outputRange: [palette.sun400, palette.pink400] }),
          boxShadow: isNight ? '0 0 10px 2px rgba(255,131,209,0.45)' : '0 0 0 4px rgba(249,181,75,0.35), 0 0 0 8px rgba(249,181,75,0.15)',
          transform: [
            { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, 34] }) },
            { rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '320deg'] }) },
          ],
        }}
      >
        {/* the bite that turns the sun into a crescent */}
        <Animated.View
          style={{
            position: 'absolute',
            top: -4,
            left: -4,
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: palette.teal950,
            transform: [{ scale: a }],
          }}
        />
      </Animated.View>
    </Pressable>
  )
}

/** Inline link with the highlighter underline (`p > a`). */
export function TextLink({ to, onPress, children, style, caption }) {
  const { c } = useTheme()
  return (
    <T
      accessibilityRole="link"
      suppressHighlighting
      onPress={() => (to ? router.push(to) : onPress?.())}
      style={[
        {
          color: c.link,
          fontFamily: fonts.bodyBold,
          textDecorationLine: 'underline',
          textDecorationColor: c.linkMark,
          textDecorationStyle: 'solid',
        },
        caption && { fontSize: 12, letterSpacing: 0.72, textTransform: 'uppercase' },
        style,
      ]}
    >
      {children}
    </T>
  )
}
