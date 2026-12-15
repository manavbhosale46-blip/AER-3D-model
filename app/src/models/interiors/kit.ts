import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { MaterialLib } from '../../materials/materials'

export type MK = keyof MaterialLib

/** Collects furniture parts per material, in local item frames (front = +Z, floor = y 0),
 *  and merges them into one mesh per material. */
export class Batch {
  parts = new Map<MK, THREE.BufferGeometry[]>()
  private m = new THREE.Matrix4()
  /** Place the next item: plan position (x east, z south), floor level y, facing direction (fx, fz). */
  at(x: number, y: number, z: number, fx = 0, fz = 1) {
    this.m = new THREE.Matrix4().makeRotationY(Math.atan2(fx, fz)).setPosition(x, y, z); return this
  }
  atAng(x: number, y: number, z: number, ang: number) { this.m = new THREE.Matrix4().makeRotationY(ang).setPosition(x, y, z); return this }
  push(k: MK, g: THREE.BufferGeometry) {
    const ng = g.index ? g.toNonIndexed() : g
    if (g !== ng) g.dispose()
    if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2))
    ng.applyMatrix4(this.m)
    if (!this.parts.has(k)) this.parts.set(k, [])
    this.parts.get(k)!.push(ng)
  }
  box(k: MK, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); this.push(k, g)
  }
  rbox(k: MK, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.06, ry = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)); if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); this.push(k, g)
  }
  /** thin slab with plan corners rounded to r (a rounded box squashed in height) */
  rslab(k: MK, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.06) {
    const H = 2 * r + 0.02, g = new RoundedBoxGeometry(w, H, d, 3, Math.min(r, w / 2 - 0.001, d / 2 - 0.001)); g.scale(1, h / H, 1); g.translate(x, y + h / 2, z); this.push(k, g)
  }
  cyl(k: MK, x: number, y: number, z: number, r: number, h: number, seg = 18, rTop = r) {
    const g = new THREE.CylinderGeometry(rTop, r, h, seg); g.translate(x, y + h / 2, z); this.push(k, g)
  }
  /** horizontal cylinder along local X */
  cylX(k: MK, x: number, y: number, z: number, r: number, len: number, seg = 16) {
    const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); g.translate(x, y, z); this.push(k, g)
  }
  sphere(k: MK, x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, det = 1) {
    const g = new THREE.IcosahedronGeometry(r, det); g.scale(sx, sy, sz); g.translate(x, y, z); this.push(k, g)
  }
  disc(k: MK, x: number, y: number, z: number, r: number, down = true) {
    const g = new THREE.CircleGeometry(r, 20); g.rotateX(down ? Math.PI / 2 : -Math.PI / 2); g.translate(x, y, z); this.push(k, g)
  }
  plane(k: MK, x: number, y: number, z: number, w: number, d: number) {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, y, z)
    // planar UVs in metres for tiling textures
    const p = g.attributes.position, uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) - x, p.getZ(i) - z)
    this.push(k, g)
  }
  build(name: string, M: MaterialLib, cast = true) {
    const grp = new THREE.Group(); grp.name = name
    for (const [k, gs] of this.parts) {
      const g = mergeGeometries(gs, false); gs.forEach((q) => q.dispose())
      if (!g) continue
      const o = new THREE.Mesh(g, M[k] as THREE.Material); o.name = `${name}_${String(k)}`
      const em = (M[k] as THREE.MeshStandardMaterial).emissiveIntensity > 0 || String(k).startsWith('glow')
      o.castShadow = cast && !em && k !== 'glassClear' && k !== 'water'; o.receiveShadow = false
      grp.add(o)
    }
    this.parts.clear()
    return grp
  }
}

// ---------------------------------------------------------------- furniture (front = +Z)

