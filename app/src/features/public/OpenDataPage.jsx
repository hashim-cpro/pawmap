import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { rpc } from '../../lib/supabase'
import { downloadCsv, num } from '../../lib/format'
import { Alert, Button, Card, Empty, ErrorBox, Field, Loading, Page, PageHeader, Select } from '../../ui'

const COLUMNS = [
  'month', 'area_key', 'lat', 'lng', 'country_code', 'reports', 'bites', 'rabies_suspect', 'litters',
  'dogs_surveyed', 'coverage', 'vaccinated', 'neutered', 'animals_helped',
]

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
    <Page>
      <PageHeader eyebrow="Open data" title="Street animal numbers, free to use">
        Counts by area and month, for researchers, journalists, health teams and anyone who wants to help.
      </PageHeader>

      <section className="pm-section pm-two-col">
        <Card className="pm-stack">
          <h2 className="pm-h3">What’s in it</h2>
          <ul className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)', paddingInlineStart: 'var(--pm-space-5)' }}>
            <li>One row per area (a hexagon about 500 m across) per month.</li>
            <li>Reports, bites, possible rabies, litters, dogs counted on survey walks, vaccination coverage, vaccinations, neuters and animals helped.</li>
            <li>Area centres are rounded to about 1 km, so no row points at a street or a home.</li>
            <li>Report counts under 3 are left blank, so a single report can’t be traced to a person.</li>
            <li>Coverage is blank until at least 10 dogs were checked for a vaccination mark.</li>
            <li>Cruelty reports are never listed by place; they only count towards an area’s total. The last 24 hours are left out.</li>
          </ul>
          <p className="pm-body-sm pm-muted">
            Licence: <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Use it freely and
            credit “PawMap contributors”.
          </p>
        </Card>

        <Card className="pm-stack">
          <h2 className="pm-h3">Download</h2>
          <Field label="Period" htmlFor="od-range">
            <Select id="od-range" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
              {RANGES.map((r) => (
                <option key={r.months} value={r.months}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            icon="arrow"
            block
            disabled={!rows.length}
            busy={q.isLoading}
            onClick={() => downloadCsv(`pawmap-open-data-from-${since}.csv`, rows, COLUMNS)}
          >
            Download CSV{rows.length ? ` (${num(rows.length)} rows)` : ''}
          </Button>
          <p className="pm-caption pm-muted">From {since} to today. Blank cells mean “too few to show” or “not measured”.</p>
        </Card>
      </section>

      <section className="pm-section pm-stack">
        <h2 className="pm-h3">Preview</h2>
        <ErrorBox error={q.error} retry={q.refetch} />
        {q.isLoading && <Loading label="Loading open data" />}
        {q.isSuccess && !rows.length && (
          <Empty title="Nothing to share yet" icon="map">
            There isn’t enough activity in this period to publish safely. Numbers appear here as people report and survey.
          </Empty>
        )}
        {rows.length > 0 && (
          <>
            <div className="pm-table-wrap">
              <table className="pm-table">
                <thead>
                  <tr>
                    {COLUMNS.map((c) => (
                      <th key={c} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 20).map((r) => (
                    <tr key={`${r.month}-${r.area_key}`}>
                      {COLUMNS.map((c) => (
                        <td key={c}>{r[c] ?? ''}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="pm-caption pm-muted">
              Showing the first {Math.min(20, rows.length)} of {num(rows.length)} rows.
            </p>
          </>
        )}
      </section>

      <section className="pm-section">
        <Alert icon="shield">
          <b>For researchers.</b> Finer data (smaller areas, exact dates, case outcomes) is available to universities and health
          teams under a research agreement that protects the people who report. Reporter identities and exact locations are
          never shared.
        </Alert>
      </section>
    </Page>
  )
}
