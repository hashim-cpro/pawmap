// Monthly donor report and monthly compliance report PDFs.
// This file is imported dynamically from the Donor report screen only.
import { signedUrl } from '../../../lib/supabase'
import { OUTCOMES, ORG_KINDS, typeLabel } from '../../../lib/format'
import { downloadPdf, loadPdf, pdfColours, toJpegDataUrl } from './common'

const fileSafe = (s) =>
  String(s || 'pawmap')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
const n = (v) => (v == null ? '-' : Number(v).toLocaleString())
const p = (v) => (v == null ? 'not measured' : `${Math.round(Number(v))}%`)

function styles(R, c) {
  return R.StyleSheet.create({
    page: { padding: 40, fontSize: 10.5, color: c.ink, fontFamily: 'Helvetica', backgroundColor: c.paper },
    eyebrow: { fontSize: 9, letterSpacing: 1.5, color: c.muted },
    h1: { fontSize: 22, fontFamily: 'Helvetica-Bold', marginTop: 4 },
    h2: { fontSize: 13, fontFamily: 'Helvetica-Bold', marginTop: 18, marginBottom: 8 },
    muted: { color: c.muted },
    demo: { marginTop: 6, padding: 6, backgroundColor: c.wash, color: c.ink, fontSize: 9 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
    tile: { width: '25%', padding: 4 },
    tileIn: { borderWidth: 1.5, borderColor: c.ink, borderRadius: 8, padding: 8, backgroundColor: c.cream },
    big: { fontSize: 18, fontFamily: 'Helvetica-Bold' },
    small: { fontSize: 8.5, color: c.muted, marginTop: 2 },
    row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: c.line, paddingVertical: 4 },
    th: { fontFamily: 'Helvetica-Bold', fontSize: 8.5, color: c.muted },
    story: { flexDirection: 'row', marginBottom: 10, borderWidth: 1, borderColor: c.line, borderRadius: 8, padding: 8 },
    photo: { width: 120, height: 90, objectFit: 'cover', borderRadius: 6, marginRight: 10 },
    footer: { position: 'absolute', bottom: 24, left: 40, right: 40, fontSize: 8, color: c.muted, flexDirection: 'row', justifyContent: 'space-between' },
  })
}

function band(R, c) {
  const { View } = R
  return (
    <View style={{ flexDirection: 'row', height: 6, marginBottom: 18 }}>
      {[c.accent, c.pink, c.teal, c.mint].map((bg) => (
        <View key={bg} style={{ flex: 1, backgroundColor: bg }} />
      ))}
    </View>
  )
}

