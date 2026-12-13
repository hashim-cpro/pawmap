import { useEffect, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { Alert, Button } from '../../ui'

/** Turn phone notifications on or off. Uses push.js (Web Push). */
export default function PushToggle() {
  const { user } = useAuth()
  const [state, setState] = useState('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    import('./push').then((m) => m.pushState().then(setState)).catch(() => setState('unsupported'))
  }, [])

  if (!user || state === 'loading') return null
  if (state === 'unsupported') {
    return (
      <Alert icon="chat">
        This browser can’t show notifications. On iPhone, add PawMap to your home screen (Share → Add to Home Screen) and open it from there.
        Updates always appear in your inbox.
      </Alert>
    )
  }
  if (state === 'denied') {
    return <Alert icon="chat">Notifications are blocked for PawMap in your browser settings. Updates still appear in your inbox.</Alert>
  }

  const toggle = async () => {
    setBusy(true)
    setError(null)
    try {
      const m = await import('./push')
      if (state === 'on') await m.disablePush()
      else await m.enablePush(user.id)
      setState(await m.pushState())
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
      <Button variant={state === 'on' ? 'ghost' : 'teal'} icon="chat" busy={busy} onClick={toggle}>
        {state === 'on' ? 'Phone notifications are on: turn off' : 'Turn on phone notifications'}
      </Button>
      <p className="pm-help">At most one non-urgent notification a day and three a week. Nothing between your quiet hours.</p>
      {error && <Alert kind="error" icon="alert">{error}</Alert>}
    </div>
  )
}
