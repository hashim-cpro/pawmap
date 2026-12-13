import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { getPosition } from '../../lib/geo'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, ErrorBox } from '../../ui'

export default function DemoTab() {
  const qc = useQueryClient()
  const { refreshProfile } = useAuth()

  const seed = useMutation({
    mutationFn: async () => {
      const pos = await getPosition()
      return rpc('admin_seed_demo', { lng: pos.lng, lat: pos.lat })
    },
    onSuccess: () => {
      motion.celebrate('Demo data added around you')
      refreshProfile()
      qc.invalidateQueries()
    },
  })

  const clear = useMutation({
    mutationFn: () => rpc('admin_clear_demo'),
    onSuccess: () => {
      motion.toast('Demo data retired')
      refreshProfile()
      qc.invalidateQueries()
    },
  })

  return (
    <div className="pm-stack">
      <Card className="pm-stack">
        <h2 className="pm-h3">Add demo data around me</h2>
        <p>Use this to try PawMap or show it to a partner before real organisations join. It uses your current location and creates:</p>
        <ul style={{ paddingInlineStart: 'var(--pm-space-5)' }}>
          <li>
            Three sample organisations: <i>Demo Rescue (sample)</i>, <i>Demo City Animal Team (sample)</i> and{' '}
            <i>Demo University Volunteers (sample)</i>, each covering a 6 km circle around you.
          </li>
          <li>You become admin of all three, so reports you make nearby arrive as cases you can accept and resolve.</li>
          <li>Three sample places nearby: a vet clinic, a rabies vaccine centre and a shelter.</li>
        </ul>
        <p className="pm-body-sm pm-muted">
          Everything is marked “(sample)” and shows a Demo label everywhere. Real reports in that circle will also be routed to
          the demo teams, so don’t leave demo data running where real people report.
        </p>
        <ErrorBox error={seed.error} />
        {seed.isSuccess && (
          <Alert kind="success" icon="check">
            Done. Open the map or your organisation pages to try it.
          </Alert>
        )}
        <Button icon="locate" busy={seed.isPending} onClick={() => seed.mutate()}>
          Add demo data around me
        </Button>
      </Card>

      <Card className="pm-stack">
        <h2 className="pm-h3">Retire demo data</h2>
        <p>
          Retires <b>every</b> demo organisation and place: they are marked rejected and renamed “(retired)”, their coverage is set
          to zero, and their unfinished cases go back to “no organisation” so real partners can pick them up. Nothing is
          deleted, so history and receipts stay intact.
        </p>
        <ErrorBox error={clear.error} />
        {clear.isSuccess && (
          <Alert kind="success" icon="check">
            Demo data retired.
          </Alert>
        )}
        <Button
          variant="danger"
          busy={clear.isPending}
          onClick={() => {
            if (window.confirm('Retire all demo organisations and places?')) clear.mutate()
          }}
        >
          Retire demo data
        </Button>
      </Card>
    </div>
  )
}
