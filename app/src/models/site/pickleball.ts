import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import { Batch } from '../interiors/kit'

/** Pickleball court on the recreation-ground lawn east of the 9 m CFO driveway (moved from beside the main gate):
 *  13.41 x 6.10 m blue playing court in a green acrylic surround (15.6 x 7.4 m: 1.1 m behind the baselines,
 *  0.65 m beside the sidelines, which is what fits inside the plot wall on this narrowing lawn), white 50 mm lines with the 2.13 m non-volley zones,
 *  net 0.91 m at the posts (0.86 m at the centre), 3.0 m black chain-link fence on black posts with a gate to the
 *  driveway footpath, four bollard lights, benches and light poles inside the fence. Long axis north-south, along the driveway. */
export const PICKLEBALL = { c: [42.0, 1.75] as [number, number], L: 15.6, W: 7.4, rot: 2 }

export const buildPickleball = (M: MaterialLib) => {
  const b = new Batch()
  const [cx, cz] = PICKLEBALL.c, { L, W } = PICKLEBALL
  const y = 0.08
  b.atAng(cx, 0, cz, Math.PI + (PICKLEBALL.rot * Math.PI) / 180)   // local +Z = north (long axis), local +X = west (toward the driveway)
  // base slab, surround and court
  b.box('stoneDark', 0, 0, 0, W + 0.6, y, L + 0.6)
  b.plane('courtGreen', 0, y + 0.003, 0, W, L)
  b.plane('courtBlue', 0, y + 0.006, 0, 6.10, 13.41)
  // lines (50 mm): baselines, sidelines, centre lines, non-volley lines 2.13 m from the net
  const ln = (x: number, z: number, w: number, d: number) => b.plane('courtLine', x, y + 0.009, z, w, d)
  for (const z of [-13.41 / 2 + 0.025, 13.41 / 2 - 0.025]) ln(0, z, 6.10, 0.05)
  for (const x of [-6.10 / 2 + 0.025, 6.10 / 2 - 0.025]) ln(x, 0, 0.05, 13.41)
  for (const z of [-2.13, 2.13]) ln(0, z, 6.10, 0.05)
  for (const s of [-1, 1]) ln(0, s * (2.13 + (13.41 / 2 - 2.13) / 2), 0.05, 13.41 / 2 - 2.13)
  // net: posts outside the sidelines, mesh with a white tape, slight sag at the centre
  for (const x of [-3.35, 3.35]) b.cyl('blackMetal', x, y, 0, 0.04, 0.95, 12)
  { const g = new THREE.PlaneGeometry(6.7, 0.78, 12, 1); const p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const xx = p.getX(i), yy = p.getY(i); const sag = 0.05 * (1 - (xx / 3.35) ** 2); p.setY(i, yy + 0.91 - 0.39 - (yy > 0 ? sag : 0)) }
    g.translate(0, y, 0); b.push('netMesh', g)
    const t = new THREE.BoxGeometry(6.7, 0.05, 0.02); t.translate(0, y + 0.885, 0); b.push('linen', t) }
  // chain-link fence 3.0 m with posts every 2.5 m, top and mid rails; gate on the road side
  const H = 3.0, hw = W / 2, hl = L / 2
  const run = (x0: number, z0: number, x1: number, z1: number, gap?: [number, number]) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, n = Math.ceil(len / 2.5)
    for (let i = 0; i <= n; i++) { const t = (len * i) / n; b.cyl('blackMetal', x0 + ux * t, y, z0 + uz * t, 0.035, H + 0.05, 10) }
    const seg = (t0: number, t1: number) => {
      const m = (t0 + t1) / 2, l = t1 - t0, ry = Math.atan2(ux, uz)
      const g = new THREE.PlaneGeometry(l, H - 0.08); g.rotateY(ry + Math.PI / 2); g.translate(x0 + ux * m, y + H / 2, z0 + uz * m); b.push('fenceMesh', g)
      for (const yy of [H, H / 2, 0.06]) { const r = new THREE.BoxGeometry(0.04, 0.04, l); r.rotateY(ry); r.translate(x0 + ux * m, y + yy, z0 + uz * m); b.push('blackMetal', r) }
    }
    if (gap) { seg(0, gap[0]); seg(gap[1], len) } else seg(0, len)
  }
  run(-hw, -hl, -hw, hl)
  run(hw, -hl, hw, hl, [L / 2 - 0.6, L / 2 + 0.6])
  run(-hw, -hl, hw, -hl); run(-hw, hl, hw, hl)
  // gate leaf (open) at the south fence and a granite path to the pavement
  { const g = new THREE.PlaneGeometry(1.2, 2.1); g.rotateY(Math.PI / 2 + 1.2); g.translate(hw + 0.45, y + 1.08, -0.35); b.push('fenceMesh', g) }
  b.box('graniteBlack', hw + 1.3, 0, 0, 1.8, 0.06, 1.4)
  // bollard lights inside the corners and a bench with a shade at the west end
  for (const [x, z] of [[-hw + 0.5, -hl + 0.5], [hw - 0.5, -hl + 0.5], [-hw + 0.5, hl - 0.5], [hw - 0.5, hl - 0.5]]) {
    b.cyl('blackMetal', x, y, z, 0.09, 0.9, 16); b.cyl('glowStrip', x, y + 0.72, z, 0.092, 0.08, 16)
  }
  for (const s of [-1, 1]) { b.box('woodDark', s * 2.2, y + 0.42, -hl + 1.0, 1.8, 0.06, 0.45); for (const e of [-0.75, 0.75]) b.box('blackMetal', s * 2.2 + e, y, -hl + 1.0, 0.06, 0.42, 0.42) }
  // light poles just inside the long fences
  for (const z of [-hl / 2, hl / 2]) for (const x of [-hw + 0.2, hw - 0.2]) {
    b.cyl('blackMetal', x, 0, z, 0.08, 7.0, 10, 0.06)
    b.box('blackMetal', x * 0.9, 6.9, z, 0.55, 0.12, 0.35); b.box('glowStrip', x * 0.9, 6.86, z, 0.48, 0.02, 0.28)
  }
  b.at(0, 0, 0)
  const g = b.build('SITE_Pickleball_Court', M)
  g.children.forEach((o) => { o.receiveShadow = /court|stone/i.test(o.name) })
  return g
}
