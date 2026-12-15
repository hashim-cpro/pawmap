import { Button, Empty, Page } from '../ui'

export default function NotFound() {
  return (
    <Page narrow>
      <Empty title="Nothing here" action={<Button to="/map">Back to the map</Button>}>
        This page has wandered off.
      </Empty>
    </Page>
  )
}
