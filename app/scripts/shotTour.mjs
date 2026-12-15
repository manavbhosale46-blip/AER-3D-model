// Quick capture of every tour stop (or a list) in one page load: node scripts/shotTour.mjs [ids] [mode] [out]
import { TOUR } from "./.tour_ids.mjs"
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const ids = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null
const mode = process.argv[3] || 'day', out = process.argv[4] || '../work/tour_shots'
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('console', (m) => { if (m.type() === 'error') console.log('[page error]', m.text().slice(0, 200)) })
await page.goto(`http://localhost:5181/?ui=0&render=1&view=hero&mode=${mode}`)
await page.waitForFunction(() => window.__READY === true, null, { timeout: 180000 })


const list = ids || TOUR
for (const id of list) {
  await page.evaluate(([id, mode]) => window.__setView(id, mode), [id, mode])
  await page.waitForFunction((m) => window.__hdriMode === m, mode, { timeout: 60000 })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${out}/${id}_${mode}.png` })
  console.log('shot', id)
}
await browser.close()
