import { useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useAuth } from '../../lib/auth'
import { border, fonts, lift, radius, text, useTheme } from '../../theme'
import { Alert, AlertText, Button, Card, Field, Input, Or, T } from '../../ui'

// Provider marks, kept to each provider's own colours (design system: "Sign-in buttons").
const GoogleMark = () => (
  <Svg viewBox="0 0 48 48" width={20} height={20}>
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </Svg>
)
const AppleMark = () => (
  <Svg viewBox="0 0 814 1000" width={20} height={20}>
    <Path
      fill="#ffffff"
      d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z"
    />
  </Svg>
)

/** Provider button (`pm-auth-btn`): the provider's own colours inside our sticker outline. */
function ProviderButton({ apple, disabled, onPress, children }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          minHeight: 52,
          paddingHorizontal: 20,
          borderWidth: border.thick,
          borderColor: c.outline,
          borderRadius: radius.pill,
          backgroundColor: apple ? '#000000' : '#ffffff',
          opacity: disabled ? 0.6 : 1,
        },
        lift(c.outline, pressed ? 0 : 3),
        pressed && { transform: [{ translateY: 2 }] },
      ]}
    >
      {children}
    </Pressable>
  )
}

/** Google, Apple, or an email. Used on the home page and the sign-in page. */
export default function AuthOptions() {
  const { isAnonymous, signInWithEmail, verifyEmailCode, signInWithProvider } = useAuth()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [state, setState] = useState({ busy: null, done: null, error: null })

  const viaProvider = async (provider) => {
    setState({ busy: provider, done: null, error: null })
    try {
      await signInWithProvider(provider)
      setState({ busy: null, done: null, error: null })
    } catch (err) {
      setState({ busy: null, done: null, error: err })
    }
  }

  const viaEmail = async () => {
    const addr = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(addr)) {
      setState({ busy: null, done: null, error: new Error('Enter your email address.') })
      return
    }
    setState({ busy: 'email', done: null, error: null })
    try {
      const done = await signInWithEmail(addr)
      setState({ busy: null, done, error: null })
    } catch (err) {
      setState({ busy: null, done: null, error: err })
    }
  }

  const viaCode = async () => {
    setState((s) => ({ ...s, busy: 'code', error: null }))
    try {
      await verifyEmailCode(email.trim(), code.trim())
      setState({ busy: null, done: null, error: null })
    } catch (err) {
      setState((s) => ({ ...s, busy: null, error: err }))
    }
  }

  return (
    <Card style={{ gap: 12 }}>
      <ProviderButton disabled={Boolean(state.busy)} onPress={() => viaProvider('google')}>
        <GoogleMark />
        <T style={{ fontFamily: fonts.bodyBold, color: '#1f1f1f' }}>Continue with Google</T>
      </ProviderButton>
      <ProviderButton apple disabled={Boolean(state.busy)} onPress={() => viaProvider('apple')}>
        <AppleMark />
        <T style={{ fontFamily: fonts.bodyBold, color: '#ffffff' }}>Continue with Apple</T>
      </ProviderButton>
      <Or />
      <Field label="Email">
        <Input
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          returnKeyType="send"
          onSubmitEditing={viaEmail}
          accessibilityLabel="Email"
        />
      </Field>
      {state.error && (
        <Alert kind="error" icon="alert">
          <AlertText kind="error">{state.error.message}</AlertText>
        </Alert>
      )}
      {state.done ? (
        <>
          <Alert kind="success" icon="check">
            <AlertText kind="success">
              {state.done === 'linked'
                ? 'Check your email and tap the link on this phone to confirm. Your reports stay with you.'
                : 'Check your email and tap the link on this phone. It may take a minute; look in spam too.'}
            </AlertText>
          </Alert>
          <Field label="Or type the 6-digit code from the email">
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Input
                style={{ flex: 1 }}
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
                placeholder="123456"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                accessibilityLabel="Code from the email"
              />
              <Button onPress={viaCode} busy={state.busy === 'code'} disabled={code.length < 6}>
                Confirm
              </Button>
            </View>
          </Field>
        </>
      ) : (
        <Button block onPress={viaEmail} busy={state.busy === 'email'}>
          {isAnonymous ? 'Save my reports' : 'Email me a sign-in link'}
        </Button>
      )}
      <T v="caption">Your email is never shown to anyone. Reporting never needs an account.</T>
    </Card>
  )
}
