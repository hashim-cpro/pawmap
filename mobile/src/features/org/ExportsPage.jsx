// Mirrors app/src/features/org/ExportsPage.jsx. Change it there first, then here.
// Downloads open the share sheet (Files, Drive, email…).
import { useState } from 'react'
import { View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { downloadCsv, num } from '../../lib/format'
import { Alert, Button, Card, Empty, ErrorBox, Field, Skeleton, T } from '../../ui'
import { H, MonthSelect } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { addMonths, friendly, monthDate, monthKey, slug, useOrg } from './shared'

const FULL_COLS = [
  'month', 'area_id', 'area_name', 'lat', 'lng', 'reports', 'sightings', 'injured', 'bites', 'rabies_suspect', 'litters',
  'cruelty', 'dead', 'dogs_vaccinated', 'dogs_neutered', 'dogs_surveyed', 'dogs_marked', 'coverage', 'cases_resolved',
  'animals_helped',
]
const GARC_COLS = ['month', 'area', 'lat', 'lng', 'dog_bites', 'suspected_rabies_animals', 'dogs_vaccinated', 'estimated_coverage_pct']

// DHIS2 data element codes. Map them to your own instance's codes on import.
const DHIS2 = {
  reports: 'PAWMAP_REPORTS',
  sightings: 'PAWMAP_SIGHTINGS',
  injured: 'PAWMAP_INJURED_ANIMALS',
  bites: 'PAWMAP_DOG_BITES',
  rabies_suspect: 'PAWMAP_SUSPECTED_RABIES_ANIMALS',
  litters: 'PAWMAP_LITTERS',
  cruelty: 'PAWMAP_CRUELTY_REPORTS',
  dead: 'PAWMAP_DEAD_ANIMALS',
  dogs_vaccinated: 'PAWMAP_DOGS_VACCINATED',
  dogs_neutered: 'PAWMAP_DOGS_NEUTERED',
  dogs_surveyed: 'PAWMAP_DOGS_SURVEYED',
  dogs_marked: 'PAWMAP_DOGS_MARKED',
  coverage: 'PAWMAP_VACCINATION_COVERAGE_PCT',
  cases_resolved: 'PAWMAP_CASES_RESOLVED',
  animals_helped: 'PAWMAP_ANIMALS_HELPED',
}

export default function ExportsPage() {
  const { org } = useOrg()
  const active = org.status === 'verified' || org.status === 'demo'
  const now = monthKey()
  const [from, setFrom] = useState(addMonths(now, -5))
  const [to, setTo] = useState(now)
  const valid = from && to && from <= to

  const q = useQuery({
    queryKey: ['export-monthly', org.id, from, to],
    enabled: active && Boolean(valid),
    queryFn: () => rpc('export_monthly_counts', { o: org.id, from_month: monthDate(from), to_month: monthDate(to) }),
  })
  const rows = q.data ?? []
  const base = `pawmap-${slug(org.name)}-${from}-to-${to}`

  const full = () => downloadCsv(`${base}.csv`, rows, FULL_COLS)
  const garc = () =>
    downloadCsv(
      `${base}-garc-bulletin.csv`,
      rows.map((r) => ({
        month: r.month,
        area: r.area_name || `area-${r.area_id}`,
        lat: r.lat,
        lng: r.lng,
        dog_bites: r.bites,
        suspected_rabies_animals: r.rabies_suspect,
        dogs_vaccinated: r.dogs_vaccinated,
        estimated_coverage_pct: r.coverage ?? '',
      })),
      GARC_COLS,
    )
  const dhis2 = () => {
    const out = []
    rows.forEach((r) => {
      const period = r.month.replace('-', '')
      Object.entries(DHIS2).forEach(([k, de]) => {
        const v = r[k]
        if (v != null && Number(v) !== 0) out.push({ dataElement: de, period, orgUnit: String(r.area_id), value: v })
      })
    })
    downloadCsv(`${base}-dhis2.csv`, out, ['dataElement', 'period', 'orgUnit', 'value'])
  }

  if (!active) {
    return (
      <OrgPage>
        <Empty title="Exports open once you’re vetted" icon="clock" />
      </OrgPage>
    )
  }

  const total = (k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0)

  return (
    <OrgPage onRefresh={q.refetch}>
      <View style={{ gap: 24 }}>
        <Alert icon="shield">
          Exports contain counts per area and month only. They never include who reported anything, and cruelty reports appear
          only as counts per area.
        </Alert>

        <Card style={{ gap: 16 }}>
          <H>Months</H>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Field label="From" style={{ flexGrow: 1, flexBasis: 140 }}>
              <MonthSelect value={from} max={to} onChange={setFrom} title="From" />
            </Field>
            <Field label="To" style={{ flexGrow: 1, flexBasis: 140 }}>
              <MonthSelect value={to} min={from} max={now} onChange={setTo} title="To" />
            </Field>
          </View>
          {!valid && (
            <T v="bodySm" muted>
              Choose a start month before the end month.
            </T>
          )}
        </Card>

        {q.isLoading && <Skeleton lines={3} />}
        <ErrorBox error={friendly(q.error)} retry={q.refetch} />

        {q.isSuccess && rows.length === 0 && (
          <Empty title="Nothing recorded in these months" icon="list">
            Try a wider range, or check that your coverage area is set up.
          </Empty>
        )}

        {rows.length > 0 && (
          <>
            <T muted>
              {rows.length} area-month rows · {num(total('reports'))} reports · {num(total('bites'))} bites ·{' '}
              {num(total('dogs_vaccinated'))} dogs vaccinated · {num(total('cases_resolved'))} cases resolved.
            </T>
            <View style={{ gap: 16 }}>
              <ExportCard title="Full monthly counts (CSV)" onPress={full}>
                Every count PawMap keeps, one row per area and month. Opens in Excel or Google Sheets.
              </ExportCard>
              <ExportCard title="GARC Rabies Epidemiological Bulletin format" onPress={garc}>
                Month, area, location, dog bites, suspected rabid animals, dogs vaccinated and estimated coverage: the columns the
                bulletin asks for.
              </ExportCard>
              <ExportCard title="DHIS2 data values" onPress={dhis2}>
                One row per non-zero value with dataElement, period (YYYYMM), orgUnit (the PawMap area id) and value. Map the
                element codes and area ids to your DHIS2 instance when importing.
              </ExportCard>
            </View>
          </>
        )}
      </View>
    </OrgPage>
  )
}

function ExportCard({ title, children, onPress }) {
  const [err, setErr] = useState(null)
  return (
    <Card style={{ gap: 16 }}>
      <H>{title}</H>
      <T muted>{children}</T>
      <ErrorBox error={err} />
      <Button
        icon="arrow"
        onPress={async () => {
          setErr(null)
          try {
            await onPress()
          } catch (e) {
            setErr(friendly(e))
          }
        }}
      >
        Download
      </Button>
    </Card>
  )
}
