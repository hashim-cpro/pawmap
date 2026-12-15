// Shared bits for the PDFs. The web renders them with @react-pdf/renderer;
// on the phone we write the same document as HTML, print it to a PDF with
// expo-print and open the share sheet. Mirrors app/src/features/org/pdf/common.js.
import { palette } from '../../../theme/tokens'

/**
 * Print colours. PDFs are always printed on white, so we use the fixed
 * palette (not the theme roles, which flip at night).
 */
export function pdfColours() {
  return {
    ink: palette.ink,
    muted: palette.teal700,
    line: palette.teal200,
    wash: palette.teal50,
    paper: palette.paper,
    cream: palette.cream,
    accent: palette.sun300,
    teal: palette.teal600,
    pink: palette.pink400,
    mint: palette.mint400,
  }
}

/** Escape text for HTML. */
export const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/**
 * Fetch a (signed) photo URL and inline it as a data URL, so the printer
 * doesn't have to load it while it lays out the page.
 */
export async function toDataUrl(url) {
  if (!url) return null
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

/** The four-colour brand strip at the top of every PDF. */
export function bandHtml(c, height = 6, width) {
  const cells = [c.accent, c.pink, c.teal, c.mint].map((bg) => `<div style="flex:1;background:${bg}"></div>`).join('')
  return `<div style="display:flex;height:${height}px;${width ? `width:${width}px;` : ''}margin-bottom:18px">${cells}</div>`
}

/** A whole HTML document in the brand fonts, sized for A4. */
export function documentHtml({ title, body, css = '', landscape = false, margin = 40 }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet" />
<style>
  @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: ${margin}px; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: 'Nunito', Helvetica, Arial, sans-serif; }
  h1, h2, h3, .display { font-family: 'Fredoka', Helvetica, Arial, sans-serif; font-weight: 600; margin: 0; }
  ${css}
</style>
</head>
<body>${body}</body>
</html>`
}

/**
 * Print HTML to a PDF named `filename` and open the share sheet. `margin`
 * must match the one given to documentHtml (iOS takes it from here, Android
 * from the @page rule).
 */
export async function downloadPdf(html, filename, { landscape = false, margin = 40 } = {}) {
  const Print = await import('expo-print')
  const Sharing = await import('expo-sharing')
  const size = landscape ? { width: 842, height: 595 } : { width: 595, height: 842 }
  const { uri } = await Print.printToFileAsync({ html, ...size, margins: { left: margin, top: margin, right: margin, bottom: margin } })
  let out = uri
  try {
    const { File, Paths } = await import('expo-file-system')
    const dest = new File(Paths.cache, filename)
    if (dest.exists) dest.delete()
    new File(uri).copy(dest)
    out = dest.uri
  } catch {
    /* keep the printer's own file name */
  }
  await Sharing.shareAsync(out, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: filename })
}
