import { useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { rpc, supabase } from '../../lib/supabase'
import { num, OUTCOMES, typeLabel } from '../../lib/format'
import { Alert, Button, Card, Empty, ErrorBox, Field, Input, Photo, Skeleton, Stat } from '../../ui'
import { friendly, monthDate, monthKey, monthName } from './shared'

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
  const { org } = useOutletContext()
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

  if (!active) return <Empty title="Reports open once you’re vetted" icon="clock" />

  return (
    <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
      <Card className="pm-stack pm-no-print">
        <div className="pm-cluster" style={{ alignItems: 'end' }}>
          <Field label="Month" htmlFor="rep-month">
            <Input id="rep-month" type="month" value={month} max={now} onChange={(e) => setMonth(e.target.value)} />
          </Field>
          <Button variant="sun" icon="arrow" busy={busy === 'donor'} disabled={!r || Boolean(busy)} onClick={() => run('donor')}>
            Download PDF
          </Button>
          <Button variant="ghost" icon="shield" busy={busy === 'compliance'} disabled={Boolean(busy)} onClick={() => run('compliance')}>
            Monthly compliance report
          </Button>
        </div>
        <p className="pm-caption pm-muted">
          The donor report shows your month’s work with before-and-after stories. The compliance report shows the five
          numbers, the six-month trend and how cruelty reports were handled, for officials and courts.
        </p>
        <ErrorBox error={pdfError} />
      </Card>

      {q.isLoading && <Skeleton lines={6} />}
      <ErrorBox error={friendly(q.error)} retry={q.refetch} />

      {r && (
        <article className="pm-stack pm-report-sheet" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
          <header>
            <span className="pm-caption">Monthly impact report · {r.month}</span>
            <h2 className="pm-h2">{r.org?.name}</h2>
            {r.org?.status === 'demo' && <Alert icon="star">Sample organisation: these figures are demo data.</Alert>}
          </header>

          <div className="pm-stats">
            <Stat icon="heart" value={num(r.animals_helped)} label="Animals helped" />
            <Stat icon="list" value={num(r.cases_received)} label="Cases received" />
            <Stat icon="check" value={num(r.cases_resolved)} label="Closed with an outcome" />
            <Stat icon="clock" value={r.median_accept_h == null ? '—' : `${r.median_accept_h} h`} label="Median time to accept" />
            <Stat icon="syringe" value={num(r.vaccinated)} label="Vaccinations logged" />
            <Stat icon="paw" value={num(r.neutered)} label="Neuterings logged" />
            <Stat icon="users" value={num(r.volunteer_hours)} label="Volunteer hours" />
            <Stat icon="star" value={num(r.thanks)} label="Thank-yous sent" />
          </div>

          {Object.keys(r.outcomes ?? {}).length > 0 && (
            <section>
              <h3 className="pm-h4 pm-section__title">Outcomes</h3>
              <div className="pm-table-wrap">
                <table className="pm-table">
                  <thead>
                    <tr>
                      <th scope="col">Outcome</th>
                      <th scope="col">Cases</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(r.outcomes).map(([k, v]) => (
                      <tr key={k}>
                        <td>{OUTCOMES[k] ?? k}</td>
                        <td>{num(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section>
            <h3 className="pm-h4 pm-section__title">Stories</h3>
            {(r.stories ?? []).length === 0 ? (
              <p className="pm-muted">
                No stories this month yet. When you resolve a case with a good outcome and share a photo on the public
                receipt, it appears here.
              </p>
            ) : (
              <ul className="pm-list">
                {r.stories.map((s) => (
                  <li key={s.code} className="pm-card pm-story">
                    <div className="pm-stack" style={{ '--pm-stack-gap': '6px' }}>
                      {s.before && <Photo path={s.before} alt="Before" />}
                      {s.photo && <Photo path={s.photo} alt="After" />}
                      {!s.before && !s.photo && <span className="pm-caption pm-muted">No public photo</span>}
                    </div>
                    <div className="pm-stack" style={{ '--pm-stack-gap': '4px' }}>
                      <b>{typeLabel(s.type, s.species)}</b>
                      <span className="pm-muted">
                        {s.place || 'Place not named'} · {OUTCOMES[s.outcome] ?? s.outcome}
                      </span>
                      {s.note && <p>{s.note}</p>}
                      {s.before && s.photo && <span className="pm-caption">Before and after</span>}
                      <Link to={`/r/${s.code}`} className="pm-caption">
                        Public receipt
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="pm-caption pm-muted" style={{ marginTop: 8 }}>
              Only photos your team marked public appear. Reporters stay anonymous.
            </p>
          </section>
        </article>
      )}
    </div>
  )
}
