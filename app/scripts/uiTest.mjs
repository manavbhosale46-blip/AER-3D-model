// UI smoke test: drives the real viewer in headless Edge and screenshots each control state.
import { chromium } from 'playwright-core'
const base = process.argv[2] || 'http://localhost:5181'
const out = process.argv[3] || '../validation/ui'
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
await p.goto(`${base}/?mode=evening`)
await p.waitForFunction(() => window.__READY === true, null, { timeout: 120000 })
await p.waitForTimeout(2500)
const shot = async (n) => { await p.waitForTimeout(1800); await p.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n) }
await shot('01_default')
await p.getByRole('button', { name: 'Ram only' }).click(); await shot('02_ram_only')
await p.getByRole('button', { name: 'Both' }).click()
await p.getByRole('button', { name: 'Three quarter' }).click(); await p.waitForTimeout(1500)
await p.locator('.slider input').nth(1).fill('4'); await shot('03_exploded')
await p.locator('.slider input').nth(1).fill('0')
// isolate 15th floor (refuge) of Ram
const row = p.locator('.lv', { hasText: '15TH FLOOR' }).first()
await row.getByRole('button').click(); await shot('04_isolate_ram_15th_refuge')
await row.getByRole('button').click()
await p.getByRole('button', { name: 'Sai', exact: true }).click()
const row2 = p.locator('.lv', { hasText: '7TH FLOOR (E DECK)' }).first()
await row2.getByRole('button').click(); await shot('05_isolate_sai_edeck7')
await row2.getByRole('button').click()
// cut: show up to level 12 for Sai
await p.locator('.slider input').nth(0).fill('12'); await shot('06_sai_cut_floor_11')
await p.locator('.slider input').nth(0).fill('99')
await p.getByRole('button', { name: 'Hero aerial' }).click()
await p.getByLabel('Section cut').check(); await p.locator('.slider input').last().fill('2'); await shot('07_section_east_west')
await p.getByLabel('Section cut').uncheck()
await p.getByRole('button', { name: 'Night' }).click(); await shot('08_night_mode')
await p.getByRole('button', { name: 'Day' }).click()
// click on the canvas centre to select a level
await p.mouse.click(690, 400); await shot('09_click_select')
console.log('page errors:', errors.length ? errors : 'none')
await b.close()
