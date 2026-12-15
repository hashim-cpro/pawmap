import { useState } from 'react'
import { View } from 'react-native'
import * as Linking from 'expo-linking'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { downloadCsv, num } from '../../lib/format'
import { fonts } from '../../theme'
import { Alert, AlertText, Button, Card, Empty, ErrorBox, Field, Loading, Page, PageHeader, Select, Stack, T, TextLink } from '../../ui'
import { Bullet, Table } from '../admin/kit'

// Mirrors app/src/features/public/OpenDataPage.jsx. Change it there first, then here.

const COLUMNS = [
  'month', 'area_key', 'lat', 'lng', 'country_code', 'reports', 'bites', 'rabies_suspect', 'litters',
  'dogs_surveyed', 'coverage', 'vaccinated', 'neutered', 'animals_helped',
]

// Preview table columns (`pm-table`), scrolled sideways on a phone.
const WIDE = { month: 100, area_key: 150, country_code: 110, rabies_suspect: 120, dogs_surveyed: 120, animals_helped: 120 }
const PREVIEW = COLUMNS.map((k) => ({ key: k, label: k, width: WIDE[k] ?? 90, render: (r) => <T v="bodySm" selectable>{r[k] ?? ''}</T> }))

const RANGES = [
  { months: 3, label: 'Last 3 months' },
  { months: 6, label: 'Last 6 months' },
  { months: 12, label: 'Last 12 months' },
  { months: 24, label: 'Last 2 years' },
]

/** First day of the month, `months` months ago, as YYYY-MM-DD. */
function sinceDate(months) {
  const d = new Date()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() - (months - 1))
  return d.toISOString().slice(0, 10)
}

export default function OpenDataPage() {
  const [months, setMonths] = useState(12)
  const since = sinceDate(months)
  const q = useQuery({
    queryKey: ['open_data_monthly', since],
    queryFn: () => rpc('open_data_monthly', { since }),
    staleTime: 10 * 60_000,
  })
  const rows = q.data ?? []

  return (
    <Page onRefresh={q.refetch} refreshing={q.isRefetching}>
      <PageHeader eyebrow="Open data" title="Street animal numbers, free to use">
        Counts by area and month, for researchers, journalists, health teams and anyone who wants to help.
      </PageHeader>

      {/* `pm-two-col`: one column on a phone */}
      <Stack gap={24}>
        <Card style={{ gap: 16 }}>
          <T v="h3" accessibilityRole="header">
            What’s in it
          </T>
          <Stack gap={8}>
            <Bullet>One row per area (a hexagon about 500 m across) per month.</Bullet>
            <Bullet>
              Reports, bites, possible rabies, litters, dogs counted on survey walks, vaccination coverage, vaccinations, neuters and
              animals helped.
            </Bullet>
            <Bullet>Area centres are rounded to about 1 km, so no row points at a street or a home.</Bullet>
            <Bullet>Report counts under 3 are left blank, so a single report can’t be traced to a person.</Bullet>
            <Bullet>Coverage is blank until at least 10 dogs were checked for a vaccination mark.</Bullet>
            <Bullet>
              Cruelty reports are never listed by place; they only count towards an area’s total. The last 24 hours are left out.
            </Bullet>
          </Stack>
          <T v="bodySm" muted>
            Licence: <TextLink onPress={() => Linking.openURL('https://creativecommons.org/licenses/by/4.0/')}>CC BY 4.0</TextLink>.
            Use it freely and credit “PawMap contributors”.
          </T>
        </Card>

        <Card style={{ gap: 16 }}>
          <T v="h3" accessibilityRole="header">
            Download
          </T>
          <Field label="Period">
            <Select
              title="Period"
              value={months}
              onChange={(v) => setMonths(Number(v))}
              options={RANGES.map((r) => ({ value: r.months, label: r.label }))}
            />
          </Field>
          <Button
            icon="arrow"
            block
            disabled={!rows.length}
            busy={q.isLoading}
            onPress={() => downloadCsv(`pawmap-open-data-from-${since}.csv`, rows, COLUMNS)}
          >
            Download CSV{rows.length ? ` (${num(rows.length)} rows)` : ''}
          </Button>
          <T v="caption">From {since} to today. Blank cells mean “too few to show” or “not measured”.</T>
        </Card>
      </Stack>

      <Stack style={{ marginTop: 40 }}>
        <T v="h3" accessibilityRole="header">
          Preview
        </T>
        <ErrorBox error={q.error} retry={q.refetch} />
        {q.isLoading && <Loading label="Loading open data" />}
        {q.isSuccess && !rows.length && (
          <Empty title="Nothing to share yet" icon="map">
            There isn’t enough activity in this period to publish safely. Numbers appear here as people report and survey.
          </Empty>
        )}
        {rows.length > 0 && (
          <>
            <Table columns={PREVIEW} rows={rows.slice(0, 20)} rowKey={(r) => `${r.month}-${r.area_key}`} />
            <T v="caption">
              Showing the first {Math.min(20, rows.length)} of {num(rows.length)} rows.
            </T>
          </>
        )}
      </Stack>

      <View style={{ marginTop: 40 }}>
        <Alert icon="shield">
          <AlertText>
            <AlertText style={{ fontFamily: fonts.bodyBlack }}>For researchers.</AlertText> Finer data (smaller areas, exact dates,
            case outcomes) is available to universities and health teams under a research agreement that protects the people who
            report. Reporter identities and exact locations are never shared.
          </AlertText>
        </Alert>
      </View>
    </Page>
  )
}
