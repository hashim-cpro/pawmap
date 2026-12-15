import { useEffect } from 'react'
import { View } from 'react-native'
import { Stack, router } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import * as Linking from 'expo-linking'
import * as Notifications from 'expo-notifications'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from '@tanstack/react-query'
import NetInfo from '@react-native-community/netinfo'
import { AppState } from 'react-native'
import { useFonts } from 'expo-font'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka'
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito'
import { ThemeProvider, useTheme } from '../theme'
import { AuthProvider, completeAuthFromUrl } from '../lib/auth'
import { positionReady } from '../lib/geo'
import { flush } from '../lib/outbox'
import { linkFromNotification } from '../lib/push'
import { ToastProvider, motion } from '../ui'
import { OfflineBar, TabBar, TopNav } from '../features/shell/Chrome'

SplashScreen.preventAutoHideAsync().catch(() => {})

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
  },
})

// React Query: treat app foreground as "window focus" and follow the network.
onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false)))
AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'))

/** Email sign-in links, receipt links and notification taps. */
function useIncomingLinks() {
  useEffect(() => {
    const handle = async (url) => {
      if (!url) return
      // Invite links (…/?invite=<uuid>) remember who invited this person, like the web's main.jsx.
      const invite = Linking.parse(url).queryParams?.invite
      if (typeof invite === 'string' && /^[0-9a-f-]{36}$/i.test(invite)) AsyncStorage.setItem('pm-invite', invite).catch(() => {})
      try {
        if (await completeAuthFromUrl(url)) {
          motion.celebrate('You’re signed in')
          router.replace('/me')
        }
      } catch (e) {
        motion.toast(e.message)
      }
    }
    Linking.getInitialURL().then(handle)
    const sub = Linking.addEventListener('url', ({ url }) => handle(url))
    const tap = Notifications.addNotificationResponseReceivedListener((r) => {
      const link = linkFromNotification(r.notification)
      if (link) router.push(link)
    })
    return () => {
      sub.remove()
      tap.remove()
    }
  }, [])
}

function Frame() {
  const { c } = useTheme()
  useIncomingLinks()
  useEffect(() => {
    flush()
  }, [])
  return (
    <View style={{ flex: 1, backgroundColor: c.navBg }}>
      <StatusBar style="light" />
      <TopNav />
      <OfflineBar />
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: c.bg },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="index" options={{ animation: 'fade' }} />
          <Stack.Screen name="map" options={{ animation: 'fade' }} />
          <Stack.Screen name="report/index" options={{ animation: 'fade' }} />
          <Stack.Screen name="bitten" options={{ animation: 'fade' }} />
          <Stack.Screen name="places/index" options={{ animation: 'fade' }} />
          <Stack.Screen name="org/index" options={{ animation: 'fade' }} />
          <Stack.Screen name="me/index" options={{ animation: 'fade' }} />
          <Stack.Screen name="auth/callback" options={{ animation: 'none' }} />
        </Stack>
      </View>
      <TabBar />
    </View>
  )
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Fredoka_500Medium,
    Fredoka_600SemiBold,
    Fredoka_700Bold,
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Caveat: require('../../assets/fonts/Caveat.ttf'),
  })
  useEffect(() => {
    if (loaded) positionReady.finally(() => SplashScreen.hideAsync().catch(() => {}))
  }, [loaded])
  if (!loaded) return null
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <ToastProvider>
                <Frame />
              </ToastProvider>
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
