import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Platform } from 'react-native'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import * as AppleAuthentication from 'expo-apple-authentication'
import * as Crypto from 'expo-crypto'
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase } from './supabase'
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from './config'

const AuthContext = createContext(null)

/** Where email links and the browser fallback come back to: pawmap://auth/callback */
export const AUTH_REDIRECT = Linking.createURL('auth/callback')

GoogleSignin.configure({
  webClientId: GOOGLE_WEB_CLIENT_ID,
  iosClientId: GOOGLE_IOS_CLIENT_ID,
  scopes: ['email', 'profile'],
})

/**
 * Finish a sign-in that came back through a link (email magic link, email
 * change confirmation, or the browser OAuth fallback). Returns true if it
 * handled the URL.
 */
export async function completeAuthFromUrl(url) {
  if (!url || !url.includes('auth/callback')) return false
  const { queryParams } = Linking.parse(url)
  const hash = url.includes('#') ? Object.fromEntries(new URLSearchParams(url.split('#')[1])) : {}
  const params = { ...hash, ...queryParams }
  if (params.error_description || params.error) {
    throw new Error(String(params.error_description || params.error).replace(/\+/g, ' '))
  }
  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(String(params.code))
    if (error) throw error
    return true
  }
  if (params.token_hash && params.type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: String(params.token_hash), type: String(params.type) })
    if (error) throw error
    return true
  }
  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token: params.access_token, refresh_token: params.refresh_token })
    if (error) throw error
    return true
  }
  return false
}

