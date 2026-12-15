import { Link } from 'react-router'
import { Button, Card, Page, PageHeader } from '../../ui'

export default function AboutPage() {
  return (
    <Page narrow>
      <PageHeader eyebrow="About" title="Safer streets for children and animals">
        PawMap turns sightings of street animals into help for the animal and evidence for safer streets, and shows every contributor what their
        report changed.
      </PageHeader>
      <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-5)' }}>
        <Card className="pm-stack">
          <h2 className="pm-h4">How it works</h2>
          <ol className="pm-stack" style={{ paddingInlineStart: 20 }}>
            <li>You report what you see, in about 20 seconds, no sign-up needed.</li>
            <li>People nearby confirm it, and a vetted rescuer or team nearby gets it.</li>
            <li>They record what happened, and you see the outcome.</li>
            <li>Survey walks measure how many dogs are vaccinated in each area, against the 70% that stops rabies.</li>
          </ol>
        </Card>
        <Card className="pm-stack">
          <h2 className="pm-h4">Your privacy and the animals’ safety</h2>
          <p className="pm-body-sm">
            The public map only shows areas, never where an animal lives, so it can’t be used to harm them. Exact locations go only to vetted
            rescuers and teams who sign an agreement that forbids culling. Your name is never shown publicly, and you can report anonymously.
            Location data is removed from photos on your phone.
          </p>
        </Card>
        <Card className="pm-stack">
          <h2 className="pm-h4">Anywhere in the world</h2>
          <p className="pm-body-sm">
            There’s no head office city. PawMap opens wherever you are. Clinics, vaccine centres and partner teams appear once they’re checked by the
            community or verified by PawMap.
          </p>
          <div className="pm-cluster">
            <Button to="/places/new" variant="ghost" size="sm">
              Add a clinic
            </Button>
            <Button to="/org/new" variant="ghost" size="sm">
              Register your rescue team
            </Button>
            <Link to="/open-data">Open data</Link>
          </div>
        </Card>
      </div>
    </Page>
  )
}
