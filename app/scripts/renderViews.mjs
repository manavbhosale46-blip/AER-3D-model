// Renders the architectural camera views to PNG using the installed Microsoft Edge (no browser download).
// Usage: node scripts/renderViews.mjs [baseUrl] [outDir] [width] [height]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const base = process.argv[2] || 'http://localhost:5181'
const out = path.resolve(process.argv[3] || '../renders')
const W = Number(process.argv[4] || 2400), H = Number(process.argv[5] || 1350)
fs.mkdirSync(out, { recursive: true })

const EXTRA_BY = {}
const NOCTX = ['02_ram_tower_hero', '03_sai_tower_hero', '10_ground_level_entrance', '11_facade_close_up', '05_front_elevation_south', '06_rear_elevation_north', '07_side_elevation_east', '08_side_elevation_west', '15_top_view_plan']
const SHOTS = [
  ['01_site_aerial', 'hero', 'evening'],
  ['02_ram_tower_hero', 'ram', 'evening'],
  ['03_sai_tower_hero', 'sai', 'evening'],
  ['04_both_towers_three_quarter', 'threequarter', 'day'],
  ['05_front_elevation_south', 'front', 'day'],
  ['06_rear_elevation_north', 'rear', 'day'],
  ['07_side_elevation_east', 'east', 'day'],
  ['08_side_elevation_west', 'west', 'day'],
  ['09_podium_and_landscape', 'podium', 'day'],
  ['10_ground_level_entrance', 'entrance', 'evening'],
  ['11_facade_close_up', 'facade', 'day'],
  ['12_crown_close_up', 'crown', 'evening'],
  ['13_night_view', 'hero', 'night'],
  ['14_landscape_deck', 'landscape', 'day'],
  ['15_top_view_plan', 'top', 'day'],
]
const only = process.env.ONLY ? process.env.ONLY.split(',') : null
// CUSTOM="name|view|mode|&extra;name2|..." replaces the shot list (used by validation)
const CUSTOM = process.env.CUSTOM ? process.env.CUSTOM.split(';').map((r) => r.split('|')) : null
if (CUSTOM) { SHOTS.length = 0; CUSTOM.forEach(([n, v, m, e]) => { SHOTS.push([n, v, m]); if (e) EXTRA_BY[n] = e }) }

const browser = await chromium.launch({
  channel: 'msedge', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
page.on('console', (m) => { if (m.type() === 'error') console.log('[page error]', m.text()) })
for (const [name, view, mode] of SHOTS) {
  if (only && !only.includes(name)) continue
  const extra = (process.env.EXTRA || '') + (NOCTX.includes(name) ? '&context=0' : '') + (EXTRA_BY[name] || '')
  await page.goto(`${base}/?ui=0&render=1&view=${view}&mode=${mode}${extra}`, { waitUntil: 'load' })
  await page.waitForFunction(() => window.__READY === true, null, { timeout: 120000 })
  await page.waitForTimeout(1500)
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 1500) requestAnimationFrame(f); else r(Math.round(n / 1.5)) }; requestAnimationFrame(f) }))
  const file = path.join(out, `${name}.png`)
  await page.screenshot({ path: file })
  console.log(`${name}  view=${view} mode=${mode}  fps=${fps}  -> ${file}`)
}
await browser.close()
