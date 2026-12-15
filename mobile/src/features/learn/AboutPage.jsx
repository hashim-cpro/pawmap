import { View } from 'react-native'
import { Button, Card, Cluster, Page, PageHeader, Stack, T, TextLink } from '../../ui'

// Mirrors app/src/features/learn/AboutPage.jsx. Change it there first, then here.

const HOW = [
  'You report what you see, in about 20 seconds, no sign-up needed.',
  'People nearby confirm it, and a vetted rescuer or team nearby gets it.',
  'They record what happened, and you see the outcome.',
  'Survey walks measure how many dogs are vaccinated in each area, against the 70% that stops rabies.',
]

export default function AboutPage() {
  return (
    <Page>
      <PageHeader eyebrow="About" title="Safer streets for children and animals">
        PawMap turns sightings of street animals into help for the animal and evidence for safer streets, and shows every contributor what their
        report changed.
      </PageHeader>
      <Stack gap={20}>
        <Card style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            How it works
          </T>
          <Stack accessibilityRole="list">
            {HOW.map((line, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                <T style={{ minWidth: 20 }}>{i + 1}.</T>
                <T style={{ flex: 1 }}>{line}</T>
              </View>
            ))}
          </Stack>
        </Card>
        <Card style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            Your privacy and the animals’ safety
          </T>
          <T v="bodySm">
            The public map only shows areas, never where an animal lives, so it can’t be used to harm them. Exact locations go only to vetted
            rescuers and teams who sign an agreement that forbids culling. Your name is never shown publicly, and you can report anonymously.
            Location data is removed from photos on your phone.
          </T>
        </Card>
        <Card style={{ gap: 16 }}>
          <T v="h4" accessibilityRole="header">
            Anywhere in the world
          </T>
          <T v="bodySm">
            There’s no head office city. PawMap opens wherever you are. Clinics, vaccine centres and partner teams appear once they’re checked by the
            community or verified by PawMap.
          </T>
          <Cluster>
            <Button to="/places/new" variant="ghost" size="sm">
              Add a clinic
            </Button>
            <Button to="/org/new" variant="ghost" size="sm">
              Register your rescue team
            </Button>
            <TextLink to="/open-data">Open data</TextLink>
          </Cluster>
        </Card>
      </Stack>
    </Page>
  )
}
