import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase } from './supabase'

const AuthContext = createContext(null)

/**
 * Session + profile. Reporting needs no sign-up: the first report quietly
 * creates an anonymous account (Supabase anonymous sign-in), so the person
 * still gets their impact receipt and updates. They can add an email later
 * and keep everything.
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

  /** Email magic link. For an anonymous user this links the email to the same account. */
  const signInWithEmail = useCallback(
    async (email) => {
      const redirect = `${window.location.origin}/me`
      if (isAnonymous) {
        const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: redirect })
        if (error) throw error
        return 'linked'
      }
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } })
      if (error) throw error
      return 'sent'
    },
    [isAnonymous],
  )

  /**
   * Google or Apple. For an anonymous reporter this links the provider to the
   * same account, so their reports and receipts come with them. If the server
   * has identity linking switched off, it falls back to a normal sign-in.
   */
  const signInWithProvider = useCallback(
    async (provider) => {
      const redirectTo = `${window.location.origin}/me`
      if (isAnonymous) {
        const { error } = await supabase.auth.linkIdentity({ provider, options: { redirectTo } })
        if (!error) return
        if (!/manual linking|linking.*disabled/i.test(error.message ?? '')) throw friendlyOAuthError(error, provider)
      }
      const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } })
      if (error) throw friendlyOAuthError(error, provider)
    },
    [isAnonymous],
  )

  const signOut = useCallback(async () => {
    // Stop this device getting pushes meant for the account that's leaving.
    await import('../features/notifications/push').then((m) => m.disablePush()).catch(() => {})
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
      signInWithProvider,
      signOut,
    }
  }, [session, user, isAnonymous, impact.data, ensureSession, signInWithEmail, signInWithProvider, signOut, qc])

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
  return error
}

const LEVELS = ['spotter', 'guardian', 'surveyor', 'verifier', 'steward']
export const levelAtLeast = (level, min) => LEVELS.indexOf(level) >= LEVELS.indexOf(min)
