// Sheets, alerts, empty states, loaders, meters, photos, page frame and toasts.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { border, fonts, lift, palette, radius, text, useTheme, float } from '../theme'
import { signedUrl } from '../lib/supabase'
import { Icon, Signature, T } from './primitives'
import { Button, Card } from './controls'

/** Bottom sheet (`pm-sheet`): grab handle, title, scrolling body, sticky footer. */
export function Sheet({ open, onClose, title, children, footer }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <Modal visible={Boolean(open)} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.backdrop }} />
        <View
          style={{
            maxHeight: '92%',
            borderWidth: border.thick,
            borderBottomWidth: 0,
            borderColor: c.outline,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: c.surface,
            boxShadow: '0 -10px 40px -10px rgba(1,28,33,0.4)',
          }}
        >
          <View style={{ alignSelf: 'center', width: 44, height: 5, marginTop: 10, borderRadius: 99, backgroundColor: palette.teal200 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 }}>
            <T v="h3" style={{ flex: 1 }} accessibilityRole="header">
              {title}
            </T>
            <Button variant="ghost" size="sm" iconOnly icon="close" accessibilityLabel="Close" onPress={onClose} />
          </View>
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: footer ? 20 : 20 + insets.bottom, gap: 16 }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer && (
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 12,
                paddingHorizontal: 20,
                paddingTop: 16,
                paddingBottom: Math.max(16, insets.bottom),
                borderTopWidth: border.thin,
                borderStyle: 'dashed',
                borderColor: c.outlineSoft,
              }}
            >
              {footer}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

/** A select that opens a sheet of options. options: [{ value, label }] */
export function Select({ value, onChange, options, placeholder = 'Choose…', title, disabled }) {
  const { c } = useTheme()
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title ?? placeholder}
        accessibilityValue={{ text: current?.label }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          borderWidth: border.thin,
          borderColor: c.outline,
          borderRadius: radius.md,
          backgroundColor: c.surface,
          boxShadow: 'inset 0 3px 0 0 rgba(5,97,110,0.08)',
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <T style={{ flex: 1, color: current ? c.text : c.textMuted }} numberOfLines={1}>
          {current?.label ?? placeholder}
        </T>
        <Icon name="arrow" size={18} color={palette.teal600} strokeWidth={2.6} style={{ transform: [{ rotate: '90deg' }] }} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={title ?? placeholder}>
        <View style={{ gap: 6 }}>
          {options.map((o) => {
            const on = o.value === value
            return (
              <Pressable
                key={String(o.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {})
                  onChange(o.value)
                  setOpen(false)
                }}
                style={{
                  minHeight: 48,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingHorizontal: 14,
                  borderRadius: radius.md,
                  backgroundColor: on ? c.accentSoft : 'transparent',
                }}
              >
                <T style={{ flex: 1, fontFamily: on ? fonts.bodyBold : fonts.body }}>{o.label}</T>
                {on && <Icon name="check" color={c.text} />}
              </Pressable>
            )
          })}
        </View>
      </Sheet>
    </>
  )
}

/** Inline message (`pm-alert`). kind: success | warning | error */
export function Alert({ kind, icon = 'paw', children, style }) {
  const { c } = useTheme()
  const st = kind === 'success' ? c.status.found : kind === 'warning' ? c.status.sighting : kind === 'error' ? c.status.injured : null
  const fg = st?.fg ?? c.alertText
  return (
    <View
      accessibilityRole={kind === 'error' ? 'alert' : undefined}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: 12,
          paddingVertical: 12,
          paddingHorizontal: 16,
          borderWidth: border.thin,
          borderColor: fg,
          borderRadius: radius.md,
          backgroundColor: st?.bg ?? c.surfaceSunk,
        },
        style,
      ]}
    >
      <Icon name={icon} color={fg} style={{ marginTop: 3 }} />
      <View style={{ flex: 1, gap: 8 }}>
        {typeof children === 'string' ? <T style={{ color: fg, fontFamily: fonts.bodySemi }}>{children}</T> : children}
      </View>
    </View>
  )
}

/** Text inside an Alert, coloured to match it. */
export function AlertText({ kind, children, style }) {
  const { c } = useTheme()
  const st = kind === 'success' ? c.status.found : kind === 'warning' ? c.status.sighting : kind === 'error' ? c.status.injured : null
  return <T style={[{ color: st?.fg ?? c.alertText, fontFamily: fonts.bodySemi }, style]}>{children}</T>
}