export const sofa = (b: Batch, w = 2.4, d = 0.95, fab: MK = 'fabricLight') => {
  b.rbox(fab, 0, 0.12, 0, w, 0.3, d, 0.05)                         // base
  const n = Math.max(2, Math.round(w / 0.85)), cw = (w - 0.3) / n
  for (let i = 0; i < n; i++) b.rbox(fab, -w / 2 + 0.15 + cw * (i + 0.5), 0.42, 0.06, cw - 0.03, 0.16, d - 0.28, 0.06)
  for (let i = 0; i < n; i++) b.rbox(fab, -w / 2 + 0.15 + cw * (i + 0.5), 0.45, -d / 2 + 0.17, cw - 0.04, 0.42, 0.2, 0.08)
  b.rbox(fab, -w / 2 + 0.08, 0.12, 0, 0.16, 0.5, d, 0.05); b.rbox(fab, w / 2 - 0.08, 0.12, 0, 0.16, 0.5, d, 0.05)
  b.rbox(fab, 0, 0.12, -d / 2 + 0.08, w, 0.68, 0.16, 0.05)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('bronze', sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), 0.04, 0.12, 0.04)
  b.rbox('fabricAccent', -w / 2 + 0.45, 0.58, -d / 2 + 0.33, 0.42, 0.4, 0.12, 0.05, 0.2)
  b.rbox('fabricAccent', w / 2 - 0.45, 0.58, -d / 2 + 0.33, 0.42, 0.4, 0.12, 0.05, -0.2)
}

export const armchair = (b: Batch, fab: MK = 'fabricAccent') => {
  b.rbox(fab, 0, 0.12, 0, 0.82, 0.3, 0.82, 0.06)
  b.rbox(fab, 0, 0.42, 0.06, 0.56, 0.14, 0.62, 0.06)
  b.rbox(fab, 0, 0.12, -0.33, 0.82, 0.68, 0.16, 0.06)
  b.rbox(fab, -0.35, 0.12, 0, 0.12, 0.5, 0.82, 0.05); b.rbox(fab, 0.35, 0.12, 0, 0.12, 0.5, 0.82, 0.05)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('bronze', sx * 0.33, 0, sz * 0.33, 0.04, 0.12, 0.04)
}

export const coffeeTable = (b: Batch, w = 1.2, d = 0.7, round = false) => {
  if (round) { b.cyl('marble', 0, 0.36, 0, w / 2, 0.05, 32); b.cyl('bronze', 0, 0, 0, 0.12, 0.36, 16, 0.08) }
  else { b.rbox('marble', 0, 0.36, 0, w, 0.05, d, 0.015); b.box('bronze', 0, 0, 0, w - 0.2, 0.36, 0.04); b.box('bronze', 0, 0, 0, 0.04, 0.36, d - 0.2) }
  b.rbox('linen', 0.2, 0.41, 0.05, 0.22, 0.04, 0.16, 0.01)
  b.cyl('ceramic', -0.25, 0.41, -0.05, 0.07, 0.16, 12, 0.05)
}

export const sideTable = (b: Batch) => { b.cyl('marble', 0, 0.55, 0, 0.24, 0.03, 20); b.cyl('bronze', 0, 0, 0, 0.03, 0.55, 8) }

export const floorLamp = (b: Batch) => {
  b.cyl('bronze', 0, 0, 0, 0.16, 0.02, 16); b.cyl('bronze', 0, 0.02, 0, 0.012, 1.45, 8)
  b.cyl('glowShade', 0, 1.42, 0, 0.21, 0.3, 20, 0.17)
}

export const tableLamp = (b: Batch, x: number, y: number, z: number) => {
  b.cyl('ceramic', x, y, z, 0.09, 0.3, 12, 0.06); b.cyl('glowShade', x, y + 0.3, z, 0.16, 0.2, 16, 0.12)
}

export const rug = (b: Batch, w: number, d: number, k: MK = 'rug') => b.plane(k, 0, 0.012, 0, w, d)

export const plant = (b: Batch, h = 1.4, r = 0.45) => {
  b.cyl('ceramic', 0, 0, 0, 0.24, 0.45, 18, 0.27)
  b.cyl('trunk', 0, 0.45, 0, 0.025, h * 0.5, 6)
  const n = 6
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, rr = r * 0.55
    b.sphere('plantLeaf', Math.cos(a) * rr * 0.6, 0.45 + h * 0.55 + (i % 2) * 0.18, Math.sin(a) * rr * 0.6, r * 0.55, 1, 0.8, 1, 1)
  }
  b.sphere('plantLeaf', 0, 0.45 + h * 0.78, 0, r * 0.6, 1, 0.9, 1, 1)
}

export const tvWall = (b: Batch, w = 2.4) => {
  b.box('woodDark', 0, 0, 0, w, 0.45, 0.45)
  b.box('woodDark', 0, 0, -0.2, w + 0.6, 2.6, 0.05)                    // fluted wall panel
  for (let x = -w / 2 - 0.25; x < w / 2 + 0.3; x += 0.09) b.box('woodDark', x, 0, -0.16, 0.04, 2.6, 0.04)
  b.box('tvScreen', 0, 1.05, -0.12, 1.65, 0.95, 0.04)
  b.cyl('ceramic', -w / 2 + 0.25, 0.45, 0, 0.08, 0.32, 12, 0.05)
}

