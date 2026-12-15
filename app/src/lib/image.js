/**
 * Photos are re-drawn through a canvas before upload. That drops every bit of
 * embedded metadata (including the GPS location of the phone) and shrinks the
 * file to roughly 100–200 KB, which matters on slow connections and for
 * Supabase's free storage.
 */
export async function preparePhoto(file, { maxSide = 1280, quality = 0.72 } = {}) {
  const bitmap = await loadBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close?.()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
  if (blob && blob.type === 'image/webp') return blob
  // Safari can't encode WebP; JPEG from canvas also carries no EXIF.
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      /* fall through */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const extFor = (blob) => (blob.type === 'image/webp' ? 'webp' : 'jpg')
