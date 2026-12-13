// Shared bits for the PDFs. Everything here is loaded only when someone
// clicks a download button, so @react-pdf/renderer stays out of other bundles.

/** The react-pdf module, loaded on demand. */
export const loadPdf = () => import('@react-pdf/renderer')

const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

/**
 * Print colours from the design tokens. PDFs are always printed on white, so we
 * use the fixed palette tokens (not the theme roles, which flip at night).
 */
export function pdfColours() {
  return {
    ink: css('--pm-ink', 'black'),
    muted: css('--pm-teal-700', 'black'),
    line: css('--pm-teal-200', 'gray'),
    wash: css('--pm-teal-50', 'white'),
    paper: css('--pm-paper', 'white'),
    cream: css('--pm-cream', 'white'),
    accent: css('--pm-sun-300', 'gold'),
    teal: css('--pm-teal-600', 'teal'),
    pink: css('--pm-pink-400', 'pink'),
    mint: css('--pm-mint-400', 'green'),
  }
}

/** react-pdf can't read WebP, so re-encode a photo URL as a JPEG data URL. */
export async function toJpegDataUrl(url, maxSide = 900) {
  if (!url) return null
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    const bmp = await createImageBitmap(blob)
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close?.()
    return canvas.toDataURL('image/jpeg', 0.8)
  } catch {
    return null
  }
}

/** Trigger a download of a blob. */
export function saveBlob(blob, filename) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

/** Render a react-pdf document element and download it. */
export async function downloadPdf(R, doc, filename) {
  const blob = await R.pdf(doc).toBlob()
  saveBlob(blob, filename)
}
