// One-page volunteer-hours certificate. Everything loads on demand.
import { createElement as h } from 'react'
import { downloadPdf, loadPdf, pdfColours } from './common'

const fileSafe = (s) =>
  String(s || 'volunteer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'volunteer'

/**
 * Build and download a certificate.
 * @param {{ name: string, hours: number, orgName?: string, issuedOn?: string | Date }} args
 */
export async function downloadCertificate({ name, hours, orgName, issuedOn }) {
  const R = await loadPdf()
  const { Document, Page, Text, View, StyleSheet } = R
  const c = pdfColours()
  const when = new Date(issuedOn || Date.now()).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
  const hrs = Math.round(Number(hours || 0) * 10) / 10

  const s = StyleSheet.create({
    page: { padding: 36, backgroundColor: c.cream, color: c.ink, fontFamily: 'Helvetica' },
    frame: {
      flex: 1,
      borderWidth: 4,
      borderColor: c.ink,
      borderRadius: 18,
      padding: 40,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.paper,
    },
    band: { flexDirection: 'row', width: 160, height: 8, marginBottom: 24 },
    eyebrow: { fontSize: 12, letterSpacing: 2, color: c.muted, marginBottom: 10 },
    title: { fontSize: 34, fontFamily: 'Helvetica-Bold', marginBottom: 24, textAlign: 'center' },
    line: { fontSize: 14, color: c.muted, marginBottom: 8, textAlign: 'center' },
    name: { fontSize: 30, fontFamily: 'Helvetica-Bold', marginVertical: 10, textAlign: 'center' },
    hours: { fontSize: 22, fontFamily: 'Helvetica-Bold', color: c.teal, marginVertical: 10 },
    footer: { marginTop: 32, flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
    small: { fontSize: 10, color: c.muted },
    sig: { borderTopWidth: 1, borderTopColor: c.ink, paddingTop: 4, width: 200, fontSize: 10, color: c.muted },
  })

  const doc = h(
    Document,
    { title: `Volunteer certificate: ${name}`, author: 'PawMap' },
    h(
      Page,
      { size: 'A4', orientation: 'landscape', style: s.page },
      h(
        View,
        { style: s.frame },
        h(
          View,
          { style: s.band },
          ...[c.accent, c.pink, c.teal, c.mint].map((bg, i) => h(View, { key: i, style: { flex: 1, backgroundColor: bg } })),
        ),
        h(Text, { style: s.eyebrow }, 'PAWMAP'),
        h(Text, { style: s.title }, 'Certificate of volunteering'),
        h(Text, { style: s.line }, 'This is to thank'),
        h(Text, { style: s.name }, name || 'Volunteer'),
        h(Text, { style: s.line }, 'for giving their time to help street animals and their community'),
        h(Text, { style: s.hours }, `${hrs} hour${hrs === 1 ? '' : 's'}`),
        h(Text, { style: s.line }, orgName ? `signed off by ${orgName}` : 'recorded and signed off on PawMap'),
        h(
          View,
          { style: s.footer },
          h(Text, { style: s.small }, `Issued ${when}`),
          h(Text, { style: s.sig }, orgName ? `For ${orgName}` : 'PawMap'),
        ),
      ),
    ),
  )

  await downloadPdf(R, doc, `pawmap-certificate-${fileSafe(name)}.pdf`)
}