/** Sleepy "z z z" beside the empty-state art. */
function Zzz({ color }) {
  const a = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const l = Animated.loop(Animated.timing(a, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }))
    l.start()
    return () => l.stop()
  }, [a])
  return (
    <View style={{ position: 'absolute', right: -18, top: -10 }} pointerEvents="none">
      {[0, 1, 2].map((i) => (
        <Animated.Text
          key={i}
          style={{
            position: 'absolute',
            left: i * 8,
            top: -i * 10,
            fontFamily: fonts.displayBold,
            fontSize: 12 + i * 3,
            color,
            opacity: a.interpolate({ inputRange: [0, (i + 1) / 4, 1], outputRange: [0, 1, 0] }),
          }}
        >
          z
        </Animated.Text>
      ))}
    </View>
  )
}

/** Empty state (`pm-empty`): blob art in the signature bands, title, body, note, action. */
export function Empty({ title, children, note, action, icon = 'paw', sleepy = true }) {
  const { c } = useTheme()
  return (
    <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 40, paddingHorizontal: 16 }}>
      <View>
        <View style={[{ width: 96, height: 96, borderRadius: 48, ...radius.blob(96) }, lift(c.outline, 5)]}>
          <Signature style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, ...radius.blob(96) }} />
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, ...radius.blob(96), borderWidth: border.thick, borderColor: c.outline, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={44} color={palette.teal600} strokeWidth={2.2} />
          </View>
        </View>
        {sleepy && <Zzz color={c.textMuted} />}
      </View>
      <T v="h3" center>
        {title}
      </T>
      {children && (
        <T muted center style={{ maxWidth: 320 }}>
          {children}
        </T>
      )}
      {note && <T v="note">{note}</T>}
      {action && <View style={{ alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>{action}</View>}
    </Card>
  )
}

/** Four paws hopping in a diagonal (`pm-loader-paws`). */
export function Loading({ label = 'Loading', size = 64, inline }) {
  const { c } = useTheme()
  const anims = useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current
  useEffect(() => {
    const l = Animated.loop(
      Animated.stagger(
        200,
        anims.map((a) =>
          Animated.sequence([
            Animated.timing(a, { toValue: 1, duration: 300, useNativeDriver: true }),
            Animated.timing(a, { toValue: 0.25, duration: 700, useNativeDriver: true }),
          ]),
        ),
      ),
    )
    l.start()
    return () => l.stop()
  }, [anims])
  const spots = [
    { left: 0.04, bottom: 0.04, rot: '40deg' },
    { left: 0.34, bottom: 0.14, rot: '50deg' },
    { left: 0.28, bottom: 0.44, rot: '40deg' },
    { left: 0.62, bottom: 0.56, rot: '50deg' },
  ]
  const art = (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityLabel={label}>
      {spots.map((s, i) => (
        <Animated.View
          key={i}
          style={{ position: 'absolute', left: s.left * size, bottom: s.bottom * size, opacity: anims[i], transform: [{ rotate: s.rot }] }}
        >
          <Icon name="paw" size={size * 0.34} color={i % 2 ? c.accent2 : c.accent} strokeWidth={2.4} />
        </Animated.View>
      ))}
    </View>
  )
  if (inline) return art
  return <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 48 }}>{art}</View>
}

function Shimmer({ style }) {
  const { c } = useTheme()
  const a = useRef(new Animated.Value(0.6)).current
  useEffect(() => {
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0.6, duration: 700, useNativeDriver: true }),
      ]),
    )
    l.start()
    return () => l.stop()
  }, [a])
  return <Animated.View style={[{ borderRadius: radius.sm, backgroundColor: c.surfaceSunk, opacity: a }, style]} />
}

