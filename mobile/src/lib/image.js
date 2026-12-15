import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'

/**
 * Photos are re-encoded before upload. That drops every bit of embedded
 * metadata (including the GPS location of the phone) and shrinks the file to
 * roughly 100–200 KB, which matters on slow connections and for storage.
 * Takes an image-picker asset ({ uri, width, height }) and returns { uri, type }.
 */
export async function preparePhoto(asset, { maxSide = 1280, quality = 0.72 } = {}) {
  const w = asset.width || maxSide
  const h = asset.height || maxSide
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const actions = scale < 1 ? [{ resize: w >= h ? { width: Math.round(w * scale) } : { height: Math.round(h * scale) } }] : []
  const out = await manipulateAsync(asset.uri, actions, { compress: quality, format: SaveFormat.JPEG })
  return { uri: out.uri, type: 'image/jpeg', width: out.width, height: out.height }
}

export const extFor = (photo) => (photo.type === 'image/webp' ? 'webp' : 'jpg')
