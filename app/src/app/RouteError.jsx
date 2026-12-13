import { useRouteError } from 'react-router'
import { Button, Empty, Page } from '../ui'

export default function RouteError() {
  const error = useRouteError()
  console.error(error)
  const chunk = /dynamically imported module|Failed to fetch/i.test(String(error?.message))
  return (
    <Page narrow>
      <Empty
        icon="alert"
        sleepy={false}
        title={chunk ? 'This part of PawMap needs a connection' : 'Something went wrong'}
        action={
          <div className="pm-cluster">
            <Button onClick={() => window.location.reload()}>Try again</Button>
            <Button variant="ghost" to="/bitten">
              Bitten? First aid
            </Button>
          </div>
        }
      >
        {chunk
          ? 'You may be offline. The map, reporting and first-aid screens work offline once opened.'
          : error?.message || 'Please try again.'}
      </Empty>
    </Page>
  )
}
