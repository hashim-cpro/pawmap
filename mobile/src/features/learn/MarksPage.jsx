import { Button, Card, Cluster, Page, PageHeader, Stack, T } from '../../ui'
import { fonts } from '../../theme'

// Mirrors app/src/features/learn/MarksPage.jsx. Change it there first, then here.

const MARKS = [
  ['Ear-notch', 'A small V or straight cut at the tip of one ear, usually the left. It means the dog was neutered and vaccinated. It’s permanent.'],
  ['Coloured collar', 'Many drives put a bright collar on each dog they vaccinate. Colours often change each year.'],
  ['Paint mark', 'A dab of harmless paint on the head or back, used during a drive so teams don’t vaccinate a dog twice. Fades in days.'],
  ['Not sure?', 'Choose “Can’t tell”. A wrong guess is worse than no answer, because these marks are how we measure vaccination coverage.'],
]

export default function MarksPage() {
  return (
    <Page>
      <PageHeader eyebrow="Learn" title="Is this dog vaccinated?">
        Vaccination teams mark the dogs they vaccinate so everyone can tell. Here’s what to look for.
      </PageHeader>
      <Stack gap={24}>
        {MARKS.map(([title, body]) => (
          <Card key={title} style={{ gap: 16 }}>
            <T v="h4" accessibilityRole="header">
              {title}
            </T>
            <T v="bodySm">{body}</T>
          </Card>
        ))}
      </Stack>
      <Card variant="flat" style={{ gap: 16, marginTop: 24 }}>
        <T>
          <T style={{ fontFamily: fonts.bodyBlack }}>Why it matters:</T> when 70% of dogs in an area are vaccinated, rabies stops spreading there.
          Counting marked and unmarked dogs on survey walks tells us how close each area is.
        </T>
        <T v="bodySm">If you are bitten, get the rabies vaccine anyway, even if the dog has a mark.</T>
        <Cluster>
          <Button to="/survey">Learn to survey</Button>
          <Button to="/bitten" variant="ghost">
            Bitten? First aid
          </Button>
        </Cluster>
      </Card>
    </Page>
  )
}
