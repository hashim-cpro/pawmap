// The app frame, a copy of app/src/app/Layout.jsx: teal top bar (mark,
// inbox, day/night), the offline bar, and the thumb-zone tab bar.
import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router, usePathname } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQuery } from '@tanstack/react-query'
import NetInfo from '@react-native-community/netinfo'
import * as Haptics from 'expo-haptics'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { onOutboxChange, pendingCount } from '../../lib/outbox'
import { border, fonts, navH, palette, radius, text, useTheme } from '../../theme'
import { DayNight, Icon, LogoMark, T } from '../../ui'

export function useUnread(user) {
  return useQuery({
    queryKey: ['unread', user?.id],
    enabled: Boolean(user),
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
      return count ?? 0
    },
  })
}

function useOnline() {
  const [online, setOnline] = useState(true)
  const [pending, setPending] = useState(0)
  useEffect(() => {
    const offNet = NetInfo.addEventListener((s) => setOnline(s.isConnected !== false))
    const refresh = () => pendingCount().then(setPending)
    refresh()
    const off = onOutboxChange(refresh)
    return () => {
      offNet()
      off()
    }
  }, [])
  return { online, pending }
}

function Badge({ n, style }) {
  const { c } = useTheme()
  if (!n) return null
  return (
    <View
      style={[
        {
          position: 'absolute',
          top: 2,
          right: 2,
          minWidth: 18,
          height: 18,
          paddingHorizontal: 4,
          borderRadius: 99,
          backgroundColor: c.accent2,
          borderWidth: 2,
          borderColor: c.outline,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <T style={{ fontFamily: fonts.bodyBlack, fontSize: 11, lineHeight: 13, color: palette.ink }}>{n > 9 ? '9+' : n}</T>
    </View>
  )
}

export function TopNav() {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const { user } = useAuth()
  const unread = useUnread(user).data ?? 0
  return (
    <View
      style={{
        paddingTop: insets.top,
        backgroundColor: c.navBg,
        borderBottomWidth: border.thick,
        borderBottomColor: c.navEdge,
        zIndex: 1100,
      }}
    >
      <View style={{ height: navH, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
        <Pressable accessibilityRole="link" accessibilityLabel="PawMap home" onPress={() => router.navigate('/')} style={{ paddingVertical: 8 }} hitSlop={8}>
          <LogoMark size={44} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {user && (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Updates${unread ? `, ${unread} new` : ''}`}
            onPress={() => router.navigate('/inbox')}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }}
          >
            <Icon name="chat" size={22} color={palette.cream} />
            <Badge n={unread} />
          </Pressable>
        )}
        <DayNight />
      </View>
    </View>
  )
}

export function OfflineBar() {
  const { c } = useTheme()
  const { online, pending } = useOnline()
  if (online && pending === 0) return null
  return (
    <View
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 6,
        paddingHorizontal: 16,
        backgroundColor: c.accentSoft,
        borderBottomWidth: 2,
        borderBottomColor: c.outline,
      }}
    >
      <Icon name="clock" size={16} />
      <T style={{ fontSize: text.sm, fontFamily: fonts.bodyBold, flexShrink: 1 }}>
        {!online
          ? `You're offline. ${pending ? `${pending} saved on your phone, ` : ''}they'll send when you're back online.`
          : `Sending ${pending} saved item${pending > 1 ? 's' : ''}…`}
      </T>
    </View>
  )
}

export function TabBar() {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const pathname = usePathname()
  const { user, orgs } = useAuth()
  const unread = useUnread(user).data ?? 0
  const team = orgs.length > 0
  const tabs = [
    { to: '/map', icon: 'map', label: 'Map' },
    { to: '/report', icon: 'plus', label: 'Report' },
    { to: '/bitten', icon: 'alert', label: 'Bitten?' },
    team ? { to: '/org', icon: 'users', label: 'Team' } : { to: '/places', icon: 'hospital', label: 'Clinics' },
    { to: '/me', icon: 'user', label: 'Me', badge: unread },
  ]
  return (
    <View
      style={{
        flexDirection: 'row',
        paddingHorizontal: 8,
        paddingTop: 8,
        paddingBottom: Math.max(8, insets.bottom),
        backgroundColor: c.navBg,
        borderTopWidth: border.thick,
        borderTopColor: c.navEdge,
        zIndex: 1100,
      }}
      accessibilityRole="tablist"
    >
      {tabs.map((t) => {
        const on = pathname === t.to || pathname.startsWith(`${t.to}/`)
        const fg = on ? c.accentOn : palette.teal100
        return (
          <Pressable
            key={t.to}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.badge ? `${t.label}, ${t.badge} new` : t.label}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {})
              router.navigate(t.to)
            }}
            style={{
              flex: 1,
              alignItems: 'center',
              gap: 2,
              minHeight: 52,
              paddingVertical: 6,
              paddingHorizontal: 4,
              borderRadius: radius.md,
              backgroundColor: on ? c.accent : 'transparent',
            }}
          >
            <Icon name={t.icon} size={24} color={fg} />
            <T style={{ fontFamily: fonts.displayMedium, fontSize: text.xs, lineHeight: text.xs * 1.3, color: fg }}>{t.label}</T>
            <Badge n={t.badge} style={{ top: 0, right: '50%', marginRight: -26 }} />
          </Pressable>
        )
      })}
    </View>
  )
}
