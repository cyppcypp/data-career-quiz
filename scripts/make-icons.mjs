// Dessine l'icône de l'app (3 barres montantes + un point) et l'écrit en PNG,
// sans dépendance : pixels calculés à la main, compressés avec zlib.
// Usage : npm run icons  → public/icons/icon-180.png, icon-192.png, icon-512.png
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'

const BG = [0x11, 0x11, 0x14]
const ACCENT = [0x0a, 0x84, 0xff]
const TEXT = [0xf5, 0xf5, 0xf7]

// Formes en coordonnées 0..1 (l'iPhone arrondit lui-même les coins de l'icône)
const W = 0.16, GAP = 0.05, X0 = (1 - (3 * W + 2 * GAP)) / 2, BASE = 0.78
const bars = [0.2, 0.32, 0.44].map((h, i) => ({ x: X0 + i * (W + GAP), y: BASE - h, w: W, h, r: 0.035 }))
const dot = { cx: bars[2].x + W / 2, cy: 0.21, r: 0.065 }

function inRoundRect(px, py, { x, y, w, h, r }) {
  if (px < x || px > x + w || py < y || py > y + h) return false
  const cx = Math.min(Math.max(px, x + r), x + w - r)
  const cy = Math.min(Math.max(py, y + r), y + h - r)
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r
}

function colorAt(px, py) {
  if ((px - dot.cx) ** 2 + (py - dot.cy) ** 2 <= dot.r ** 2) return TEXT
  if (bars.some((b) => inRoundRect(px, py, b))) return ACCENT
  return BG
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

function png(size) {
  const SS = 4 // sur-échantillonnage pour lisser les bords
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0]
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const c = colorAt((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size)
          acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]
        }
      const o = y * (size * 3 + 1) + 1 + x * 3
      for (let k = 0; k < 3; k++) raw[o + k] = Math.round(acc[k] / (SS * SS))
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 2 // 8 bits, RGB (pas de transparence : exigé par iOS)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public/icons', { recursive: true })
for (const size of [180, 192, 512]) {
  writeFileSync(`public/icons/icon-${size}.png`, png(size))
  console.log(`public/icons/icon-${size}.png`)
}
