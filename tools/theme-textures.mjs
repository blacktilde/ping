#!/usr/bin/env node
/**
 * Generates the SVG textures the gradient themes draw over their colour ramps.
 *
 *   node tools/theme-textures.mjs
 *
 * Writes into desktop/src/renderer/src/assets/textures. The output is deterministic (seeded),
 * so rerunning it after a tweak changes only what the tweak touches. Tiling textures repeat
 * seamlessly; the rest are drawn at 1600x1000 and laid over the window with `cover`.
 *
 * Hatching (indigo-hour) and fluted glass (kelp-forest) are plain CSS gradients in app.css
 * and have no file here.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const out = new URL('../desktop/src/renderer/src/assets/textures/', import.meta.url).pathname
mkdirSync(out, { recursive: true })

/** mulberry32: a tiny seeded generator, so the textures are the same on every run. */
function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TAU = Math.PI * 2
const f1 = (n) => n.toFixed(1)

function svg(w, h, body, defs = '', extra = '') {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${extra}>` +
    (defs ? `<defs>${defs}</defs>` : '') +
    body +
    '</svg>\n'
  )
}

function write(name, content) {
  writeFileSync(join(out, name), content)
  console.log(`${name}  ${content.length} bytes`)
}

/** A smooth path through points, with horizontal tangents at each one. */
function smooth(pts) {
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const mx = (x0 + x1) / 2
    d += ` C${f1(mx)} ${f1(y0)} ${f1(mx)} ${f1(y1)} ${f1(x1)} ${f1(y1)}`
  }
  return d
}

// Flow lines (cedar-smoke): 12 px spacing, drifting noise. Kept faint: they run behind the tab
// strip's labels, where anything stronger reads as noise. Every term's period divides the
// tile, so the edges meet.
{
  const W = 480
  const H = 288
  const rand = seeded(2)
  const ph = Array.from({ length: 6 }, () => rand() * TAU)
  const paths = []
  for (let y0 = 6; y0 < H; y0 += 12) {
    const v = y0 / H
    const pts = []
    for (let x = 0; x <= W; x += 20) {
      const u = x / W
      const dy =
        2.4 * Math.sin(TAU * (u * 1 + ph[0] / TAU) + TAU * v * 1) +
        1.6 * Math.sin(TAU * (u * 4) + ph[1] + TAU * v * 3) +
        1.0 * Math.sin(TAU * (u * 12) + ph[2] + TAU * v * 5)
      pts.push([x, y0 + dy])
    }
    paths.push(`<path d="${smooth(pts)}" fill="none" stroke="#f3ece2" stroke-opacity="0.14"/>`)
  }
  write('flow-lines.svg', svg(W, H, paths.join('')))
}

// Wave lines (low-tide): 14 px pitch, a regular swell.
{
  const W = 480
  const H = 280
  const paths = []
  let i = 0
  for (let y0 = 7; y0 < H; y0 += 14, i++) {
    const pts = []
    for (let x = 0; x <= W; x += 8) {
      const u = x / W
      const dy = 2.6 * Math.sin(TAU * u * 4 + TAU * (i / 20) * 3) + 1.2 * Math.sin(TAU * u + TAU * (i / 20))
      pts.push(`${f1(x)} ${f1(y0 + dy)}`)
    }
    paths.push(
      `<path d="M${pts.join(' L')}" fill="none" stroke="#e6f0ea" stroke-opacity="0.13" stroke-width="1.1" stroke-linejoin="round"/>`
    )
  }
  write('wave-lines.svg', svg(W, H, paths.join('')))
}

// Film grain (moon-haze): fractal noise as light and dark specks at a fixed alpha, blended as an
// overlay so it lightens and darkens the ramp evenly. A flat mid-grey would vanish under overlay.
{
  const defs =
    '<filter id="g" x="0" y="0" width="100%" height="100%">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" stitchTiles="stitch"/>' +
    '<feColorMatrix type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 0.4"/>' +
    '</filter>'
  write('film-grain.svg', svg(240, 240, '<rect width="240" height="240" filter="url(#g)"/>', defs))
}

const W = 1600
const H = 1000

// Engraving (moss-light): three layers at 9 px that build up as the ramp darkens. Dark diagonals
// over the pale top, then a light cross-hatch, then light dots over the near-black foot.
{
  const defs =
    '<pattern id="l1" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<rect width="1.4" height="9" fill="#223225" fill-opacity="0.32"/></pattern>' +
    '<pattern id="l2" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">' +
    '<rect width="1.2" height="9" fill="#a6b79c" fill-opacity="0.3"/></pattern>' +
    '<pattern id="l3" width="9" height="9" patternUnits="userSpaceOnUse">' +
    '<circle cx="4.5" cy="4.5" r="1.3" fill="#a6b79c" fill-opacity="0.42"/></pattern>' +
    '<linearGradient id="m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.15"/>' +
    '<stop offset="0.45" stop-color="#fff"/><stop offset="0.8" stop-color="#fff" stop-opacity="0.2"/></linearGradient>' +
    '<linearGradient id="m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0.3" stop-color="#fff" stop-opacity="0"/>' +
    '<stop offset="0.65" stop-color="#fff"/><stop offset="0.85" stop-color="#fff" stop-opacity="0.3"/></linearGradient>' +
    '<linearGradient id="m3" x1="0" y1="0" x2="0" y2="1"><stop offset="0.6" stop-color="#fff" stop-opacity="0"/>' +
    '<stop offset="1" stop-color="#fff"/></linearGradient>' +
    `<mask id="k1"><rect width="${W}" height="${H}" fill="url(#m1)"/></mask>` +
    `<mask id="k2"><rect width="${W}" height="${H}" fill="url(#m2)"/></mask>` +
    `<mask id="k3"><rect width="${W}" height="${H}" fill="url(#m3)"/></mask>`
  const body =
    `<rect width="${W}" height="${H}" fill="url(#l1)" mask="url(#k1)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#l2)" mask="url(#k2)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#l3)" mask="url(#k3)"/>`
  write('engraving.svg', svg(W, H, body, defs))
}

// Contour bands (fuji-morning): soft ridgelines, each band one step darker than the last.
{
  const rand = seeded(5)
  const n = 9
  const parts = []
  for (let i = 0; i < n; i++) {
    const y0 = 50 + (i * (H - 50)) / n
    const amp = 12 + 28 * rand()
    const p1 = rand() * TAU
    const p2 = rand() * TAU
    const pts = []
    for (let x = -50; x <= W + 100; x += 50) {
      pts.push([x, y0 + amp * Math.sin(x / 260 + p1) + amp * 0.5 * Math.sin(x / 104 + p2)])
    }
    const d = smooth(pts)
    parts.push(`<path d="${d} L${W + 100} ${H} L-50 ${H} Z" fill="#1d2848" fill-opacity="0.028"/>`)
    parts.push(`<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="1.2"/>`)
  }
  write('contour-bands.svg', svg(W, H, parts.join('')))
}

// ASCII (snow-country): a character ramp whose density follows the colour ramp, dense and pale
// at the top, thinning to dots at the foot. Falls back to the system monospace: an SVG drawn as
// an image cannot load the app's fonts.
{
  const rand = seeded(11)
  const ramp = ' .:-=+*#%@'
  const cw = 7.2
  const ch = 12
  const cols = Math.ceil(W / cw)
  const rowsN = Math.ceil(H / ch)
  const rows = []
  for (let r = 0; r < rowsN; r++) {
    const level = 1 - r / rowsN
    let line = ''
    for (let c = 0; c < cols; c++) {
      const v = level * 0.85 + (rand() - 0.5) * 0.36
      line += ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(v * (ramp.length - 1))))]
    }
    const text = line.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    rows.push(
      `<text x="0" y="${(r + 1) * ch - 2}" textLength="${Math.round(cols * cw)}" xml:space="preserve" ` +
        `fill="#fff" fill-opacity="${(0.22 + 0.2 * level).toFixed(2)}">${text}</text>`
    )
  }
  const body = `<g font-family="ui-monospace, Menlo, Consolas, monospace" font-size="11">${rows.join('')}</g>`
  write('ascii.svg', svg(W, H, body))
}