export const diningSet = (b: Batch, n = 6, w = 1.9, round = false) => {
  if (round) {
    b.cyl('marble', 0, 0.73, 0, w / 2, 0.04, 36); b.cyl('bronze', 0, 0, 0, 0.18, 0.73, 16, 0.07)
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; chair(b, Math.cos(a) * (w / 2 + 0.25), Math.sin(a) * (w / 2 + 0.25), Math.atan2(-Math.cos(a), -Math.sin(a))) }
  } else {
    b.rbox('woodLight', 0, 0.72, 0, w, 0.05, 0.95, 0.015)
    for (const sx of [-1, 1]) b.box('bronze', sx * (w / 2 - 0.25), 0, 0, 0.05, 0.72, 0.7)
    const per = Math.floor(n / 2)
    for (let i = 0; i < per; i++) {
      const x = -w / 2 + (w / per) * (i + 0.5)
      chair(b, x, 0.7, Math.PI); chair(b, x, -0.7, 0)
    }
  }
  b.cyl('ceramic', 0, 0.77, 0, 0.12, 0.08, 16, 0.16)
}

/** chair facing angle `ang` about Y (0 = facing +Z) at local x, z */
export const chair = (b: Batch, x: number, z: number, ang: number, fab: MK = 'fabricLight') => {
  const c = Math.cos(ang), s = Math.sin(ang)
  const P = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c]
  let p = P(0, 0); b.rbox(fab, p[0], 0.43, p[1], 0.46, 0.08, 0.46, 0.03, ang)
  p = P(0, -0.21); b.rbox(fab, p[0], 0.5, p[1], 0.44, 0.42, 0.06, 0.03, ang)
  for (const lx of [-0.19, 0.19]) for (const lz of [-0.19, 0.19]) { p = P(lx, lz); b.box('bronze', p[0], 0, p[1], 0.025, 0.43, 0.025) }
}

export const bed = (b: Batch, w = 1.8, l = 2.1) => {
  b.rbox('woodDark', 0, 0.1, 0, w + 0.1, 0.25, l + 0.05, 0.03)
  b.rbox('linen', 0, 0.35, 0.02, w, 0.22, l - 0.05, 0.06)
  b.rbox('fabricAccent', 0, 0.55, l / 2 - 0.45, w + 0.04, 0.04, 0.55, 0.02)       // throw
  b.rbox('linen', 0, 0.54, -0.05, w - 0.02, 0.06, l - 0.5, 0.03)                 // duvet
  for (const sx of [-1, 1]) b.rbox('linen', sx * w / 4, 0.57, -l / 2 + 0.3, w / 2 - 0.12, 0.16, 0.42, 0.07)
  b.rbox('fabricDark', 0, 0.1, -l / 2 - 0.05, w + 0.5, 1.25, 0.12, 0.04)        // headboard
  for (const sx of [-1, 1]) { b.rbox('woodDark', sx * (w / 2 + 0.42), 0, -l / 2 + 0.25, 0.48, 0.5, 0.42, 0.02); tableLamp(b, sx * (w / 2 + 0.42), 0.5, -l / 2 + 0.25) }
  b.plane('rug', 0, 0.012, 0.35, w + 1.2, l)
}

export const wardrobe = (b: Batch, w = 2.0, h = 2.5) => {
  b.box('woodLight', 0, 0, 0, w, h, 0.6)
  const n = Math.max(2, Math.round(w / 0.5))
  for (let i = 1; i < n; i++) b.box('woodDark', -w / 2 + (w / n) * i, 0.05, 0.3, 0.01, h - 0.1, 0.01)
  for (let i = 0; i < n; i++) b.box('bronze', -w / 2 + (w / n) * (i + 0.5) + (i % 2 ? -0.18 : 0.18), 0.9, 0.31, 0.02, 0.6, 0.02)
}

