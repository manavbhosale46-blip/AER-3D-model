// Renders vegetation impostor cards with tools/impostor.html (dev server must run) and saves them.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const base = process.argv[2] || 'http://localhost:5181'
const out = 'public/vegetation'
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1100, height: 1100 } })
p.on('console', (m) => { if (m.type() === 'error') console.log('[page]', m.text()) })
await p.goto(`${base}/tools/impostor.html`)
await p.waitForFunction(() => window.__IMPOSTORS || window.__IMPOSTOR_ERR, null, { timeout: 600000 })
const err = await p.evaluate(() => window.__IMPOSTOR_ERR)
if (err) { console.error(err); process.exit(1) }
const data = await p.evaluate(() => window.__IMPOSTORS)
const meta = {}
for (const [name, views] of Object.entries(data)) {
  meta[name] = views.map((v, i) => {
    const file = `${name}_${i}.png`
    fs.writeFileSync(`${out}/${file}`, Buffer.from(v.png.split(',')[1], 'base64'))
    return { file, half: v.half, groundV: v.groundV, height: v.height, width: v.width }
  })
}
fs.writeFileSync(`${out}/impostors.json`, JSON.stringify(meta, null, 1))
console.log(JSON.stringify(meta, null, 1))
await b.close()