export function Skeleton({ lines = 3 }) {
  return (
    <Card style={{ gap: 16 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Shimmer style={{ height: 24, width: '55%' }} />
      {Array.from({ length: lines }, (_, i) => (
        <Shimmer key={i} style={{ height: 14, width: i === lines - 1 ? '70%' : '100%' }} />
      ))}
    </Card>
  )
}

export function ErrorBox({ error, retry }) {
  if (!error) return null
  return (
    <Alert kind="error" icon="alert">
      <AlertText kind="error">{error.message || String(error)}</AlertText>
      {retry && (
        <Button size="sm" variant="ghost" onPress={retry}>
          Try again
        </Button>
      )}
    </Alert>
  )
}

/** Sunset-band progress bar (`pm-progress`), 0–100. */
export function Progress({ value = 0, height = 14, children }) {
  const { c } = useTheme()
  const [w, setW] = useState(0)
  const v = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height, borderWidth: border.thin, borderColor: c.outline, borderRadius: radius.pill, backgroundColor: c.surfaceSunk }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }}
    >
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${v}%`, overflow: 'hidden', borderRadius: radius.pill }}>
        {/* Full-width bands, clipped, so each band always lands at the same spot. */}
        <Signature horizontal style={{ width: Math.max(w - border.thin * 2, 0), height: '100%' }} />
      </View>
      {children}
    </View>
  )
}

/** The Safe Streets meter: sunset bands with a marker at the target. */
export function Meter({ label, value, target, caption }) {
  const { c } = useTheme()
  const v = value == null ? null : Math.max(0, Math.min(100, Number(value)))
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <T style={{ fontFamily: fonts.bodyBold, flex: 1 }}>{label}</T>
        <T style={{ fontFamily: fonts.display }}>{v == null ? 'Not measured' : `${Math.round(v)}%`}</T>
      </View>
      <Progress value={v ?? 0}>
        {target != null && (
          <View
            style={{ position: 'absolute', top: -5, bottom: -5, width: 3, marginLeft: -1.5, left: `${target}%`, backgroundColor: c.outline, borderRadius: 2 }}
            accessibilityLabel={`Target ${target}%`}
          />
        )}
      </Progress>
      {caption && <T v="bodySm" muted>{caption}</T>}
    </View>
  )
}

export function Stat({ value, label, icon, style }) {
  const { c } = useTheme()
  return (
    <View
      style={[
        {
          flexGrow: 1,
          flexBasis: 120,
          gap: 2,
          paddingVertical: 12,
          paddingHorizontal: 16,
          borderWidth: border.thin,
          borderColor: c.outlineSoft,
          borderRadius: radius.md,
          backgroundColor: c.surface,
        },
        style,
      ]}
    >
      {icon && <Icon name={icon} color={c.accentStrong} />}
      <T style={{ fontFamily: fonts.displayBold, fontSize: text['2xl'], lineHeight: text['2xl'] * 1.1 }}>{value ?? '—'}</T>
      <T v="bodySm" muted>
        {label}
      </T>
    </View>
  )
}

export function Stats({ children }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{children}</View>
}

/** Private photo, blurred until tapped when it may be distressing. */
export function Photo({ path, uri, graphic, hideGraphic = true, onReveal, style, alt = 'Report photo' }) {
  const { c } = useTheme()
  const [url, setUrl] = useState(uri ?? null)
  const [shown, setShown] = useState(!graphic || !hideGraphic)
  useEffect(() => {
    if (uri) return
    let live = true
    signedUrl(path).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [path, uri])
  const frame = [{ aspectRatio: 4 / 3, borderRadius: radius.md, borderWidth: 2, borderColor: c.outline, overflow: 'hidden', backgroundColor: c.surfaceSunk }, style]
  if (!url) return <Shimmer style={frame} />
  return (
    <View style={frame}>
      <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} contentFit="cover" blurRadius={shown ? 0 : 40} accessibilityLabel={alt} />
      {!shown && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setShown(true)
            onReveal?.()
          }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16, backgroundColor: 'rgba(1,28,33,0.35)' }}
        >
          <Icon name="eye-off" color={palette.cream} />
          <T center style={{ color: palette.cream, fontFamily: fonts.bodyBold, fontSize: text.sm }}>
            This photo may be upsetting. Tap to show.
          </T>
        </Pressable>
      )}
    </View>
  )
}

export function PageHeader({ eyebrow, title, children, actions }) {
  return (
    <View style={{ gap: 16, marginBottom: 24 }}>
      <View style={{ gap: 8 }}>
        {eyebrow && <T v="caption">{eyebrow}</T>}
        <T v="h2" accessibilityRole="header">
          {title}
        </T>
        {children != null && (typeof children === 'string' ? <T muted>{children}</T> : children)}
      </View>
      {actions && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{actions}</View>}
    </View>
  )
}

/**
 * Scrolling page frame (`pm-page pm-container`): cream background, gutter,
 * room at the bottom. `onRefresh` adds pull-to-refresh.
 */
export function Page({ children, refreshing, onRefresh, style, contentStyle, scroll = true, footer }) {
  const { c } = useTheme()
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, style]}>{children}</View>
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={[{ flex: 1 }, style]}
        contentContainerStyle={[{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 48 }, contentStyle]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={c.outline} /> : undefined}
      >
        {children}
      </ScrollView>
      {footer}
    </View>
  )
}

/** `pm-section`: spacing between page sections, with an optional title. */
export function Section({ title, caption, children, style, first }) {
  return (
    <View style={[{ marginTop: first ? 0 : 40, gap: 16 }, style]}>
      {(title || caption) && (
        <View style={{ gap: 4 }}>
          {caption && <T v="caption">{caption}</T>}
          {title && (
            <T v="h3" accessibilityRole="header">
              {title}
            </T>
          )}
        </View>
      )}
      {children}
    </View>
  )
}

/** List row (`pm-row`): icon, title, meta, trailing content. */
export function Row({ icon, iconBg, title, meta, right, unread, onPress, to, children, style }) {
  const { c } = useTheme()
  const content = (
    <>
      {icon && (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: iconBg ?? c.accentSoft,
            borderWidth: 2,
            borderColor: c.outline,
          }}
        >
          <Icon name={icon} color={c.text} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {title != null && (typeof title === 'string' ? <T style={{ fontFamily: fonts.bodyBlack }}>{title}</T> : title)}
        {meta != null && (typeof meta === 'string' ? <T v="bodySm" muted>{meta}</T> : meta)}
        {children}
      </View>
      {right}
    </>
  )
  const base = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: border.thin,
    borderColor: unread ? c.outline : c.outlineSoft,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  }
  if (onPress || to) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => (to ? router.push(to) : onPress())}
        style={({ pressed }) => [base, unread && lift(c.outline, 3), pressed && { borderColor: c.outline, backgroundColor: c.accentWash }, style]}
      >
        {content}
      </Pressable>
    )
  }
  return <View style={[base, unread && lift(c.outline, 3), style]}>{content}</View>
}

/** Key / value pairs (`pm-kv`). items: [[key, value]] */
export function KV({ items }) {
  return (
    <View style={{ gap: 4 }}>
      {items.filter(Boolean).map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', gap: 16 }}>
          <T v="bodySm" muted style={{ minWidth: 110 }}>
            {k}
          </T>
          <T v="bodySm" style={{ flex: 1, fontFamily: fonts.bodyBold }}>
            {v ?? '—'}
          </T>
        </View>
      ))}
    </View>
  )
}

/** Avatar in the logo's blob shape. */
export function Avatar({ name, size = 44 }) {
  const { c } = useTheme()
  const initials = (name || '?')
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <View style={{ width: size, height: size, ...radius.blob(size), borderWidth: 2, borderColor: c.outline, backgroundColor: palette.sun300, alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ fontFamily: fonts.displayBold, color: palette.ink, fontSize: size * 0.36 }}>{initials}</T>
    </View>
  )
}

/** The "or" divider with dashed lines either side. */
export function Or({ label = 'or' }) {
  const { c } = useTheme()
  const line = { flex: 1, borderTopWidth: border.thin, borderStyle: 'dashed', borderColor: c.outlineSoft }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={line} />
      <T v="bodySm" muted style={{ fontFamily: fonts.bodyBold }}>
        {label}
      </T>
      <View style={line} />
    </View>
  )
}

// ---- Toasts -----------------------------------------------------------------

const ToastContext = createContext({ toast: () => {}, celebrate: () => {} })
let externalToast = () => {}

/** Teal pill toast at the top (`pm-toast`). `celebrate` adds a success buzz. */
export function ToastProvider({ children }) {
  const insets = useSafeAreaInsets()
  const { c } = useTheme()
  const [msg, setMsg] = useState(null)
  const anim = useRef(new Animated.Value(0)).current
  const timer = useRef(null)

  const show = useCallback(
    (m, kind) => {
      clearTimeout(timer.current)
      setMsg({ m, kind })
      if (kind === 'celebrate') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      anim.setValue(0)
      Animated.spring(anim, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start()
      timer.current = setTimeout(() => {
        Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMsg(null))
      }, 3200)
    },
    [anim],
  )
  const value = useRef({ toast: (m) => show(m, 'toast'), celebrate: (m) => show(m, 'celebrate') }).current
  externalToast = value

  return (
    <ToastContext.Provider value={value}>
      {children}
      {msg && (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            {
              position: 'absolute',
              top: insets.top + 64 + 12,
              alignSelf: 'center',
              maxWidth: '92%',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingVertical: 12,
              paddingHorizontal: 20,
              borderWidth: border.thick,
              borderColor: c.outline,
              borderRadius: radius.pill,
              backgroundColor: palette.teal600,
              zIndex: 1300,
              opacity: anim,
              transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }, { rotate: anim.interpolate({ inputRange: [0, 1], outputRange: ['-2deg', '0deg'] }) }],
            },
            float(c.outline),
          ]}
        >
          <Icon name={msg.kind === 'celebrate' ? 'spark' : 'paw'} color={palette.sun300} />
          <T style={{ color: palette.cream, fontFamily: fonts.displayMedium, flexShrink: 1 }}>{msg.m}</T>
        </Animated.View>
      )}
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)

/** Same API as the web's `motion` helper, for code outside React. */
export const motion = {
  toast: (m) => externalToast.toast?.(m),
  celebrate: (m) => externalToast.celebrate?.(m),
}