export const kitchenRun = (b: Batch, w = 3.0) => {
  b.box('whiteGloss', 0, 0.1, 0, w, 0.78, 0.6); b.box('stoneDark', 0, 0, 0.05, w, 0.1, 0.5)
  b.box('marble', 0, 0.88, 0, w + 0.02, 0.04, 0.62)
  b.box('marble', 0, 0.92, -0.29, w, 0.6, 0.02)                      // splash
  b.box('woodLight', 0, 1.55, -0.12, w, 0.75, 0.36)                  // uppers
  b.box('glowStrip', 0, 1.53, 0.04, w - 0.1, 0.015, 0.03)
  b.box('blackMetal', -w / 4, 0.92, 0, 0.6, 0.01, 0.5)                // hob
  b.box('blackMetal', w / 4, 0.86, 0, 0.5, 0.06, 0.4)                 // sink
  b.box('bronze', w / 4, 0.92, -0.2, 0.03, 0.3, 0.03)
}

export const bookshelf = (b: Batch, w = 1.8, h = 2.2) => {
  const r = rnd(w * 13 + h)
  b.box('woodDark', 0, 0, 0, w, h, 0.04); for (const sx of [-1, 1]) b.box('woodDark', sx * w / 2, 0, 0.15, 0.03, h, 0.32)
  const n = 5
  for (let i = 0; i <= n; i++) b.box('woodDark', 0, (h / n) * i, 0.15, w, 0.03, 0.32)
  const ks: MK[] = ['fabricAccent', 'fabricDark', 'linen', 'leather', 'fabricLight']
  for (let i = 0; i < n; i++) {
    let x = -w / 2 + 0.06
    while (x < w / 2 - 0.15) { const bw = 0.03 + r() * 0.04, bh = 0.2 + r() * 0.12; if (r() < 0.85) b.box(ks[Math.floor(r() * ks.length)], x + bw / 2, (h / n) * i + 0.03, 0.15, bw, bh, 0.22); x += bw + 0.005; if (r() < 0.07) x += 0.25 }
  }
}

export const art = (b: Batch, w = 1.2, h = 0.9, y = 1.5) => {
  b.box('woodDark', 0, y - h / 2, 0, w + 0.06, h + 0.06, 0.04); b.box('artCanvas', 0, y - h / 2 + 0.03, 0.025, w - 0.04, h - 0.04, 0.01)
}

export const pendant = (b: Batch, y: number, drop = 0.8, r = 0.22) => {
  b.cyl('blackMetal', 0, y - drop, 0, 0.004, drop, 4)
  b.sphere('glowShade', 0, y - drop - r * 0.6, 0, r, 1, 0.75, 1, 2)
}

export const downlights = (b: Batch, y: number, xs: number[], zs: number[]) => {
  for (const x of xs) for (const z of zs) b.disc('glowDown', x, y - 0.005, z, 0.07)
}

export const curtains = (b: Batch, w: number, h: number) => {
  const n = Math.round(w / 0.16)
  for (let i = 0; i < n; i++) b.box('sheer', -w / 2 + (i + 0.5) * (w / n), 0.02, (i % 2) * 0.05, w / n * 0.7, h, 0.03)
}

// ---------------------------------------------------------------- amenity pieces

