import { Button, Empty, Page } from '../ui'

export default function NotFound() {
  return (
    <Page>
      <Empty title="Nothing here" note="maybe it wandered off" action={<Button to="/">Go home</Button>}>
        That page doesn’t exist, or the link is out of date.
      </Empty>
    </Page>
  )
}
