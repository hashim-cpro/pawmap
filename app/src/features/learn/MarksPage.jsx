import { Button, Card, Page, PageHeader } from '../../ui'

export default function MarksPage() {
  return (
    <Page narrow>
      <PageHeader eyebrow="Learn" title="Is this dog vaccinated?">
        Vaccination teams mark the dogs they vaccinate so everyone can tell. Here’s what to look for.
      </PageHeader>
      <div className="pm-grid" style={{ '--pm-grid-min': '220px' }}>
        <Card className="pm-stack">
          <h2 className="pm-h4">Ear-notch</h2>
          <p className="pm-body-sm">A small V or straight cut at the tip of one ear, usually the left. It means the dog was neutered and vaccinated. It’s permanent.</p>
        </Card>
        <Card className="pm-stack">
          <h2 className="pm-h4">Coloured collar</h2>
          <p className="pm-body-sm">Many drives put a bright collar on each dog they vaccinate. Colours often change each year.</p>
        </Card>
        <Card className="pm-stack">
          <h2 className="pm-h4">Paint mark</h2>
          <p className="pm-body-sm">A dab of harmless paint on the head or back, used during a drive so teams don’t vaccinate a dog twice. Fades in days.</p>
        </Card>
        <Card className="pm-stack">
          <h2 className="pm-h4">Not sure?</h2>
          <p className="pm-body-sm">Choose “Can’t tell”. A wrong guess is worse than no answer, because these marks are how we measure vaccination coverage.</p>
        </Card>
      </div>
      <Card variant="flat" className="pm-stack" style={{ marginTop: 'var(--pm-space-6)' }}>
        <p>
          <b>Why it matters:</b> when 70% of dogs in an area are vaccinated, rabies stops spreading there. Counting marked and unmarked dogs on survey
          walks tells us how close each area is.
        </p>
        <p className="pm-body-sm">If you are bitten, get the rabies vaccine anyway, even if the dog has a mark.</p>
        <div className="pm-cluster">
          <Button to="/survey">Learn to survey</Button>
          <Button to="/bitten" variant="ghost">
            Bitten? First aid
          </Button>
        </div>
      </Card>
    </Page>
  )
}
