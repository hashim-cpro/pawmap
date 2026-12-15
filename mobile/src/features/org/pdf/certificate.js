// One-page volunteer-hours certificate (A4 landscape).
// Mirrors app/src/features/org/pdf/certificate.js, written as HTML for expo-print.
import { bandHtml, documentHtml, downloadPdf, esc, pdfColours } from './common'

const fileSafe = (s) =>
  String(s || 'volunteer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'volunteer'

/**
 * Build a certificate and open the share sheet.
 * @param {{ name: string, hours: number, orgName?: string, issuedOn?: string | Date }} args
 */
export async function downloadCertificate({ name, hours, orgName, issuedOn }) {
  const c = pdfColours()
  const when = new Date(issuedOn || Date.now()).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
  const hrs = Math.round(Number(hours || 0) * 10) / 10
  const margin = 36

  const css = `
  html, body { height: 100%; background: ${c.cream}; color: ${c.ink}; }
  .frame {
    height: ${595 - margin * 2}px; border: 4px solid ${c.ink}; border-radius: 18px; padding: 40px; background: ${c.paper};
    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
  }
  .eyebrow { font-size: 12px; letter-spacing: 2px; color: ${c.muted}; margin-bottom: 10px; font-weight: 700; }
  .title { font-family: 'Fredoka', Helvetica, sans-serif; font-weight: 700; font-size: 34px; margin-bottom: 24px; }
  .line { font-size: 14px; color: ${c.muted}; margin-bottom: 8px; }
  .name { font-family: 'Fredoka', Helvetica, sans-serif; font-weight: 700; font-size: 30px; margin: 10px 0; }
  .hours { font-family: 'Fredoka', Helvetica, sans-serif; font-weight: 700; font-size: 22px; color: ${c.teal}; margin: 10px 0; }
  .footer { margin-top: 32px; display: flex; justify-content: space-between; align-items: flex-end; width: 100%; }
  .small { font-size: 10px; color: ${c.muted}; }
  .sig { border-top: 1px solid ${c.ink}; padding-top: 4px; width: 200px; font-size: 10px; color: ${c.muted}; text-align: left; }
  `

  const body = `
    <div class="frame">
      ${bandHtml(c, 8, 160).replace('margin-bottom:18px', 'margin-bottom:24px')}
      <div class="eyebrow">PAWMAP</div>
      <div class="title">Certificate of volunteering</div>
      <div class="line">This is to thank</div>
      <div class="name">${esc(name || 'Volunteer')}</div>
      <div class="line">for giving their time to help street animals and their community</div>
      <div class="hours">${hrs} hour${hrs === 1 ? '' : 's'}</div>
      <div class="line">${esc(orgName ? `signed off by ${orgName}` : 'recorded and signed off on PawMap')}</div>
      <div class="footer">
        <span class="small">Issued ${esc(when)}</span>
        <span class="sig">${esc(orgName ? `For ${orgName}` : 'PawMap')}</span>
      </div>
    </div>
  `
  const html = documentHtml({ title: `Volunteer certificate: ${name}`, body, css, landscape: true, margin })
  await downloadPdf(html, `pawmap-certificate-${fileSafe(name)}.pdf`, { landscape: true, margin })
}
