// Native push on this phone (Expo push service → APNs / FCM).
//
// The Expo push token is saved in the same `push_subscriptions` table the web
// app uses, with endpoint = "ExponentPushToken[…]". The `dispatch` Edge
// Function sends those through Expo's push API and everything else as Web Push.
import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import * as Device from 'expo-device'
import Constants from 'expo-constants'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase, unwrap } from './supabase'

const TOKEN_KEY = 'pm-push-token'

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }),
})

export const pushSupported = () => Device.isDevice

/** 'unsupported' | 'denied' | 'on' | 'off' for this phone. */
export async function pushState() {
  if (!pushSupported()) return 'unsupported'
  const { status } = await Notifications.getPermissionsAsync()
  if (status === 'denied') return 'denied'
  const token = await AsyncStorage.getItem(TOKEN_KEY)
  return token && status === 'granted' ? 'on' : 'off'
}

/** Ask permission, get this phone's push token and save it for the signed-in person. */
export async function enablePush(userId) {
  if (!pushSupported()) throw new Error('Notifications only work on a real phone, not a simulator. You’ll still see updates in your inbox.')
  if (!userId) throw new Error('Sign in first so we know whose updates to send.')
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
  if (!projectId) throw new Error('Notifications aren’t set up in this build yet (missing EAS project id).')

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Updates',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#FF83D1',
    })
  }
  let { status } = await Notifications.getPermissionsAsync()
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status
  if (status !== 'granted') return status === 'denied' ? 'denied' : 'off'

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data
  unwrap(
    await supabase.from('push_subscriptions').upsert(
      { user_id: userId, endpoint: token, p256dh: 'expo', auth: 'expo', user_agent: `PawMap ${Platform.OS} ${Device.osVersion ?? ''}`.trim() },
      { onConflict: 'endpoint' },
    ),
  )
  await AsyncStorage.setItem(TOKEN_KEY, token)
  return 'on'
}

/** Stop push on this phone: forget it on the server. */
export async function disablePush() {
  const token = await AsyncStorage.getItem(TOKEN_KEY)
  if (!token) return 'off'
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', token)
  await AsyncStorage.removeItem(TOKEN_KEY)
  if (error) throw new Error(error.message)
  return 'off'
}

/** The in-app path a notification points at (the dispatcher sends web paths like /inbox, /r/abc). */
export const linkFromNotification = (n) => n?.request?.content?.data?.link ?? null
