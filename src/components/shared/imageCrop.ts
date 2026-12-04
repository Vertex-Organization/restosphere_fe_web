/** Square crop geometry in natural image pixels. Pure so it can be unit tested. */
export interface Crop {
  x: number
  y: number
  size: number
}
export type CropHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

export const CROP_OUTPUT_SIZE = 1200
export const CROP_MIN_SIZE = 64

const minSizeFor = (w: number, h: number) => Math.min(CROP_MIN_SIZE, w, h)

export function initialCrop(w: number, h: number): Crop {
  const size = Math.min(w, h)
  return { x: (w - size) / 2, y: (h - size) / 2, size }
}

export function moveCrop(crop: Crop, dx: number, dy: number, w: number, h: number): Crop {
  return {
    size: crop.size,
    x: Math.min(Math.max(crop.x + dx, 0), w - crop.size),
    y: Math.min(Math.max(crop.y + dy, 0), h - crop.size),
  }
}

export function resizeCrop(
  crop: Crop,
  handle: CropHandle,
  dx: number,
  dy: number,
  w: number,
  h: number,
): Crop {
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0
  const delta = sx && sy ? (sx * dx + sy * dy) / 2 : sx ? sx * dx : sy * dy
  const cx = crop.x + crop.size / 2
  const cy = crop.y + crop.size / 2
  const room = (s: number, pos: number, center: number, limit: number) =>
    s > 0 ? limit - pos : s < 0 ? pos + crop.size : 2 * Math.min(center, limit - center)
  const max = Math.min(room(sx, crop.x, cx, w), room(sy, crop.y, cy, h))
  const size = Math.min(Math.max(crop.size + delta, minSizeFor(w, h)), max)
  const place = (s: number, pos: number, center: number) =>
    s > 0 ? pos : s < 0 ? pos + crop.size - size : center - size / 2
  return { size, x: place(sx, crop.x, cx), y: place(sy, crop.y, cy) }
}

/** Renders the selection into a fixed-size square WebP (JPEG fallback) file. */
export function cropToFile(image: HTMLImageElement, crop: Crop, name: string): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = CROP_OUTPUT_SIZE
  const context = canvas.getContext('2d')
  if (!context) return Promise.reject(new Error('Trình duyệt không hỗ trợ xén ảnh.'))
  context.drawImage(
    image,
    crop.x,
    crop.y,
    crop.size,
    crop.size,
    0,
    0,
    CROP_OUTPUT_SIZE,
    CROP_OUTPUT_SIZE,
  )
  const base = name.replace(/\.[^.]+$/, '') || 'anh'
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(
              new File([blob], `${base}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, {
                type: blob.type,
              }),
            )
          : reject(new Error('Không xén được ảnh. Hãy thử ảnh khác.')),
      'image/webp',
      0.9,
    ),
  )
}
