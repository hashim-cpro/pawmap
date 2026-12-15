import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { getPosition } from '../../lib/geo'
import { fonts } from '../../theme'
import { Alert, Button, Card, ErrorBox, Stack, T, motion } from '../../ui'
import { Bullet, confirm } from './kit'

const I = ({ children }) => <T style={{ fontStyle: 'italic' }}>{children}</T>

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
    <Stack>
      <Card style={{ gap: 16 }}>
        <T v="h3" accessibilityRole="header">
          Add demo data around me
        </T>
        <T>Use this to try PawMap or show it to a partner before real organisations join. It uses your current location and creates:</T>
        <Stack gap={8}>
          <Bullet>
            Three sample organisations: <I>Demo Rescue (sample)</I>, <I>Demo City Animal Team (sample)</I> and{' '}
            <I>Demo University Volunteers (sample)</I>, each covering a 6 km circle around you.
          </Bullet>
          <Bullet>You become admin of all three, so reports you make nearby arrive as cases you can accept and resolve.</Bullet>
          <Bullet>Three sample places nearby: a vet clinic, a rabies vaccine centre and a shelter.</Bullet>
        </Stack>
        <T v="bodySm" muted>
          Everything is marked “(sample)” and shows a Demo label everywhere. Real reports in that circle will also be routed to
          the demo teams, so don’t leave demo data running where real people report.
        </T>
        <ErrorBox error={seed.error} />
        {seed.isSuccess && (
          <Alert kind="success" icon="check">
            Done. Open the map or your organisation pages to try it.
          </Alert>
        )}
        <Button icon="locate" busy={seed.isPending} onPress={() => seed.mutate()}>
          Add demo data around me
        </Button>
      </Card>

      <Card style={{ gap: 16 }}>
        <T v="h3" accessibilityRole="header">
          Retire demo data
        </T>
        <T>
          Retires <T style={{ fontFamily: fonts.bodyBlack }}>every</T> demo organisation and place: they are marked rejected and
          renamed “(retired)”, their coverage is set to zero, and their unfinished cases go back to “no organisation” so real
          partners can pick them up. Nothing is deleted, so history and receipts stay intact.
        </T>
        <ErrorBox error={clear.error} />
        {clear.isSuccess && (
          <Alert kind="success" icon="check">
            Demo data retired.
          </Alert>
        )}
        <Button
          variant="danger"
          busy={clear.isPending}
          onPress={async () => {
            if (await confirm('Retire all demo organisations and places?', undefined, 'Retire demo data', true)) clear.mutate()
          }}
        >
          Retire demo data
        </Button>
      </Card>
    </Stack>
  )
}
