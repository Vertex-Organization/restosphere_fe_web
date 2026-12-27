import * as THREE from 'three'

/**
 * Materials drawn in code (no image files to license or download): walnut grain, beige stone
 * tiles, upholstery weave and leaves. Each returns a colour map and, where it helps, a bump map
 * made from the same pattern.
 */

// Small value noise, enough for wood grain and stone.
function noise(seed: number) {
  const p = new Uint8Array(512)
  let s = seed
  for (let i = 0; i < 256; i++) p[i] = i
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647
    const j = s % (i + 1)
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i]
  const fade = (t: number) => t * t * (3 - 2 * t)
  const grid = (x: number, y: number) => p[p[x & 255] + (y & 255)] / 255
  return (x: number, y: number) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = fade(x - xi)
    const yf = fade(y - yi)
    const a = grid(xi, yi) + (grid(xi + 1, yi) - grid(xi, yi)) * xf
    const b = grid(xi, yi + 1) + (grid(xi + 1, yi + 1) - grid(xi, yi + 1)) * xf
    return a + (b - a) * yf
  }
}

function canvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return { c, g: c.getContext('2d')! }
}

function texture(c: HTMLCanvasElement, color: boolean, repeat = 1) {
  const t = new THREE.CanvasTexture(c)
  if (color) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  return t
}

/** Pixels of a greyscale field, written into colour and bump canvases at once. */
function paint(
  size: number,
  field: (x: number, y: number) => number,
  tint: (v: number) => [number, number, number],
) {
  const color = canvas(size)
  const bump = canvas(size)
  const ci = color.g.createImageData(size, size)
  const bi = bump.g.createImageData(size, size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = field(x / size, y / size)
      const [r, g, b] = tint(v)
      const i = (y * size + x) * 4
      ci.data[i] = r
      ci.data[i + 1] = g
      ci.data[i + 2] = b
      ci.data[i + 3] = 255
      bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = Math.max(0, Math.min(255, v * 255))
      bi.data[i + 3] = 255
    }
  color.g.putImageData(ci, 0, 0)
  bump.g.putImageData(bi, 0, 0)
  return { color: color.c, bump: bump.c }
}

const mix = (a: number[], b: number[], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/** Dark American walnut: long wavy grain with lighter streaks. */
export function walnutTextures(size: number) {
  const n = noise(7)
  const { color, bump } = paint(
    size,
    (x, y) => {
      const warp = n(x * 3, y * 0.6) * 2.2 + n(x * 9, y * 2) * 0.4
      const rings = Math.sin((y * 26 + warp * 6) * Math.PI)
      const fine = n(x * 220, y * 8) * 0.35
      return 0.5 + rings * 0.28 + fine - 0.15
    },
    (v) => mix([46, 28, 18], [112, 72, 44], Math.max(0, Math.min(1, v))),
  )
  return { map: texture(color, true), bumpMap: texture(bump, false) }
}

/** Large beige stone tiles with soft veining and grout, as on the floor plan. */
export function stoneTileTextures(size: number, tiles: number) {
  const n = noise(19)
  const { color, bump } = paint(
    size,
    (x, y) => {
      const tx = (x * tiles) % 1
      const ty = (y * tiles) % 1
      const grout = Math.min(tx, ty, 1 - tx, 1 - ty) < 0.012 ? 0 : 1
      const tileId = Math.floor(x * tiles) * 7 + Math.floor(y * tiles) * 13
      const vein = n(x * 18 + tileId, y * 18) * 0.6 + n(x * 70, y * 70 + tileId) * 0.25
      return grout * (0.62 + vein * 0.45 + (tileId % 5) * 0.012)
    },
    (v) =>
      v === 0
        ? [120, 104, 88]
        : mix([196, 178, 152], [232, 218, 196], Math.min(1, (v - 0.6) * 1.6)),
  )
  return { map: texture(color, true), bumpMap: texture(bump, false) }
}

/** Tight basket weave for the cream upholstery. */
export function fabricTextures(size: number) {
  const n = noise(3)
  const { color, bump } = paint(
    size,
    (x, y) => {
      const u = x * 90
      const v = y * 90
      const over = (Math.floor(u) + Math.floor(v)) % 2 === 0
      const thread = over ? Math.sin((u % 1) * Math.PI) : Math.sin((v % 1) * Math.PI)
      return 0.55 + thread * 0.35 + n(x * 40, y * 40) * 0.1
    },
    (v) => mix([206, 190, 164], [240, 230, 210], v),
  )
  return { map: texture(color, true, 2), bumpMap: texture(bump, false, 2) }
}

/** One leaf with a midrib and veins on a transparent canvas (alpha map for leaf cards). */
export function leafTexture(size: number, hue: 'tropical' | 'fern') {
  const { c, g } = canvas(size)
  g.clearRect(0, 0, size, size)
  const draw = (cx: number, cy: number, w: number, h: number, angle: number) => {
    g.save()
    g.translate(cx, cy)
    g.rotate(angle)
    const grad = g.createLinearGradient(-w, 0, w, 0)
    grad.addColorStop(0, hue === 'fern' ? '#2f5f27' : '#244d22')
    grad.addColorStop(0.5, hue === 'fern' ? '#5c9440' : '#3f7d33')
    grad.addColorStop(1, hue === 'fern' ? '#2f5f27' : '#244d22')
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(0, -h)
    g.bezierCurveTo(w, -h * 0.55, w, h * 0.45, 0, h)
    g.bezierCurveTo(-w, h * 0.45, -w, -h * 0.55, 0, -h)
    g.fill()
    g.strokeStyle = 'rgba(190,220,150,0.55)'
    g.lineWidth = size / 200
    g.beginPath()
    g.moveTo(0, -h)
    g.lineTo(0, h)
    g.stroke()
    g.lineWidth = size / 400
    for (let k = -0.7; k < 0.8; k += 0.18) {
      g.beginPath()
      g.moveTo(0, k * h)
      g.quadraticCurveTo(w * 0.4, k * h - h * 0.1, w * 0.8, k * h - h * 0.22)
      g.moveTo(0, k * h)
      g.quadraticCurveTo(-w * 0.4, k * h - h * 0.1, -w * 0.8, k * h - h * 0.22)
      g.stroke()
    }
    g.restore()
  }
  if (hue === 'fern') {
    // A frond: many small leaflets along a stem.
    g.strokeStyle = '#3b5d2a'
    g.lineWidth = size / 80
    g.beginPath()
    g.moveTo(size / 2, size)
    g.lineTo(size / 2, 0)
    g.stroke()
    for (let i = 0; i < 16; i++) {
      const y = size * (0.06 + i * 0.058)
      const len = size * 0.2 * Math.sin((i / 16) * Math.PI * 0.9 + 0.2)
      draw(size / 2 + len * 0.55, y, size * 0.035, len * 0.55, Math.PI / 2.4)
      draw(size / 2 - len * 0.55, y, size * 0.035, len * 0.55, -Math.PI / 2.4)
    }
  } else draw(size / 2, size / 2, size * 0.3, size * 0.47, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}
