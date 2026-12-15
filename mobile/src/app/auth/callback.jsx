// Landing route for pawmap://auth/callback. The link itself is handled in
// _layout.jsx (completeAuthFromUrl); this just shows a loader meanwhile.
import { Page, Loading, T } from '../../ui'

export default function AuthCallback() {
  return (
    <Page>
      <Loading label="Signing you in" />
      <T center muted>
        Signing you in…
      </T>
    </Page>
  )
}
