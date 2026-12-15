// Monthly donor report and monthly compliance report PDFs.
// Mirrors app/src/features/org/pdf/reports.jsx (same sections, words and
// colours), written as HTML for expo-print.
import { signedUrl } from '../../../lib/supabase'
import { OUTCOMES, ORG_KINDS, typeLabel } from '../../../lib/format'
import { bandHtml, documentHtml, downloadPdf, esc, pdfColours, toDataUrl } from './common'

const fileSafe = (s) =>
  String(s || 'pawmap')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
const n = (v) => (v == null ? '-' : Number(v).toLocaleString())
const p = (v) => (v == null ? 'not measured' : `${Math.round(Number(v))}%`)

function css(c) {
  return `
  body { font-size: 10.5px; color: ${c.ink}; background: ${c.paper}; }
  .eyebrow { font-size: 9px; letter-spacing: 1.5px; color: ${c.muted}; font-weight: 700; }
  .h1 { font-family: 'Fredoka', Helvetica, sans-serif; font-weight: 700; font-size: 22px; margin-top: 4px; }
  .h2 { font-family: 'Fredoka', Helvetica, sans-serif; font-weight: 600; font-size: 13px; margin: 18px 0 8px; }
  .muted { color: ${c.muted}; }
  .demo { margin-top: 6px; padding: 6px; background: ${c.wash}; color: ${c.ink}; font-size: 9px; }
  .grid { display: flex; flex-wrap: wrap; margin: 0 -4px; }
  .tile { width: 25%; padding: 4px; }
  .tileIn { border: 1.5px solid ${c.ink}; border-radius: 8px; padding: 8px; background: ${c.cream}; height: 100%; }
  .big { font-family: 'Fredoka', Helvetica, sans-serif; font-weight: 700; font-size: 18px; }
  .small { font-size: 8.5px; color: ${c.muted}; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 4px 0; border-bottom: 0.75px solid ${c.line}; vertical-align: top; }
  th { font-weight: 800; font-size: 8.5px; color: ${c.muted}; }
  tr { page-break-inside: avoid; }
  .story { display: flex; margin-bottom: 10px; border: 1px solid ${c.line}; border-radius: 8px; padding: 8px; page-break-inside: avoid; }
  .photo { width: 120px; height: 90px; object-fit: cover; border-radius: 6px; margin-right: 10px; }
  .footer { margin-top: 24px; font-size: 8px; color: ${c.muted}; display: flex; justify-content: space-between; }
  .tiles, .tile { page-break-inside: avoid; }
  `
}

function tiles(items) {
  return `<div class="grid tiles">${items
    .map(
      ([value, label]) =>
        `<div class="tile"><div class="tileIn"><div class="big">${esc(value)}</div><div class="small">${esc(label)}</div></div></div>`,
    )
    .join('')}</div>`
}

function table(cols, rows) {
  const head = `<tr>${cols.map((col) => `<th>${esc(col.label)}</th>`).join('')}</tr>`
  const body = rows.map((r) => `<tr>${cols.map((col) => `<td>${esc(col.get(r))}</td>`).join('')}</tr>`).join('')
  // Column widths in proportion to `flex`, like the react-pdf rows.
  const total = cols.reduce((s, col) => s + (col.flex ?? 1), 0)
  const colgroup = `<colgroup>${cols.map((col) => `<col style="width:${(((col.flex ?? 1) / total) * 100).toFixed(2)}%" />`).join('')}</colgroup>`
  return `<table>${colgroup}<thead>${head}</thead><tbody>${body}</tbody></table>`
}

// react-pdf repeats this on every page with "Page x of y"; printed HTML can't
// number pages, so it closes the document instead.
function footer(text) {
  return `<div class="footer"><span>${esc(text)}</span></div>`
}

/** Monthly donor / impact report from org_monthly_report. */
export async function downloadDonorReport(report) {
  const c = pdfColours()
  const stories = await Promise.all(
    (report.stories ?? []).map(async (st) => ({
      ...st,
      beforeImg: st.before ? await toDataUrl(await signedUrl(st.before)) : null,
      img: st.photo ? await toDataUrl(await signedUrl(st.photo)) : null,
    })),
  )
  const demo = report.org?.status === 'demo'
  const outcomes = Object.entries(report.outcomes ?? {}).filter(([k]) => k && k !== 'null')

  const body = `
    ${bandHtml(c)}
    <div class="eyebrow">MONTHLY IMPACT REPORT · ${esc(String(report.month).toUpperCase())}</div>
    <div class="h1">${esc(report.org?.name)}</div>
    <div class="muted">${esc(ORG_KINDS[report.org?.kind] ?? '')}</div>
    ${demo ? '<div class="demo">Sample organisation: these figures are demo data.</div>' : ''}

    <div class="h2">This month at a glance</div>
    ${tiles([
      [n(report.animals_helped), 'Animals helped'],
      [n(report.cases_received), 'Cases received'],
      [n(report.cases_resolved), 'Cases closed with an outcome'],
      [report.median_accept_h == null ? '-' : `${report.median_accept_h} h`, 'Median time to accept'],
      [n(report.vaccinated), 'Vaccinations logged'],
      [n(report.neutered), 'Neuterings logged'],
      [n(report.volunteer_hours), 'Volunteer hours'],
      [n(report.thanks), 'Thank-yous sent'],
    ])}

    ${
      outcomes.length > 0
        ? `<div class="h2">Outcomes</div>${table(
            [
              { label: 'Outcome', flex: 3, get: (r) => OUTCOMES[r[0]] ?? r[0] },
              { label: 'Cases', get: (r) => n(r[1]) },
            ],
            outcomes,
          )}`
        : ''
    }

    ${
      stories.length > 0
        ? `<div class="h2">Stories</div>${stories
            .map(
              (st) => `
        <div class="story">
          ${st.beforeImg ? `<img class="photo" src="${st.beforeImg}" />` : ''}
          ${st.img ? `<img class="photo" src="${st.img}" />` : ''}
          <div style="flex:1">
            <div style="font-weight:800">${esc(typeLabel(st.type, st.species))}</div>
            <div class="muted">${esc(st.place || 'Place not named')} · ${esc(OUTCOMES[st.outcome] ?? st.outcome)}</div>
            ${st.note ? `<div style="margin-top:4px">${esc(st.note)}</div>` : ''}
            ${st.beforeImg && st.img ? '<div class="small">Before and after</div>' : ''}
            <div class="small">Public receipt: /r/${esc(st.code)}</div>
          </div>
        </div>`,
            )
            .join('')}`
        : ''
    }

    <div class="small" style="margin-top:16px">
      Figures come from PawMap case records. Reporters stay anonymous and exact locations are never published.
    </div>
    ${footer(`${report.org?.name} · made with PawMap`)}
  `
  const html = documentHtml({ title: `${report.org?.name}: ${report.month}`, body, css: css(c) })
  await downloadPdf(html, `pawmap-${fileSafe(report.org?.name)}-impact-${fileSafe(report.month)}.pdf`)
}

