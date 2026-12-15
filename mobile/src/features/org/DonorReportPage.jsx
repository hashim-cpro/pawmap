// Mirrors app/src/features/org/DonorReportPage.jsx. Change it there first, then here.
import { useState } from 'react'
import { View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { rpc, supabase } from '../../lib/supabase'
import { num, OUTCOMES, typeLabel } from '../../lib/format'
import { fonts } from '../../theme'
import { Alert, Button, Card, Empty, ErrorBox, Field, Photo, Skeleton, Stat, Stats, T, TextLink } from '../../ui'
import { H, MonthSelect, Table } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { friendly, monthDate, monthKey, monthName, useOrg } from './shared'

/** Monthly report plus the earliest public report photo for each story ("before"). */
async function loadReport(orgId, month) {
  const report = await rpc('org_monthly_report', { o: orgId, month: monthDate(month) })
  const codes = (report?.stories ?? []).map((s) => s.code)
  if (codes.length) {
    const { data } = await supabase
      .from('reports')
      .select('receipt_code, report_media(path, public_ok, graphic, created_at)')
      .in('receipt_code', codes)
    const before = new Map(
      (data ?? []).map((r) => [
        r.receipt_code,
        (r.report_media ?? [])
          .filter((m) => m.public_ok && !m.graphic)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))[0]?.path ?? null,
      ]),
    )
    report.stories = report.stories.map((s) => ({ ...s, before: before.get(s.code) ?? null }))
  }
  return report
}

export default function DonorReportPage() {
  const { org } = useOrg()
  const active = org.status === 'verified' || org.status === 'demo'
  const now = monthKey()
  const [month, setMonth] = useState(now)
  const [busy, setBusy] = useState(null)
  const [pdfError, setPdfError] = useState(null)

  const q = useQuery({
    queryKey: ['org-monthly-report', org.id, month],
    enabled: active && Boolean(month),
    queryFn: () => loadReport(org.id, month),
  })
  const r = q.data

  const run = async (kind) => {
    setBusy(kind)
    setPdfError(null)
    try {
      const pdf = await import('./pdf/reports')
      if (kind === 'donor') await pdf.downloadDonorReport(r)
      else {
        const dash = await rpc('org_dashboard', { o: org.id, months: 6 })
        await pdf.downloadComplianceReport(dash, monthName(month))
      }
    } catch (e) {
      setPdfError(friendly(e))
    } finally {
      setBusy(null)
    }
  }

  if (!active) {
    return (
      <OrgPage>
        <Empty title="Reports open once you’re vetted" icon="clock" />
      </OrgPage>
    )
  }

  return (
    <OrgPage onRefresh={q.refetch}>
      <View style={{ gap: 24 }}>
        <Card style={{ gap: 16 }}>
          <Field label="Month">
            <MonthSelect value={month} max={now} onChange={setMonth} title="Month" />
          </Field>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Button variant="sun" icon="arrow" busy={busy === 'donor'} disabled={!r || Boolean(busy)} onPress={() => run('donor')}>
              Download PDF
            </Button>
            <Button variant="ghost" icon="shield" busy={busy === 'compliance'} disabled={Boolean(busy)} onPress={() => run('compliance')}>
              Monthly compliance report
            </Button>
          </View>
          <T v="caption">
            The donor report shows your month’s work with before-and-after stories. The compliance report shows the five numbers,
            the six-month trend and how cruelty reports were handled, for officials and courts.
          </T>
          <ErrorBox error={pdfError} />
        </Card>

        {q.isLoading && <Skeleton lines={6} />}
        <ErrorBox error={friendly(q.error)} retry={q.refetch} />

        {r && (
          <View style={{ gap: 24 }}>
            <View style={{ gap: 8 }}>
              <T v="caption">Monthly impact report · {r.month}</T>
              <T v="h2" accessibilityRole="header">
                {r.org?.name}
              </T>
              {r.org?.status === 'demo' && <Alert icon="star">Sample organisation: these figures are demo data.</Alert>}
            </View>

            <Stats>
              <Stat icon="heart" value={num(r.animals_helped)} label="Animals helped" />
              <Stat icon="list" value={num(r.cases_received)} label="Cases received" />
              <Stat icon="check" value={num(r.cases_resolved)} label="Closed with an outcome" />
              <Stat icon="clock" value={r.median_accept_h == null ? '—' : `${r.median_accept_h} h`} label="Median time to accept" />
              <Stat icon="syringe" value={num(r.vaccinated)} label="Vaccinations logged" />
              <Stat icon="paw" value={num(r.neutered)} label="Neuterings logged" />
              <Stat icon="users" value={num(r.volunteer_hours)} label="Volunteer hours" />
              <Stat icon="star" value={num(r.thanks)} label="Thank-yous sent" />
            </Stats>

            {Object.keys(r.outcomes ?? {}).length > 0 && (
              <View style={{ gap: 16 }}>
                <H>Outcomes</H>
                <Table
                  cols={[
                    { label: 'Outcome', width: 220, grow: true },
                    { label: 'Cases', width: 90 },
                  ]}
                  rows={Object.entries(r.outcomes).map(([k, v]) => [OUTCOMES[k] ?? k, num(v)])}
                />
              </View>
            )}

            <View style={{ gap: 16 }}>
              <H>Stories</H>
              {(r.stories ?? []).length === 0 ? (
                <T muted>
                  No stories this month yet. When you resolve a case with a good outcome and share a photo on the public receipt, it
                  appears here.
                </T>
              ) : (
                <View style={{ gap: 12 }}>
                  {r.stories.map((s) => (
                    <Card key={s.code} style={{ gap: 12 }}>
                      <View style={{ gap: 6 }}>
                        {s.before && <Photo path={s.before} alt="Before" />}
                        {s.photo && <Photo path={s.photo} alt="After" />}
                        {!s.before && !s.photo && <T v="caption">No public photo</T>}
                      </View>
                      <View style={{ gap: 4 }}>
                        <T style={{ fontFamily: fonts.bodyBlack }}>{typeLabel(s.type, s.species)}</T>
                        <T muted>
                          {s.place || 'Place not named'} · {OUTCOMES[s.outcome] ?? s.outcome}
                        </T>
                        {s.note && <T>{s.note}</T>}
                        {s.before && s.photo && <T v="caption">Before and after</T>}
                        <TextLink to={`/r/${s.code}`} caption style={{ alignSelf: 'flex-start' }}>
                          Public receipt
                        </TextLink>
                      </View>
                    </Card>
                  ))}
                </View>
              )}
              <T v="caption">Only photos your team marked public appear. Reporters stay anonymous.</T>
            </View>
          </View>
        )}
      </View>
    </OrgPage>
  )
}