/**
 * Session + profile. Reporting needs no sign-up: the first report quietly
 * creates an anonymous account (Supabase anonymous sign-in), so the person
 * still gets their impact receipt and updates. They can add Google, Apple or
 * an email later and keep everything.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const qc = useQueryClient()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s ?? null)
      qc.invalidateQueries()
    })
    return () => data.subscription.unsubscribe()
  }, [qc])

  const user = session?.user ?? null
  const isAnonymous = Boolean(user?.is_anonymous)

  const impact = useQuery({
    queryKey: ['my_impact', user?.id],
    queryFn: () => rpc('my_impact'),
    enabled: Boolean(user),
    staleTime: 60_000,
  })

  /** Make sure there is a session, creating an anonymous one if needed. */
  const ensureSession = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    if (data.session) return data.session
    const res = await supabase.auth.signInAnonymously()
    if (res.error) {
      const e = new Error(
        res.error.message?.includes('Anonymous')
          ? 'Reporting without an account is switched off on the server. Sign in with your email instead.'
          : res.error.message,
      )
      e.code = 'anon_disabled'
      throw e
    }
    return res.data.session
  }, [])

  /**
   * Email sign-in. Sends a link (opens the app on this phone) that also
   * carries a 6-digit code, for when the email is read on another device.
   * For an anonymous reporter it links the email to the same account.
   */
  const signInWithEmail = useCallback(
    async (email) => {
      if (isAnonymous) {
        const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: AUTH_REDIRECT })
        if (error) throw error
        return 'linked'
      }
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: AUTH_REDIRECT } })
      if (error) throw error
      return 'sent'
    },
    [isAnonymous],
  )

  /** Type the 6-digit code from the email instead of tapping the link. */
  const verifyEmailCode = useCallback(
    async (email, token) => {
      const { error } = await supabase.auth.verifyOtp({ email, token, type: isAnonymous ? 'email_change' : 'email' })
      if (error) throw error
    },
    [isAnonymous],
  )

  /** Sign in (or link, for an anonymous reporter) with a native ID token. */
  const withIdToken = useCallback(
    async (provider, token, nonce) => {
      if (isAnonymous) {
        const { error } = await supabase.auth.linkIdentity({ provider, token, nonce })
        if (!error) return
        if (!/manual linking|linking.*disabled|already/i.test(error.message ?? '')) throw friendlyOAuthError(error, provider)
      }
      const { error } = await supabase.auth.signInWithIdToken({ provider, token, nonce })
      if (error) throw friendlyOAuthError(error, provider)
    },
    [isAnonymous],
  )

  /** Browser fallback (Apple on Android): opens the provider, comes back to pawmap://auth/callback. */
  const viaBrowser = useCallback(
    async (provider) => {
      const opts = { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true }
      let res = isAnonymous ? await supabase.auth.linkIdentity({ provider, options: opts }) : null
      if (!res || res.error) res = await supabase.auth.signInWithOAuth({ provider, options: opts })
      if (res.error) throw friendlyOAuthError(res.error, provider)
      const result = await WebBrowser.openAuthSessionAsync(res.data.url, AUTH_REDIRECT)
      if (result.type !== 'success') return 'cancelled'
      await completeAuthFromUrl(result.url)
    },
    [isAnonymous],
  )

  const signInWithGoogle = useCallback(async () => {
    if (!GOOGLE_WEB_CLIENT_ID) throw new Error('Google sign-in isn’t set up in this build yet. Use your email for now.')
    try {
      if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
      const res = await GoogleSignin.signIn()
      if (res.type !== 'success') return 'cancelled'
      const token = res.data?.idToken
      if (!token) throw new Error('Google didn’t return a sign-in token. Try again.')
      await withIdToken('google', token)
    } catch (e) {
      if (e?.code === statusCodes.SIGN_IN_CANCELLED || e?.code === statusCodes.IN_PROGRESS) return 'cancelled'
      if (e?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw new Error('Google Play services are missing on this phone. Use your email instead.')
      throw e
    }
  }, [withIdToken])

  const signInWithApple = useCallback(async () => {
    const native = Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync())
    if (!native) return viaBrowser('apple')
    // Apple signs a hashed nonce; Supabase checks it against the raw one.
    const rawNonce = Crypto.randomUUID()
    const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce)
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: hashed,
      })
      if (!cred.identityToken) throw new Error('Apple didn’t return a sign-in token. Try again.')
      await withIdToken('apple', cred.identityToken, rawNonce)
      // Apple shares the name only on the very first sign-in: keep it.
      const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ')
      if (name) await supabase.auth.updateUser({ data: { full_name: name } }).catch(() => {})
    } catch (e) {
      if (e?.code === 'ERR_REQUEST_CANCELED') return 'cancelled'
      throw e
    }
  }, [withIdToken, viaBrowser])

  /** Same name as the web app: 'google' | 'apple'. */
  const signInWithProvider = useCallback(
    (provider) => (provider === 'apple' ? signInWithApple() : signInWithGoogle()),
    [signInWithApple, signInWithGoogle],
  )

  const signOut = useCallback(async () => {
    // Stop this device getting pushes meant for the account that's leaving.
    await import('./push').then((m) => m.disablePush()).catch(() => {})
    await GoogleSignin.signOut().catch(() => {})
    await supabase.auth.signOut()
    qc.clear()
  }, [qc])

  const value = useMemo(() => {
    const data = impact.data
    const profile = data?.profile ?? null
    return {
      ready: session !== undefined,
      session,
      user,
      isAnonymous,
      isMember: Boolean(user) && !isAnonymous,
      profile,
      impact: data,
      orgs: data?.orgs ?? [],
      isAdmin: Boolean(profile?.is_admin),
      level: profile?.level ?? 'spotter',
      refreshProfile: () => qc.invalidateQueries({ queryKey: ['my_impact'] }),
      ensureSession,
      signInWithEmail,
      verifyEmailCode,
      signInWithProvider,
      signOut,
    }
  }, [session, user, isAnonymous, impact.data, ensureSession, signInWithEmail, verifyEmailCode, signInWithProvider, signOut, qc])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

const PROVIDER_NAMES = { google: 'Google', apple: 'Apple' }
function friendlyOAuthError(error, provider) {
  const name = PROVIDER_NAMES[provider] ?? provider
  if (/not enabled|unsupported provider/i.test(error.message ?? '')) {
    return new Error(`${name} sign-in isn’t switched on yet. Use your email for now.`)
  }
  if (/audience|aud/i.test(error.message ?? '')) {
    return new Error(`${name} sign-in isn’t set up for the app yet (client ID not allowed on the server). Use your email for now.`)
  }
  return error
}

const LEVELS = ['spotter', 'guardian', 'surveyor', 'verifier', 'steward']
export const levelAtLeast = (level, min) => LEVELS.indexOf(level) >= LEVELS.indexOf(min)
