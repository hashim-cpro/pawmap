import { useEffect, useState } from 'react'
import { AppState, Linking } from 'react-native'
import { useAuth } from '../../lib/auth'
import { disablePush, enablePush, pushState } from '../../lib/push'
import { Alert, AlertText, Button, Stack, T } from '../../ui'

// Mirrors app/src/features/notifications/PushToggle.jsx. The web's "add to
// Home Screen" advice becomes the phone's own cases: a simulator can't get
// pushes, and a "no" from the system prompt can only be undone in Settings.

/** Turn phone notifications on or off. Uses src/lib/push.js (Expo push). */
export default function PushToggle() {
  const { user } = useAuth()
  const [state, setState] = useState('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const check = () => pushState().then(setState).catch(() => setState('unsupported'))
    check()
    // Coming back from Settings may have changed the permission.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check())
    return () => sub.remove()
  }, [])

  if (!user || state === 'loading') return null
  if (state === 'unsupported') {
    return (
      <Alert icon="chat">
        This phone can’t show notifications from PawMap (simulators can’t receive them). Updates always appear in your inbox.
      </Alert>
    )
  }
  if (state === 'denied') {
    return (
      <Alert icon="chat">
        <AlertText>Notifications are turned off for PawMap in your phone’s Settings. Updates still appear in your inbox.</AlertText>
        <Button size="sm" variant="ghost" onPress={() => Linking.openSettings()}>
          Turn on in Settings
        </Button>
      </Alert>
    )
  }

  const toggle = async () => {
    setBusy(true)
    setError(null)
    try {
      if (state === 'on') await disablePush()
      else await enablePush(user.id)
      setState(await pushState())
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack gap={8}>
      <Button variant={state === 'on' ? 'ghost' : 'teal'} icon="chat" busy={busy} onPress={toggle}>
        {state === 'on' ? 'Phone notifications are on: turn off' : 'Turn on phone notifications'}
      </Button>
      <T v="bodySm" muted>
        At most one non-urgent notification a day and three a week. Nothing between your quiet hours.
      </T>
      {error && (
        <Alert kind="error" icon="alert">
          {error}
        </Alert>
      )}
    </Stack>
  )
}