function tiles(R, s, items) {
  const { View, Text } = R
  return (
    <View style={s.grid}>
      {items.map(([value, label]) => (
        <View key={label} style={s.tile}>
          <View style={s.tileIn}>
            <Text style={s.big}>{value}</Text>
            <Text style={s.small}>{label}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}

function table(R, s, cols, rows) {
  const { View, Text } = R
  return (
    <View>
      <View style={s.row}>
        {cols.map((col) => (
          <Text key={col.label} style={[s.th, { flex: col.flex ?? 1 }]}>
            {col.label}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.row} wrap={false}>
          {cols.map((col) => (
            <Text key={col.label} style={{ flex: col.flex ?? 1 }}>
              {col.get(r)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  )
}

function footer(R, s, text) {
  const { View, Text } = R
  return (
    <View style={s.footer} fixed>
      <Text>{text}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  )
}

/** Monthly donor / impact report from org_monthly_report. */
export async function downloadDonorReport(report) {
  const R = await loadPdf()
  const { Document, Page, Text, View, Image } = R
  const c = pdfColours()
  const s = styles(R, c)
  const stories = await Promise.all(
    (report.stories ?? []).map(async (st) => ({
      ...st,
      beforeImg: st.before ? await toJpegDataUrl(await signedUrl(st.before)) : null,
      img: st.photo ? await toJpegDataUrl(await signedUrl(st.photo)) : null,
    })),
  )
  const demo = report.org?.status === 'demo'
  const outcomes = Object.entries(report.outcomes ?? {}).filter(([k]) => k && k !== 'null')

  const doc = (
    <Document title={`${report.org?.name}: ${report.month}`} author="PawMap">
      <Page size="A4" style={s.page}>
        {band(R, c)}
        <Text style={s.eyebrow}>MONTHLY IMPACT REPORT · {String(report.month).toUpperCase()}</Text>
        <Text style={s.h1}>{report.org?.name}</Text>
        <Text style={s.muted}>{ORG_KINDS[report.org?.kind] ?? ''}</Text>
        {demo && <Text style={s.demo}>Sample organisation: these figures are demo data.</Text>}

        <Text style={s.h2}>This month at a glance</Text>
        {tiles(R, s, [
            [n(report.animals_helped), 'Animals helped'],
            [n(report.cases_received), 'Cases received'],
            [n(report.cases_resolved), 'Cases closed with an outcome'],
            [report.median_accept_h == null ? '-' : `${report.median_accept_h} h`, 'Median time to accept'],
            [n(report.vaccinated), 'Vaccinations logged'],
            [n(report.neutered), 'Neuterings logged'],
            [n(report.volunteer_hours), 'Volunteer hours'],
            [n(report.thanks), 'Thank-yous sent'],
          ])}

        {outcomes.length > 0 && (
          <>
            <Text style={s.h2}>Outcomes</Text>
            {table(R, s, [
                { label: 'Outcome', flex: 3, get: (r) => OUTCOMES[r[0]] ?? r[0] },
                { label: 'Cases', get: (r) => n(r[1]) },
              ], outcomes)}
          </>
        )}

        {stories.length > 0 && (
          <>
            <Text style={s.h2}>Stories</Text>
            {stories.map((st) => (
              <View key={st.code} style={s.story} wrap={false}>
                {st.beforeImg && <Image style={s.photo} src={st.beforeImg} />}
                {st.img && <Image style={s.photo} src={st.img} />}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: 'Helvetica-Bold' }}>{typeLabel(st.type, st.species)}</Text>
                  <Text style={s.muted}>
                    {st.place || 'Place not named'} · {OUTCOMES[st.outcome] ?? st.outcome}
                  </Text>
                  {st.note && <Text style={{ marginTop: 4 }}>{st.note}</Text>}
                  {st.beforeImg && st.img && <Text style={s.small}>Before and after</Text>}
                  <Text style={s.small}>Public receipt: /r/{st.code}</Text>
                </View>
              </View>
            ))}
          </>
        )}

        <Text style={[s.small, { marginTop: 16 }]}>
          Figures come from PawMap case records. Reporters stay anonymous and exact locations are never published.
        </Text>
        {footer(R, s, `${report.org?.name} · made with PawMap`)}
      </Page>
    </Document>
  )
  await downloadPdf(R, doc, `pawmap-${fileSafe(report.org?.name)}-impact-${fileSafe(report.month)}.pdf`)
}

/** Monthly compliance report (for officials and courts) from org_dashboard. */
export async function downloadComplianceReport(dash, monthLabel) {
  const R = await loadPdf()
  const { Document, Page, Text } = R
  const c = pdfColours()
  const s = styles(R, c)
  const f = dash.five ?? {}
  const ch = dash.cruelty_handling ?? {}
  const org = dash.org ?? {}
  const today = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

  const doc = (
    <Document title={`${org.name}: compliance report ${monthLabel}`} author="PawMap">
      <Page size="A4" style={s.page}>
        {band(R, c)}
        <Text style={s.eyebrow}>MONTHLY ANIMAL BIRTH CONTROL AND RABIES COMPLIANCE REPORT</Text>
        <Text style={s.h1}>{org.name}</Text>
        <Text style={s.muted}>
          {ORG_KINDS[org.kind] ?? ''} · {monthLabel} · generated {today} · {dash.areas} area{dash.areas === 1 ? '' : 's'} in coverage
        </Text>
        {org.status === 'demo' && <Text style={s.demo}>Sample organisation: these figures are demo data.</Text>}

        <Text style={s.h2}>1. The five numbers</Text>
        {tiles(R, s, [
            [p(f.coverage), 'Dogs vaccinated (target 70%)'],
            [f.dogs_per_km ?? '-', 'Dogs per km walked'],
            [n(f.vaccinated_12m), 'Vaccinated, 12 months'],
            [n(f.neutered_12m), 'Neutered, 12 months'],
            [n(f.bites_30d), 'Bites, 30 days'],
            [n(f.rabies_30d), 'Possible rabies, 30 days'],
            [f.median_accept_h == null ? '-' : `${f.median_accept_h} h`, 'Median response time'],
            [f.resolution_rate == null ? '-' : `${f.resolution_rate}%`, `Cases resolved (of ${n(f.cases_30d ?? 0)})`],
          ])}

        <Text style={s.h2}>2. Monthly trend</Text>
        {table(R, s, [
            { label: 'Month', get: (r) => r.month },
            { label: 'Coverage', get: (r) => p(r.coverage) },
            { label: 'Vaccinated', get: (r) => n(r.vaccinated) },
            { label: 'Neutered', get: (r) => n(r.neutered) },
            { label: 'Bites', get: (r) => n(r.bites) },
            { label: 'Rabies?', get: (r) => n(r.rabies) },
            { label: 'Cruelty', get: (r) => n(r.cruelty) },
            { label: 'Resolved', get: (r) => n(r.resolved) },
            { label: 'Accept (h)', get: (r) => (r.median_accept_h == null ? '-' : r.median_accept_h) },
          ], dash.series ?? [])}

        <Text style={s.h2}>3. Cruelty and culling reports (last 90 days)</Text>
        {tiles(R, s, [
            [n(ch.reported), 'Reported'],
            [n(ch.accepted), 'Taken up by a team'],
            [n(ch.resolved), 'Closed with an outcome'],
            [n((ch.reported ?? 0) - (ch.accepted ?? 0)), 'Not yet taken up'],
          ])}
        <Text style={[s.small, { marginTop: 6 }]}>
          Each cruelty report is held as timestamped evidence with location and photos, available to legal partners under
          a data-sharing agreement.
        </Text>

        <Text style={s.h2}>4. Method</Text>
        <Text>
          Coverage is the share of street dogs seen on volunteer survey walks that carry a vaccination mark (ear-notch or
          collar) in the last 12 months; it is shown only once at least 10 dogs have been checked. Vaccinations and
          neuterings are logged by field teams with GPS and by responders closing cases. Bites and possible rabies are
          resident reports. Response time is the median hours from report to a team accepting the case.
        </Text>
        <Text style={[s.small, { marginTop: 10 }]}>
          PawMap data is shared for humane animal birth control and rabies prevention only. It must never be used for
          culling. Reporter identities are never included.
        </Text>
        {footer(R, s, `${org.name} · compliance report · made with PawMap`)}
      </Page>
    </Document>
  )
  await downloadPdf(R, doc, `pawmap-${fileSafe(org.name)}-compliance-${fileSafe(monthLabel)}.pdf`)
}