export const treadmill = (b: Batch) => {
  b.rbox('gymRubber', 0, 0.05, 0, 0.8, 0.22, 1.9, 0.05); b.box('blackMetal', 0, 0.27, 0.05, 0.5, 0.005, 1.4)
  for (const sx of [-1, 1]) b.box('blackMetal', sx * 0.34, 0.25, -0.7, 0.05, 1.05, 0.08)
  b.rbox('gymRubber', 0, 1.25, -0.72, 0.78, 0.12, 0.3, 0.04); b.box('tvScreen', 0, 1.35, -0.65, 0.4, 0.25, 0.02)
}
export const bike = (b: Batch) => {
  b.rbox('gymRubber', 0, 0, 0, 0.5, 0.08, 1.1, 0.03); b.box('blackMetal', 0, 0.08, 0.25, 0.06, 0.8, 0.06); b.box('blackMetal', 0, 0.08, -0.3, 0.06, 0.95, 0.06)
  b.rbox('leather', 0, 0.85, 0.25, 0.24, 0.06, 0.3, 0.03); b.box('blackMetal', 0, 1.0, -0.33, 0.5, 0.04, 0.04); b.cylX('bronze', 0, 0.35, -0.1, 0.22, 0.06)
}
export const bench = (b: Batch) => { b.rbox('leather', 0, 0.38, 0, 0.32, 0.08, 1.2, 0.03); b.box('blackMetal', 0, 0, 0.45, 0.05, 0.38, 0.05); b.box('blackMetal', 0, 0, -0.45, 0.05, 0.38, 0.05) }
export const rack = (b: Batch, w = 1.8) => {
  for (const sx of [-1, 1]) b.box('blackMetal', sx * w / 2, 0, 0, 0.05, 0.9, 0.5)
  for (const y of [0.35, 0.7]) { b.box('blackMetal', 0, y, 0, w, 0.03, 0.4); for (let x = -w / 2 + 0.15; x < w / 2; x += 0.2) for (const sx of [-0.15, 0.15]) b.cylX('gymRubber', x + sx * 0.4, y + 0.1, 0, 0.07, 0.1) }
}
export const station = (b: Batch) => {
  b.box('blackMetal', -0.6, 0, -0.4, 0.08, 2.2, 0.08); b.box('blackMetal', 0.6, 0, -0.4, 0.08, 2.2, 0.08); b.box('blackMetal', 0, 2.15, -0.4, 1.3, 0.08, 0.08)
  b.box('blackMetal', 0, 0, -0.45, 0.4, 1.6, 0.25); b.rbox('leather', 0, 0.45, 0.15, 0.4, 0.1, 0.6, 0.03); b.rbox('leather', 0, 0.55, -0.12, 0.4, 0.6, 0.08, 0.03)
}
export const spaBed = (b: Batch) => {
  b.rbox('woodLight', 0, 0, 0, 0.75, 0.62, 1.95, 0.03); b.rbox('linen', 0, 0.62, 0, 0.72, 0.1, 1.9, 0.04)
  b.rbox('linen', 0, 0.72, -0.75, 0.35, 0.08, 0.22, 0.03); tableLamp(b, 0.75, 0, -0.8)
}
export const ttTable = (b: Batch) => {
  b.box('ttBlue', 0, 0.72, 0, 1.525, 0.04, 2.74); b.box('whiteGloss', 0, 0.76, 0, 1.53, 0.003, 0.02); b.box('whiteGloss', 0, 0.76, 0, 0.003, 0.003, 2.74)
  b.box('blackMetal', 0, 0.76, 0, 1.8, 0.15, 0.01)
  for (const sz of [-1, 1]) b.box('blackMetal', 0, 0, sz * 0.9, 1.2, 0.72, 0.06)
}
export const poolTable = (b: Batch) => {
  b.rbox('woodDark', 0, 0.12, 0, 1.45, 0.55, 2.55, 0.06); b.box('feltGreen', 0, 0.67, 0, 1.27, 0.02, 2.37)
  b.box('woodDark', 0, 0.67, 1.22, 1.45, 0.07, 0.1); b.box('woodDark', 0, 0.67, -1.22, 1.45, 0.07, 0.1)
  b.box('woodDark', 0.68, 0.67, 0, 0.1, 0.07, 2.55); b.box('woodDark', -0.68, 0.67, 0, 0.1, 0.07, 2.55)
  for (const sx of [-0.5, 0.5]) for (const sz of [-1, 1]) b.box('woodDark', sx * 1.0, 0, sz * 1.0, 0.16, 0.14, 0.16)
  for (let i = 0; i < 9; i++) b.sphere(i % 3 ? 'fabricAccent' : 'whiteGloss', -0.2 + (i % 3) * 0.06, 0.71, -0.4 - Math.floor(i / 3) * 0.06, 0.028, 1, 1, 1, 1)
  b.cyl('glowShade', 0, 1.65, 0, 0.18, 0.18, 16, 0.12); b.cyl('glowShade', 0, 1.65, 0.8, 0.18, 0.18, 16, 0.12); b.cyl('glowShade', 0, 1.65, -0.8, 0.18, 0.18, 16, 0.12)
}
export const cardTable = (b: Batch) => {
  b.cyl('feltGreen', 0, 0.72, 0, 0.55, 0.04, 28); b.cyl('woodDark', 0, 0.7, 0, 0.6, 0.03, 28); b.cyl('bronze', 0, 0, 0, 0.1, 0.7, 12, 0.05)
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; chair(b, Math.cos(a) * 0.85, Math.sin(a) * 0.85, Math.atan2(-Math.cos(a), -Math.sin(a)), 'leather') }
}
export const banquetTable = (b: Batch) => {
  b.cyl('linen', 0, 0.03, 0, 0.92, 0.72, 32, 0.8); b.cyl('linen', 0, 0.75, 0, 0.82, 0.02, 32)
  b.cyl('glowShade', 0, 0.77, 0, 0.05, 0.12, 8); b.sphere('plantLeaf', 0, 0.95, 0, 0.14, 1, 0.8, 1, 1)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; chair(b, Math.cos(a) * 1.12, Math.sin(a) * 1.12, Math.atan2(-Math.cos(a), -Math.sin(a)), 'linen') }
}
export const chandelier = (b: Batch, y: number, r = 0.7) => {
  b.cyl('bronze', 0, y - 0.6, 0, 0.006, 0.6, 4)
  for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry(r - i * 0.18, 0.025, 8, 40); g.rotateX(Math.PI / 2); g.translate(0, y - 0.7 - i * 0.12, 0); b.push('glowShade', g) }
}
export const lounger = (b: Batch) => {
  b.rbox('woodLight', 0, 0.18, 0.15, 0.7, 0.1, 1.5, 0.03); b.rbox('linen', 0, 0.28, 0.15, 0.65, 0.08, 1.45, 0.04)
  const g = new RoundedBoxGeometry(0.65, 0.08, 0.6, 2, 0.04); g.rotateX(-0.9); g.translate(0, 0.45, -0.75); b.push('linen', g)
  for (const sx of [-1, 1]) for (const sz of [-0.5, 0.8]) b.box('woodLight', sx * 0.3, 0, sz, 0.05, 0.18, 0.05)
}
export const umbrella = (b: Batch) => {
  b.cyl('woodLight', 0, 0, 0, 0.03, 2.4, 8); const g = new THREE.ConeGeometry(1.4, 0.45, 8, 1, true); g.translate(0, 2.45, 0); b.push('canvas', g)
}
export const reception = (b: Batch, w = 2.6) => {
  b.rbox('marble', 0, 0, 0, w, 1.05, 0.7, 0.04); b.box('bronze', 0, 0.08, 0.36, w - 0.1, 0.04, 0.01); b.box('glowStrip', 0, 0.02, 0.37, w - 0.2, 0.02, 0.01)
  b.box('stoneDark', 0, 1.05, 0, w + 0.1, 0.04, 0.78); b.cyl('ceramic', w / 2 - 0.3, 1.09, 0, 0.1, 0.35, 12, 0.07)
  b.sphere('plantLeaf', w / 2 - 0.3, 1.55, 0, 0.18, 1, 1.2, 1, 1)
}
export const counter = (b: Batch, w = 4) => { b.box('stoneDark', 0, 0, 0, w, 0.95, 0.7); b.box('marble', 0, 0.95, 0, w + 0.05, 0.04, 0.75); b.box('glowStrip', 0, 0.05, 0.36, w - 0.1, 0.02, 0.01) }
export const kidsPlay = (b: Batch) => {
  b.plane('rugKids', 0, 0.012, 0, 3.2, 2.4)
  const cols: MK[] = ['kidsA', 'kidsB', 'kidsC']
  for (let i = 0; i < 4; i++) { const a = i * 1.57; chair(b, Math.cos(a) * 0.55, Math.sin(a) * 0.55, Math.atan2(-Math.cos(a), -Math.sin(a)), cols[i % 3]) }
  b.cyl('kidsB', 0, 0, 0, 0.45, 0.5, 24)
  b.rbox('kidsA', 1.2, 0, 0.6, 0.6, 0.6, 0.6, 0.08); b.rbox('kidsC', 1.2, 0.6, 0.6, 0.45, 0.45, 0.45, 0.08); b.sphere('kidsB', -1.2, 0.25, 0.7, 0.25)
}
export const partition = (b: Batch, w: number, h = 2.7, k: MK = 'wallPanel') => b.box(k, 0, 0, 0, w, h, 0.1)

