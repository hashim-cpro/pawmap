import { ScrollView, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { dateOnly } from '../../lib/format'
import { float, text, useTheme } from '../../theme'
import { Button, Card, ErrorBox, KV, Loading, Meter, T, TextLink } from '../../ui'

// Mirrors app/src/features/map/AreaPanel.jsx.

/** The Safe Streets meter for one area, as a panel over the map. */
export default function AreaPanel({ areaId, onClose }) {
  const { c } = useTheme()
  const q = useQuery({ queryKey: ['area', areaId], queryFn: () => rpc('get_area', { aid: areaId }) })
  const a = q.data
  const s = a?.stats ?? {}
  return (
    <Card
      pad={0}
      accessibilityRole="summary"
      accessibilityLabel="Area details"
      style={[{ position: 'absolute', zIndex: 6, left: 12, right: 12, bottom: 12, maxHeight: '60%' }, float(c.outline)]}
    >
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T v="caption">Safe Streets meter</T>
            <T v="h3" accessibilityRole="header">
              {a?.name || 'This area'}
            </T>
          </View>
          <Button variant="ghost" iconOnly size="sm" icon="close" accessibilityLabel="Close" onPress={onClose} />
        </View>
        {q.isLoading && <Loading />}
        <ErrorBox error={q.error} />
        {a && (
          <>
            <Meter
              label="Vaccinated"
              value={s.coverage}
              target={70}
              caption={
                s.coverage == null
                  ? 'Not measured yet. A survey walk here would give the first figure.'
                  : `Target 70%. ${s.coverage >= 70 ? 'This area has reached it!' : `${Math.round(70 - s.coverage)} points to go.`}`
              }
            />
            <KV
              items={[
                ['Last survey', s.last_survey_at ? dateOnly(s.last_survey_at) : 'Never'],
                ['Dogs per km', s.dogs_per_km ?? '—'],
                ['Open cases', s.open_cases ?? 0],
                ['Helped (30 days)', a.outcomes?.helped ?? 0],
                s.bites > 0 && ['Bites (30 days)', s.bites],
              ]}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <Button to={`/area/${areaId}`} size="sm">
                More about this area
              </Button>
              <TextLink to="/report" style={{ fontSize: text.sm }}>
                Report here
              </TextLink>
            </View>
          </>
        )}
      </ScrollView>
    </Card>
  )
}
