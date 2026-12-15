// Mirrors app/src/features/org/PlannerPage.jsx. Change it there first, then here.
import { useMemo } from 'react'
import { View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { dateOnly, pct } from '../../lib/format'
import { border, fonts, lift, palette, radius, text, useTheme } from '../../theme'
import { Card, Empty, ErrorBox, Skeleton, T } from '../../ui'
import PinsMap from './PinsMap'
import { H } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { friendly, useOrg } from './shared'

/** `pm-rank-pin`: the numbered map pin, coral for the top three. */
function RankPin({ rank }) {
  const { c } = useTheme()
  const top = rank <= 3
  return (
    <View
      style={[
        {
          width: 32,
          height: 32,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: border.thin,
          borderColor: c.outline,
          backgroundColor: top ? c.status.urgent.solid : c.accent,
        },
        lift(c.outline, 3),
      ]}
    >
      <T style={{ fontFamily: fonts.displayBold, fontSize: text.sm, color: top ? palette.ink : c.accentOn }}>{rank}</T>
    </View>
  )
}

const BULLETS = [
  'fewer dogs carry a vaccination mark (the further below 70%, the higher; unmeasured areas count as 35%),',
  'litters were reported (5 points each: neutering there prevents the most suffering),',
  'bites were reported (3 points each),',
  'nursing mothers were seen on survey walks (2 points each),',
  'and nobody has walked a survey there yet (5 points).',
]

export default function PlannerPage() {
  const { org } = useOrg()
  const { c } = useTheme()
  const active = org.status === 'verified' || org.status === 'demo'
  const q = useQuery({
    queryKey: ['drive-planner', org.id],
    enabled: active,
    queryFn: () => rpc('drive_planner', { o: org.id }),
  })
  const rows = useMemo(() => q.data ?? [], [q.data])
  const points = useMemo(
    () =>
      rows.slice(0, 20).map((r, i) => ({
        id: String(r.area_id),
        lng: Number(r.lng),
        lat: Number(r.lat),
        label: `Rank ${i + 1}${r.name ? `: ${r.name}` : ''}`,
        element: <RankPin rank={i + 1} />,
      })),
    [rows],
  )

  if (!active) {
    return (
      <OrgPage>
        <Empty title="The planner opens once you’re vetted" icon="clock" />
      </OrgPage>
    )
  }

  return (
    <OrgPage onRefresh={q.refetch}>
      <View style={{ gap: 24 }}>
        <Card style={{ gap: 16 }}>
          <H v="h3">Where to work next</H>
          <T>
            Areas are ranked by how much a vaccination or neutering drive would help, using the last 90 days. An area scores
            higher when:
          </T>
          <View style={{ gap: 6 }}>
            {BULLETS.map((b) => (
              <View key={b} style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 }}>
                <T>•</T>
                <T style={{ flex: 1 }}>{b}</T>
              </View>
            ))}
          </View>
          <T v="caption">The score guides planning; your team’s local knowledge always comes first.</T>
        </Card>

        {q.isLoading && <Skeleton lines={5} />}
        <ErrorBox error={friendly(q.error)} retry={q.refetch} />

        {q.isSuccess && rows.length === 0 && (
          <Empty title="Nothing to rank yet" icon="map">
            Once there are reports or survey walks inside your coverage area, the areas that need you most appear here.
          </Empty>
        )}

        {rows.length > 0 && (
          <>
            <PinsMap points={points} tall label="Top areas for the next drive, numbered by rank" />
            <View style={{ gap: 12 }} accessibilityLabel="Areas ranked">
              {rows.map((r, i) => (
                <View
                  key={r.area_id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    paddingVertical: 12,
                    paddingHorizontal: 16,
                    borderWidth: border.thin,
                    borderColor: c.outlineSoft,
                    borderRadius: radius.md,
                    backgroundColor: c.surface,
                  }}
                >
                  <View
                    importantForAccessibility="no"
                    accessibilityElementsHidden
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 2,
                      borderColor: c.outline,
                      backgroundColor: c.accentSoft,
                    }}
                  >
                    <T style={{ fontFamily: fonts.displayBold, fontSize: text.md }}>{i + 1}</T>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <T style={{ fontFamily: fonts.bodyBlack }}>
                      {r.name || `Area near ${Number(r.lat).toFixed(3)}, ${Number(r.lng).toFixed(3)}`}
                    </T>
                    <T v="bodySm" muted>
                      {r.reason || 'Some activity recorded'}
                    </T>
                    <T v="bodySm" muted>
                      Coverage {pct(r.coverage)} · {r.dogs_per_km != null ? `${r.dogs_per_km} dogs/km · ` : ''}
                      {r.last_survey_at ? `last surveyed ${dateOnly(r.last_survey_at)}` : 'never surveyed'}
                    </T>
                  </View>
                  <T accessibilityLabel={`Priority score ${Math.round(Number(r.score))}`} style={{ fontFamily: fonts.displayBold, fontSize: text['2xl'] }}>
                    {Math.round(Number(r.score))}
                  </T>
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    </OrgPage>
  )
}
