// Records the walkthrough storyboard (src/cameras/walkthrough.ts) frame by frame in headless Edge,
// then cuts it into an MP4 with ffmpeg cross dissolves.
// usage: node scripts/recordWalkthrough.mjs [--preview] [--fps 30] [--only id,id] [--w 1920 --h 1080]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
const preview = process.argv.includes('--preview')
const fps = Number(arg('--fps', 30)), W = Number(arg('--w', 1920)), H = Number(arg('--h', 1080))
const only = arg('--only', '')?.split(',').filter(Boolean)
const base = arg('--url', 'http://localhost:5181')
const out = path.resolve(arg('--out', '../walkthrough'))
const FF = 'D:/tools/ffmpeg/bin/ffmpeg.exe'
fs.mkdirSync(out, { recursive: true })

const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
p.on('pageerror', (e) => console.log('[pageerror]', String(e)))
await p.goto(`${base}/?ui=0&render=1&hq=1&view=hero&mode=evening`)
await p.waitForFunction(() => window.__READY === true && window.__walk && window.__cam, null, { timeout: 180000 })
const shots = await p.evaluate(() => window.__walk.shots)
const raf2 = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))))
const clips = []
for (let i = 0; i < shots.length; i++) {
  const sh = shots[i]
  if (only.length && !only.includes(sh.id)) continue
  await p.evaluate((i) => window.__walk.prepare(i), i)
  if (preview) {
    for (const u of [0.05, 0.5, 0.95]) {
      await p.evaluate(([i, u]) => window.__walk.frame(i, u), [i, u]); await raf2(); await p.waitForTimeout(250)
      await p.screenshot({ path: path.join(out, `preview_${String(i + 1).padStart(2, '0')}_${sh.id}_${u}.jpg`), type: 'jpeg', quality: 85 })
    }
    console.log('preview', sh.id); continue
  }
  const dir = path.join(out, 'frames', `${String(i + 1).padStart(2, '0')}_${sh.id}`)
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
  const n = Math.round(sh.seconds * fps), t0 = Date.now()
  for (let f = 0; f < n; f++) {
    await p.evaluate(([i, u]) => window.__walk.frame(i, u), [i, f / (n - 1)])
    await raf2()
    await p.screenshot({ path: path.join(dir, `f${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 93 })
  }
  console.log(`${sh.id}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  const clip = path.join(out, 'frames', `${String(i + 1).padStart(2, '0')}_${sh.id}.mp4`)
  execFileSync(FF, ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, 'f%04d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', clip])
  clips.push({ clip, seconds: sh.seconds })
}
await b.close()
if (!preview && clips.length > 1) {
  // cross dissolve chain
  const XF = 0.6
  const inputs = clips.flatMap((c) => ['-i', c.clip])
  let filter = '', last = '[0:v]', offset = 0
  for (let k = 1; k < clips.length; k++) {
    offset += clips[k - 1].seconds - XF
    const outL = k === clips.length - 1 ? '[v]' : `[x${k}]`
    filter += `${last}[${k}:v]xfade=transition=fade:duration=${XF}:offset=${offset.toFixed(3)}${outL};`
    last = outL
  }
  filter += `[v]fade=t=in:st=0:d=0.8,fade=t=out:st=${(offset + clips.at(-1).seconds - 1).toFixed(3)}:d=1[vf]`
  const final = path.join(out, 'Ram_Sai_Towers_Walkthrough.mp4')
  execFileSync(FF, ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-map', '[vf]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', final])
  console.log('final:', final)
}