/** Monthly compliance report (for officials and courts) from org_dashboard. */
export async function downloadComplianceReport(dash, monthLabel) {
  const c = pdfColours()
  const f = dash.five ?? {}
  const ch = dash.cruelty_handling ?? {}
  const org = dash.org ?? {}
  const today = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

  const body = `
    ${bandHtml(c)}
    <div class="eyebrow">MONTHLY ANIMAL BIRTH CONTROL AND RABIES COMPLIANCE REPORT</div>
    <div class="h1">${esc(org.name)}</div>
    <div class="muted">${esc(
      `${ORG_KINDS[org.kind] ?? ''} · ${monthLabel} · generated ${today} · ${dash.areas} area${dash.areas === 1 ? '' : 's'} in coverage`,
    )}</div>
    ${org.status === 'demo' ? '<div class="demo">Sample organisation: these figures are demo data.</div>' : ''}

    <div class="h2">1. The five numbers</div>
    ${tiles([
      [p(f.coverage), 'Dogs vaccinated (target 70%)'],
      [f.dogs_per_km ?? '-', 'Dogs per km walked'],
      [n(f.vaccinated_12m), 'Vaccinated, 12 months'],
      [n(f.neutered_12m), 'Neutered, 12 months'],
      [n(f.bites_30d), 'Bites, 30 days'],
      [n(f.rabies_30d), 'Possible rabies, 30 days'],
      [f.median_accept_h == null ? '-' : `${f.median_accept_h} h`, 'Median response time'],
      [f.resolution_rate == null ? '-' : `${f.resolution_rate}%`, `Cases resolved (of ${n(f.cases_30d ?? 0)})`],
    ])}

    <div class="h2">2. Monthly trend</div>
    ${table(
      [
        { label: 'Month', get: (r) => r.month },
        { label: 'Coverage', get: (r) => p(r.coverage) },
        { label: 'Vaccinated', get: (r) => n(r.vaccinated) },
        { label: 'Neutered', get: (r) => n(r.neutered) },
        { label: 'Bites', get: (r) => n(r.bites) },
        { label: 'Rabies?', get: (r) => n(r.rabies) },
        { label: 'Cruelty', get: (r) => n(r.cruelty) },
        { label: 'Resolved', get: (r) => n(r.resolved) },
        { label: 'Accept (h)', get: (r) => (r.median_accept_h == null ? '-' : r.median_accept_h) },
      ],
      dash.series ?? [],
    )}

    <div class="h2">3. Cruelty and culling reports (last 90 days)</div>
    ${tiles([
      [n(ch.reported), 'Reported'],
      [n(ch.accepted), 'Taken up by a team'],
      [n(ch.resolved), 'Closed with an outcome'],
      [n((ch.reported ?? 0) - (ch.accepted ?? 0)), 'Not yet taken up'],
    ])}
    <div class="small" style="margin-top:6px">
      Each cruelty report is held as timestamped evidence with location and photos, available to legal partners under a
      data-sharing agreement.
    </div>

    <div class="h2">4. Method</div>
    <div>
      Coverage is the share of street dogs seen on volunteer survey walks that carry a vaccination mark (ear-notch or
      collar) in the last 12 months; it is shown only once at least 10 dogs have been checked. Vaccinations and
      neuterings are logged by field teams with GPS and by responders closing cases. Bites and possible rabies are
      resident reports. Response time is the median hours from report to a team accepting the case.
    </div>
    <div class="small" style="margin-top:10px">
      PawMap data is shared for humane animal birth control and rabies prevention only. It must never be used for
      culling. Reporter identities are never included.
    </div>
    ${footer(`${org.name} · compliance report · made with PawMap`)}
  `
  const html = documentHtml({ title: `${org.name}: compliance report ${monthLabel}`, body, css: css(c) })
  await downloadPdf(html, `pawmap-${fileSafe(org.name)}-compliance-${fileSafe(monthLabel)}.pdf`)
}