// ---------------------------------------------------------------- cars

type V2 = [number, number]
/** car body specs (side profile z along the length, rear at -L/2, y up; glasshouse; roof; wheels) */
export type CarKind = 'saloon' | 'suv' | 'hatch'
interface CarSpec { L: number; W: number; ctl: V2[]; glass: V2[]; roof: V2[]; wz: number; wr: number; belt: number; tailY: number; headY: number }
export const CAR_SPECS: Record<CarKind, CarSpec> = {
  // executive saloon for the 5.50 m CAD bays (and the arrival car)
  saloon: { L: 5.1, W: 1.9, ctl: [[-2.5, 0.3], [-2.55, 0.62], [-2.44, 0.9], [-2.2, 0.98], [-1.55, 1.0], [0.9, 1.0], [1.6, 0.96], [2.3, 0.84], [2.52, 0.66], [2.5, 0.34], [2.1, 0.24], [-2.1, 0.24]],
    glass: [[-1.5, 0.99], [-0.88, 1.4], [0.5, 1.42], [1.25, 0.99]], roof: [[-0.86, 1.4], [-0.8, 1.455], [0.42, 1.465], [0.5, 1.415]], wz: 1.5, wr: 0.35, belt: 1.0, tailY: 0.8, headY: 0.72 },
  // full size luxury SUV, also for the 5.50 m bays
  suv: { L: 5.0, W: 1.98, ctl: [[-2.42, 0.42], [-2.48, 0.8], [-2.4, 1.12], [-2.1, 1.2], [-1.4, 1.22], [1.0, 1.22], [1.7, 1.15], [2.35, 1.0], [2.5, 0.75], [2.48, 0.45], [2.1, 0.34], [-2.1, 0.34]],
    glass: [[-2.2, 1.2], [-2.06, 1.72], [0.55, 1.74], [1.3, 1.21]], roof: [[-2.05, 1.72], [-2.0, 1.785], [0.5, 1.795], [0.56, 1.74]], wz: 1.48, wr: 0.41, belt: 1.22, tailY: 1.05, headY: 0.92 },
  // compact hatchback for the 4.51 m CAD bays
  hatch: { L: 3.95, W: 1.74, ctl: [[-1.9, 0.32], [-1.96, 0.6], [-1.92, 0.9], [-1.8, 1.0], [-1.2, 1.02], [0.5, 1.02], [1.2, 0.92], [1.8, 0.78], [1.98, 0.6], [1.96, 0.36], [1.6, 0.26], [-1.6, 0.26]],
    glass: [[-1.84, 1.0], [-1.64, 1.42], [0.0, 1.46], [0.78, 1.0]], roof: [[-1.63, 1.42], [-1.58, 1.48], [-0.06, 1.5], [0.0, 1.46]], wz: 1.25, wr: 0.31, belt: 1.02, tailY: 0.86, headY: 0.74 },
}
/** a car, local front = +Z, floor = 0 */
export const carModel = (b: Batch, kind: CarKind, paint: MK = 'carPiano') => {
  const S = CAR_SPECS[kind], W = S.W, hl = S.L / 2
  const ext = (pts: V2[], depth: number, bev: number, k: MK, dx = 0) => {
    const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); sh.closePath()
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - 2 * bev, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 12 })
    g.translate(0, 0, -(depth - 2 * bev) / 2); g.rotateY(-Math.PI / 2); g.translate(dx, 0, 0); b.push(k, g)
  }
  const body: V2[] = []; const ctl = S.ctl
  for (let i = 0; i < ctl.length; i++) {
    const p0 = ctl[i], p1 = ctl[(i + 1) % ctl.length], p2 = ctl[(i + 2) % ctl.length]
    const m0: V2 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], m1: V2 = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2]
    for (let t = 0; t < 1; t += 0.2) body.push([(1 - t) ** 2 * m0[0] + 2 * (1 - t) * t * p1[0] + t * t * m1[0], (1 - t) ** 2 * m0[1] + 2 * (1 - t) * t * p1[1] + t * t * m1[1]])
  }
  ext(body, W, 0.1, paint)
  ext(S.glass, W - 0.24, 0.06, 'carGlass')
  ext(S.roof, W - 0.3, 0.04, paint)
  const gl = S.glass[3][0] - S.glass[0][0]
  for (const sx of [-1, 1]) b.box('chrome', sx * (W / 2 - 0.02), S.belt, (S.glass[0][0] + S.glass[3][0]) / 2, 0.02, 0.025, gl)
  b.box('chrome', 0, S.tailY - 0.14, -hl - 0.06, W * 0.58, 0.025, 0.02)
  for (const sx of [-1, 1]) { b.rbox('chrome', sx * 0.42, 0.3 + (kind === 'suv' ? 0.1 : 0), -hl - 0.02, 0.24, 0.08, 0.06, 0.02); b.rbox('glowTailBright', sx * W * 0.31, S.tailY, -hl - 0.04, W * 0.32, 0.1, 0.05, 0.02); b.rbox('glowTailBright', sx * (W / 2 - 0.06), S.tailY - 0.04, -hl + 0.1, 0.12, 0.13, 0.3, 0.03) }
  b.box('glowTailBright', 0, S.tailY + 0.04, -hl - 0.055, W * 0.33, 0.03, 0.02)
  b.box('linen', 0, S.tailY - 0.34, -hl - 0.06, 0.52, 0.12, 0.015)
  // grille: tall chrome-framed on the saloon and SUV, slim on the hatch
  if (kind !== 'hatch') { b.rbox('carGlass', 0, S.headY - 0.12, hl + 0.01, 0.62, kind === 'suv' ? 0.42 : 0.28, 0.04, 0.03); b.box('chrome', 0, S.headY + (kind === 'suv' ? 0.1 : 0.03), hl + 0.03, 0.66, 0.025, 0.02) }
  else b.rbox('carGlass', 0, S.headY - 0.16, hl + 0.01, 0.9, 0.12, 0.04, 0.03)
  for (const sx of [-1, 1]) { b.rbox('glowHead', sx * W * 0.33, S.headY, hl + 0.1 - 0.04, 0.38, 0.06, 0.06, 0.02); b.box(paint, sx * (W / 2 + 0.01), S.belt + 0.02, S.glass[3][0] - 0.1, 0.12, 0.08, 0.2) }
  if (kind === 'suv') for (const sx of [-1, 1]) b.box('chrome', sx * (W / 2 - 0.25), S.roof[2][1] + 0.03, -0.75, 0.04, 0.04, 1.6)   // roof rails
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.cylX('tyre', sx * (W / 2 - 0.08), S.wr, sz * S.wz, S.wr, 0.24, 28)
    const rim = new THREE.CylinderGeometry(S.wr * 0.66, S.wr * 0.66, 0.03, 24); rim.rotateZ(Math.PI / 2); rim.translate(sx * (W / 2 + 0.045), S.wr, sz * S.wz); b.push('chrome', rim)
  }
}
/** the arrival car */
export const saloon = (b: Batch, paint: MK = 'carPiano') => carModel(b, 'saloon', paint)

