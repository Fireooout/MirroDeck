import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import pngToIco from 'png-to-ico'

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1)
    raw[rowStart] = 0 // filter none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4)
  }
  const idat = zlib.deflateSync(raw, { level: 9 })
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0))
  ])
}

function sdfRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r
  const qy = Math.abs(py - cy) - hh + r
  const ox = Math.max(qx, 0)
  const oy = Math.max(qy, 0)
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r
}

function sdfCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function mix(a, b, t) {
  return a + (b - a) * t
}

function blendOver(dst, r, g, b, a) {
  const inv = 1 - a
  dst[0] = r * a + dst[0] * inv
  dst[1] = g * a + dst[1] * inv
  dst[2] = b * a + dst[2] * inv
  dst[3] = a + dst[3] * inv
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4)
  const scale = 512 / size
  const aa = 1.2 * scale

  const pixel = [0, 0, 0, 0]

  for (let y = 0; y < size; y++) {
    const py = (y + 0.5) * scale
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) * scale
      pixel[0] = 0
      pixel[1] = 0
      pixel[2] = 0
      pixel[3] = 0

      // 1. Background squircle
      const dBg = sdfRoundRect(px, py, 256, 256, 232, 232, 112)
      const bgCov = clamp01(0.5 - dBg / aa)
      if (bgCov > 0) {
        const t = clamp01((px + py) / 1024)
        const br = mix(22, 14, t)
        const bg = mix(26, 17, t)
        const bb = mix(42, 28, t)
        // Subtle ambient glow from top-left
        const glow = clamp01(1 - Math.hypot(px - 170, py - 150) / 360) * 0.22
        blendOver(pixel, br + glow * 100, bg + glow * 110, bb + glow * 210, bgCov)

        // Subtle outer border hairline
        const borderDist = Math.abs(dBg + 2)
        const borderCov = clamp01(1 - borderDist / (2.5 * scale)) * bgCov * 0.16
        if (borderCov > 0) blendOver(pixel, 255, 255, 255, borderCov)
      }

      // 2. Phone / mirror screen card
      const dScreen = sdfRoundRect(px, py, 222, 256, 106, 154, 34)
      const screenFillCov = clamp01(0.5 - dScreen / aa)
      if (screenFillCov > 0) {
        const t = clamp01((py - 102) / 308)
        blendOver(pixel, mix(36, 18, t), mix(43, 21, t), mix(72, 34, t), screenFillCov)

        // Soft glossy diagonal reflection
        const refBand = clamp01(1 - Math.abs((px - 160) + (py - 150) * 0.65) / 120) * 0.08
        blendOver(pixel, 200, 212, 255, refBand * screenFillCov)
      }

      // Screen border stroke (indigo-violet gradient)
      const strokeDist = Math.abs(dScreen)
      const strokeCov = clamp01(0.5 - (strokeDist - 7) / aa)
      if (strokeCov > 0) {
        const gt = clamp01(((px - 116) + (py - 102)) / 520)
        const sr = mix(124, 139, gt)
        const sg = mix(140, 92, gt)
        const sb = mix(255, 246, gt)
        blendOver(pixel, sr, sg, sb, strokeCov)
      }

      // Minimal UI lines inside screen
      const dBar1 = sdfRoundRect(px, py, 222, 156, 62, 7, 7)
      const bar1Cov = clamp01(0.5 - dBar1 / aa)
      if (bar1Cov > 0) blendOver(pixel, 255, 255, 255, bar1Cov * 0.18)

      const dBar2 = sdfRoundRect(px, py, 198, 186, 38, 7, 7)
      const bar2Cov = clamp01(0.5 - dBar2 / aa)
      if (bar2Cov > 0) blendOver(pixel, 124, 140, 255, bar2Cov * 0.62)

      const dHome = sdfCircle(px, py, 222, 364, 9)
      const homeCov = clamp01(0.5 - dHome / aa)
      if (homeCov > 0) blendOver(pixel, 255, 255, 255, homeCov * 0.5)

      // 3. Companion floating dock pill
      const dDock = sdfRoundRect(px, py, 381, 256, 25, 112, 25)
      const dockCov = clamp01(0.5 - dDock / aa)
      if (dockCov > 0) {
        const dt = clamp01((py - 144) / 224)
        blendOver(pixel, mix(124, 139, dt), mix(140, 92, dt), mix(255, 246, dt), dockCov)
      }

      // Dock control glyphs
      const dd1 = sdfCircle(px, py, 381, 196, 10)
      const dc1 = clamp01(0.5 - dd1 / aa)
      if (dc1 > 0) blendOver(pixel, 255, 255, 255, dc1 * 0.96)

      const dd2 = sdfCircle(px, py, 381, 240, 8)
      const dc2 = clamp01(0.5 - dd2 / aa)
      if (dc2 > 0) blendOver(pixel, 255, 255, 255, dc2 * 0.72)

      const dd3 = sdfCircle(px, py, 381, 280, 8)
      const dc3 = clamp01(0.5 - dd3 / aa)
      if (dc3 > 0) blendOver(pixel, 255, 255, 255, dc3 * 0.72)

      const dd4 = sdfRoundRect(px, py, 381, 322, 10, 7, 7)
      const dc4 = clamp01(0.5 - dd4 / aa)
      if (dc4 > 0) blendOver(pixel, 255, 255, 255, dc4 * 0.52)

      const idx = (y * size + x) * 4
      rgba[idx] = Math.round(Math.min(255, pixel[0]))
      rgba[idx + 1] = Math.round(Math.min(255, pixel[1]))
      rgba[idx + 2] = Math.round(Math.min(255, pixel[2]))
      rgba[idx + 3] = Math.round(clamp01(pixel[3]) * 255)
    }
  }
  return encodePng(size, size, rgba)
}

async function main() {
  const buildDir = path.join(process.cwd(), 'build')
  fs.mkdirSync(buildDir, { recursive: true })

  const png512 = renderIcon(512)
  const png256 = renderIcon(256)
  fs.writeFileSync(path.join(buildDir, 'icon.png'), png512)

  const icoBuf = await pngToIco([png256])
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuf)

  console.log('[generate-icons] Generated build/icon.png (512x512) and build/icon.ico')
}

main().catch((err) => {
  console.error('[generate-icons] Error:', err)
  process.exit(1)
})
