// Writes every camera of the twin as plain data for other software (Blender, Unreal, Twinmotion):
// the walkthrough storyboard sampled per frame, the Walk through stops and the walk spawn points.
// Units metres, three.js / glTF axes: +X east, +Y up, +Z south (glTF is Y up, right handed).
// usage: npx tsx scripts/exportCameras.ts <outDir>
import fs from 'node:fs'
import path from 'node:path'
import { SHOTS } from '../src/cameras/walkthrough'
import { TOUR } from '../src/cameras/tour'
import { SPAWNS } from '../src/cameras/walkSpawns'
import { PRESETS } from '../src/cameras/presets'

const out = path.resolve(process.argv[2] ?? '../exports')
fs.mkdirSync(out, { recursive: true })
const fps = 30
const r = (v: number) => Math.round(v * 1000) / 1000
const shots = SHOTS.map((s) => {
  const n = Math.round(s.seconds * fps)
  return {
    id: s.id, title: s.title, sub: s.sub ?? '', light: s.mode, seconds: s.seconds,
    frames: Array.from({ length: n }, (_, f) => { const c = s.cam(n > 1 ? f / (n - 1) : 0); return { pos: c.pos.map(r), target: c.target.map(r), fov_vertical_deg: c.fov } }),
  }
})
const doc = {
  note: 'Ram Tower and Sai Tower digital twin cameras. Units metres. Axes as in the GLB files (glTF): +X east, +Y up, +Z south. Blender glTF import maps (x, y, z) to (x, -z, y). Unreal: X = x*100, Y = z*100, Z = y*100 (cm). fov is the vertical field of view in degrees.',
  fps,
  walkthrough: shots,
  tour_stops: TOUR.map((t) => ({ id: t.id, group: t.group, label: t.label, note: t.note, light: t.mode ?? 'day', pos: t.pos.map(r), target: t.target.map(r), fov_vertical_deg: t.fov })),
  exterior_views: PRESETS.map((p) => ({ id: p.id, label: p.label, pos: p.pos.map(r), target: p.target.map(r), fov_vertical_deg: p.fov })),
  walk_spawns: SPAWNS.map((s) => ({ id: s.id, floor: s.floor, label: s.label, stand_above: s.from.map(r), look_at_xz: s.look.map(r), eye_height_m: 1.6 })),
}
fs.writeFileSync(path.join(out, 'CAMERAS.json'), JSON.stringify(doc))
console.log('cameras:', shots.length, 'shots,', shots.reduce((a, s) => a + s.frames.length, 0), 'frames ->', path.join(out, 'CAMERAS.json'))