/** paints: the big bays mostly piano black and graphite, the hatches brighter */
const CAR_COLS: MK[] = ['carPiano', 'carPiano', 'carGraphite', 'carPiano', 'carSilver', 'carPiano', 'carPearl', 'carPiano']
const HATCH_COLS: MK[] = ['carPearl', 'carSilver', 'carGraphite', 'carPearl', 'carPiano', 'carSilver']
export const car = (b: Batch, i: number, _L = 4.6) => saloon(b, CAR_COLS[i % CAR_COLS.length])

export const rnd = (seed: number) => { let s = Math.floor(Math.abs(seed) * 9301 + 49297) % 233280 || 1; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 } }

/** Many parked saloons as GPU instances: the saloon is built once and every material becomes one InstancedMesh
 *  (the body paint one per colour). Each car: plan position, floor level, facing (fx, fz). */
export interface CarSlot { x: number; y: number; z: number; fx: number; fz: number; s?: number; kind?: CarKind; L?: number; W?: number }
export const carFleet = (name: string, cars: CarSlot[], M: MaterialLib) => {
  const grp = new THREE.Group(); grp.name = name
  const m = new THREE.Matrix4()
  for (const kind of ['saloon', 'suv', 'hatch'] as CarKind[]) {
    const mine = cars.filter((c) => (c.kind ?? 'saloon') === kind); if (!mine.length) continue
    const cols = kind === 'hatch' ? HATCH_COLS : CAR_COLS
    const b = new Batch(); b.at(0, 0, 0); carModel(b, kind, 'carPiano')
    for (const [k, gs] of b.parts) {
      const g = mergeGeometries(gs, false); gs.forEach((q) => q.dispose()); if (!g) continue
      const sets: [MK, CarSlot[]][] = k === 'carPiano'
        ? [...new Set(cols)].map((c) => [c, mine.filter((_, i) => cols[i % cols.length] === c)] as [MK, CarSlot[]])
        : [[k, mine]]
      for (const [mk, list] of sets) {
        if (!list.length) continue
        const im = new THREE.InstancedMesh(g, M[mk] as THREE.Material, list.length); im.name = `${name}_${kind}_${String(mk)}`
        list.forEach((c, i) => { m.makeRotationY(Math.atan2(c.fx, c.fz)).multiply(new THREE.Matrix4().makeScale(1, 1, c.s ?? 1)).setPosition(c.x, c.y, c.z); im.setMatrixAt(i, m) })
        im.instanceMatrix.needsUpdate = true; im.computeBoundingBox(); im.computeBoundingSphere()
        im.castShadow = !String(mk).startsWith('glow') && mk !== 'glassClear'; im.receiveShadow = false
        grp.add(im)
      }
    }
  }
  return grp
}
