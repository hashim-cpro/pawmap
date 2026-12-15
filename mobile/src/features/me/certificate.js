// One-page volunteer-hours certificate, the phone version of
// app/src/features/org/pdf/certificate.js (react-pdf there, expo-print here).
// Same layout and wording; printed on white with the fixed brand palette.
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { File, Paths } from 'expo-file-system'
import { palette } from '../../theme'

const fileSafe = (s) =>
  String(s || 'volunteer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'volunteer'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])

/**
 * Build the certificate PDF and open the share sheet (save to Files, email, print…).
 * @param {{ name: string, hours: number, orgName?: string, issuedOn?: string | Date }} args
 */
export async function downloadCertificate({ name, hours, orgName, issuedOn }) {
  const c = {
    ink: palette.ink,
    muted: palette.teal700,
    paper: palette.paper,
    cream: palette.cream,
    accent: palette.sun300,
    teal: palette.teal600,
    pink: palette.pink400,
    mint: palette.mint400,
  }
  const when = new Date(issuedOn || Date.now()).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
  const hrs = Math.round(Number(hours || 0) * 10) / 10

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>Volunteer certificate: ${esc(name)}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  html, body { margin: 0; padding: 0; }
  body { width: 842pt; height: 595pt; box-sizing: border-box; padding: 36pt; background: ${c.cream}; color: ${c.ink}; font-family: Helvetica, Arial, sans-serif; }
  .frame { box-sizing: border-box; height: 100%; border: 4pt solid ${c.ink}; border-radius: 18pt; padding: 40pt; background: ${c.paper};
    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .band { display: flex; width: 160pt; height: 8pt; margin-bottom: 24pt; }
  .band span { flex: 1; }
  .eyebrow { font-size: 12pt; letter-spacing: 2pt; color: ${c.muted}; margin-bottom: 10pt; }
  .title { font-size: 34pt; font-weight: bold; margin-bottom: 24pt; }
  .line { font-size: 14pt; color: ${c.muted}; margin-bottom: 8pt; }
  .name { font-size: 30pt; font-weight: bold; margin: 10pt 0; }
  .hours { font-size: 22pt; font-weight: bold; color: ${c.teal}; margin: 10pt 0; }
  .footer { margin-top: 32pt; display: flex; justify-content: space-between; align-items: flex-end; width: 100%; }
  .small { font-size: 10pt; color: ${c.muted}; }
  .sig { border-top: 1pt solid ${c.ink}; padding-top: 4pt; width: 200pt; font-size: 10pt; color: ${c.muted}; text-align: left; }
</style></head>
<body><div class="frame">
  <div class="band">${[c.accent, c.pink, c.teal, c.mint].map((bg) => `<span style="background:${bg}"></span>`).join('')}</div>
  <div class="eyebrow">PAWMAP</div>
  <div class="title">Certificate of volunteering</div>
  <div class="line">This is to thank</div>
  <div class="name">${esc(name || 'Volunteer')}</div>
  <div class="line">for giving their time to help street animals and their community</div>
  <div class="hours">${hrs} hour${hrs === 1 ? '' : 's'}</div>
  <div class="line">${orgName ? `signed off by ${esc(orgName)}` : 'recorded and signed off on PawMap'}</div>
  <div class="footer">
    <div class="small">Issued ${esc(when)}</div>
    <div class="sig">${orgName ? `For ${esc(orgName)}` : 'PawMap'}</div>
  </div>
</div></body></html>`

  const { uri } = await Print.printToFileAsync({ html, width: 842, height: 595 })
  // Give the file a readable name, like the web download.
  const filename = `pawmap-certificate-${fileSafe(name)}.pdf`
  let shareUri = uri
  try {
    const dest = new File(Paths.cache, filename)
    if (dest.exists) dest.delete()
    await new File(uri).move(dest)
    shareUri = dest.uri
  } catch {
    /* keep the generated name */
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing isn’t available on this phone.')
  await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: filename })
}
