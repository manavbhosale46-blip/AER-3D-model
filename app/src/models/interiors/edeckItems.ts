import * as THREE from 'three'
import ITEMS from '../../config/edeckItems.json'
import type { MK } from './kit'
import { Batch, sofa, armchair, coffeeTable, sideTable, floorLamp, plant, chair, treadmill, bike, bench, rug, bookshelf, wardrobe, bed, ttTable, poolTable, tableLamp, rnd } from './kit'

/** Loose furniture and equipment of the 6th and 7th E-deck floors, placed one by one from the presentation plans
 *  (Redevelopment presentation sheets 16 and 17, registered to the CAD; positions in config/edeckItems.json,
 *  traced in scratch ed2/items.py). Every item's front is local +Z, set by (fx, fz). */
interface It { f: '6' | '7'; k: string; x: number; z: number; fx: number; fz: number; w?: number; d?: number; n?: number; sofa?: number; small?: number }

export const buildEdeckItems = (b: Batch, floorY: (f: '6' | '7') => number) => {
  for (const [idx, it] of (ITEMS as unknown as It[]).entries()) {
    const y = floorY(it.f), h = Math.atan2(it.fx, it.fz), c = Math.cos(h), s = Math.sin(h)
    /** place at a local offset (lx, lz) of the item, turned by ang */
    const at = (lx = 0, lz = 0, ang = 0, dy = 0) => b.atAng(it.x + lx * c + lz * s, y + dy, it.z - lx * s + lz * c, h + ang)
    at()
    const fn = K[it.k]
    if (fn) fn(b, it, at, idx)
  }
}
type At = (lx?: number, lz?: number, ang?: number, dy?: number) => Batch
type F = (b: Batch, it: It, at: At, i: number) => void

// ------------------------------------------------------------------ shared pieces
const loungeChair = (b: Batch, fab: MK) => {
  // tub chair: curved shell, deep seat cushion, brass sled base
  const sh = new THREE.CylinderGeometry(0.42, 0.38, 0.5, 24, 1, true, Math.PI * 0.2, Math.PI * 1.6); sh.rotateY(Math.PI / 2 + Math.PI); sh.translate(0, 0.42, 0); b.push(fab, sh)
  b.cyl(fab, 0, 0.17, 0, 0.4, 0.28, 24); b.cyl(fab, 0, 0.45, 0.02, 0.36, 0.1, 24)
  b.box('brass', 0, 0, 0.3, 0.7, 0.02, 0.02); b.box('brass', 0, 0, -0.3, 0.7, 0.02, 0.02); for (const sx of [-1, 1]) b.box('brass', sx * 0.34, 0, 0, 0.02, 0.17, 0.62)
}
const stool = (b: Batch, x: number, z: number, hgt = 0.75) => { b.cyl('brass', x, 0, z, 0.2, 0.02, 16); b.cyl('chrome', x, 0.02, z, 0.025, hgt - 0.06, 8); b.cyl('leather', x, hgt - 0.06, z, 0.2, 0.08, 18); b.cyl('brass', x, 0.28, z, 0.16, 0.015, 16) }
const officeChair = (b: Batch, x: number, z: number, ang: number) => {
  const cs = Math.cos(ang), sn = Math.sin(ang), P = (lx: number, lz: number): [number, number] => [x + lx * cs + lz * sn, z - lx * sn + lz * cs]
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; b.box('chrome', x + Math.cos(a) * 0.15, 0.03, z + Math.sin(a) * 0.15, 0.3, 0.03, 0.04, -a) }
  b.cyl('chrome', x, 0.05, z, 0.03, 0.38, 8)
  let p = P(0, 0.02); b.box('leather', p[0], 0.43, p[1], 0.52, 0.09, 0.5, ang)
  p = P(0, -0.24); b.box('leather', p[0], 0.55, p[1], 0.5, 0.62, 0.07, ang)
  for (const sx of [-1, 1]) { p = P(sx * 0.27, 0); b.box('chrome', p[0], 0.52, p[1], 0.04, 0.2, 0.3, ang) }
}
const monitor = (b: Batch, x: number, z: number, y: number) => { b.box('graphite', x, y, z - 0.05, 0.2, 0.01, 0.16); b.box('graphite', x, y, z - 0.08, 0.04, 0.3, 0.03); b.rbox('blackMetal', x, y + 0.14, z - 0.06, 0.62, 0.38, 0.03, 0.01); b.box('tvScreen', x, y + 0.16, z - 0.044, 0.58, 0.34, 0.005) }
const weightStack = (b: Batch, x: number, z: number) => { b.box('chrome', x - 0.12, 0, z, 0.04, 2.1, 0.04); b.box('chrome', x + 0.12, 0, z, 0.04, 2.1, 0.04); for (let k = 0; k < 12; k++) b.box('blackMetal', x, 0.08 + k * 0.055, z, 0.32, 0.05, 0.16); b.rbox('glassClear', x, 0.05, z + 0.12, 0.36, 1.1, 0.02, 0.01) }
const frame = (b: Batch, w: number, hgt: number, d: number) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('graphite', sx * w / 2, 0, sz * d / 2, 0.08, hgt, 0.08); for (const sz of [-1, 1]) b.box('graphite', 0, hgt - 0.08, sz * d / 2, w, 0.08, 0.08); b.box('graphite', 0, 0, 0, w, 0.05, d) }
const pad = (b: Batch, x: number, y: number, z: number, w: number, d: number, ry = 0) => b.rbox('leather', x, y, z, w, 0.09, d, 0.035, ry)
const smallTable = (b: Batch, x: number, z: number, r = 0.45, hgt = 0.74, top: MK = 'marble') => { b.cyl(top, x, hgt - 0.03, z, r, 0.03, 32); b.cyl('brass', x, 0, z, 0.2, 0.02, 20); b.cyl('brass', x, 0.02, z, 0.035, hgt - 0.05, 10) }

// ------------------------------------------------------------------ kinds
const K: Record<string, F> = {
  // ---------------- 6th: banquet
  banqRound: (b, it, at, i) => {
    const tr = it.small ? 0.5 : 0.6, cr = it.small ? 0.72 : 0.82
    // 4-seat round as drawn on sheet 16: floor-length ivory cloth, gold charger plates, crystal and floral centrepiece,
    // chiavari chairs with ivory cushions on the diagonals
    b.cyl('linen', 0, 0.02, 0, tr, 0.73, 28, tr - 0.05); b.cyl('linen', 0, 0.75, 0, tr - 0.04, 0.02, 28); b.cyl('goldPolished', 0, 0.765, 0, 0.2, 0.005, 24)
    b.cyl('crystal', 0, 0.77, 0, 0.05, 0.42, 10, 0.09)
    const r = rnd(i + 3); for (let k = 0; k < 11; k++) { const a = r() * Math.PI * 2, q = r() * 0.12; b.sphere(k % 3 ? 'linen' : 'flowerRed', Math.cos(a) * q, 1.22 + r() * 0.08, Math.sin(a) * q, 0.07, 1, 1, 1, 0) }
    for (let k = 0; k < 5; k++) b.sphere('leafLight', Math.cos(k * 1.26) * 0.16, 1.15, Math.sin(k * 1.26) * 0.16, 0.06, 1.5, 0.5, 1, 0)
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; b.cyl('goldPolished', Math.cos(a) * 0.38, 0.77, Math.sin(a) * 0.38, 0.15, 0.006, 16); b.cyl('whiteGloss', Math.cos(a) * 0.38, 0.776, Math.sin(a) * 0.38, 0.12, 0.008, 16); b.cyl('glassClear', Math.cos(a + 0.35) * 0.4, 0.77, Math.sin(a + 0.35) * 0.4, 0.03, 0.17, 8) }
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; at(Math.cos(a) * cr, Math.sin(a) * cr, Math.atan2(-Math.cos(a), -Math.sin(a)))
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('goldPolished', sx * 0.19, 0, sz * 0.18, 0.025, sz < 0 ? 0.98 : 0.45, 0.025)
      b.box('linen', 0, 0.45, 0.01, 0.44, 0.07, 0.42); for (let m = 0; m < 4; m++) b.box('goldPolished', -0.14 + m * 0.093, 0.58, -0.18, 0.016, 0.38, 0.016); b.box('goldPolished', 0, 0.96, -0.18, 0.42, 0.03, 0.03) }
  },
  theatreChair: (b) => {
    // upholstered banquet chair in theatre rows (gold chiavari frame, ivory seat)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('goldPolished', sx * 0.2, 0, sz * 0.19, 0.025, sz < 0 ? 0.98 : 0.45, 0.025)
    b.box('boucle', 0, 0.45, 0.01, 0.46, 0.07, 0.44)
    for (let k = 0; k < 4; k++) b.box('goldPolished', -0.15 + k * 0.1, 0.58, -0.19, 0.016, 0.38, 0.016)
    b.box('goldPolished', 0, 0.96, -0.19, 0.44, 0.03, 0.03)
  },
  stage: (b, it) => {
    const w = it.w ?? 7, d = it.d ?? 1.6
    b.rbox('woodDark', 0, 0, 0, w, 0.6, d, 0.02); b.box('glowStrip', 0, 0.56, d / 2 + 0.005, w - 0.1, 0.02, 0.01)
    b.box('carpet', 0, 0.6, 0, w - 0.1, 0.01, d - 0.1)
    for (const sx of [-1, 1]) { b.box('woodDark', sx * (w / 2 - 0.6), 0, d / 2 + 0.3, 1.2, 0.2, 0.3); b.box('woodDark', sx * (w / 2 - 0.6), 0, d / 2 + 0.6, 1.2, 0.4, 0.3) }
    // pleated champagne drape on the back wall up the double height, LED wall in the middle
    for (let x = -w / 2; x <= w / 2; x += 0.08) { const k = Math.round(x / 0.08) % 2; b.box(k ? 'goldPolished' : 'champagneMetal', x, 0.6, -d / 2 - 0.12 + k * 0.03, 0.05, 6.2, 0.06) }
    b.box('blackMetal', 0, 1.7, -d / 2 - 0.02, Math.min(4.2, w - 2), 2.4, 0.06); b.box('tvScreen', 0, 1.75, -d / 2 + 0.015, Math.min(4.1, w - 2.1), 2.3, 0.01)
    b.box('woodDark', -w / 4, 0.6, 0.1, 0.55, 1.1, 0.45); b.box('brass', -w / 4, 1.7, 0.1, 0.6, 0.03, 0.5); b.cyl('chrome', -w / 4 + 0.15, 1.73, 0.2, 0.008, 0.35, 6)
    for (const sx of [-1, 1]) { b.cyl('ceramic', sx * (w / 2 - 0.4), 0.6, -0.2, 0.3, 0.8, 16, 0.22); for (let k = 0; k < 9; k++) b.sphere(k % 3 ? 'flowerRed' : 'linen', sx * (w / 2 - 0.4) + Math.cos(k) * 0.2, 1.6 + (k % 3) * 0.1, -0.2 + Math.sin(k) * 0.2, 0.12, 1, 1, 1, 1) }
  },
  buffet: (b, it) => {
    const w = it.w ?? 4
    b.rbox('stoneBeige', 0, 0, 0, w, 0.88, 0.8, 0.03); b.box('marbleNero', 0, 0.88, 0, w + 0.06, 0.04, 0.86); b.box('glowStrip', 0, 0.06, 0.41, w - 0.1, 0.02, 0.01)
    for (let x = -w / 2 + 0.25; x < w / 2; x += 0.24) b.box('brass', x, 0.12, 0.405, 0.02, 0.7, 0.01)
    const n = Math.max(2, Math.floor(w / 0.8))
    for (let k = 0; k < n; k++) { const x = -w / 2 + (w / n) * (k + 0.5); b.box('chrome', x, 0.92, 0, 0.6, 0.08, 0.42); b.sphere('chrome', x, 1.02, 0, 0.24, 1, 0.45, 0.8, 1) }
    b.box('glassClear', 0, 1.3, 0.1, w, 0.01, 0.45); for (const sx of [-1, 1]) b.box('chrome', sx * (w / 2 - 0.05), 0.92, 0.1, 0.02, 0.4, 0.02)
  },
  // ---------------- lobbies, society offices, pre function
  lounge: (b, it, at) => {
    const w = it.sofa ?? 2.4
    at(0, 0.05); rug(b, w + 2.2, 3.4)
    at(0, -1.0); sofa(b, w, 0.95, 'boucle')
    at(0, 0); coffeeTable(b, Math.min(1.3, w - 0.8), 0.7, false)
    for (const sx of [-1, 1]) { at(sx * (w / 2 + 0.75), 0.05, -sx * Math.PI / 2); loungeChair(b, 'velvetGreen') }
    for (const sx of [-1, 1]) { at(sx * (w / 2 + 0.35), -1.05); sideTable(b); tableLamp(b, 0, 0.58, 0) }
  },
  plant: (b, _it, at) => { at(); plant(b, 2.0, 0.55); b.cyl('brass', 0, 0, 0, 0.3, 0.06, 20) },
  console: (b, it) => {
    const w = it.w ?? 1.6
    b.rbox('marbleNero', 0, 0.78, 0, w, 0.05, 0.42, 0.01); for (const sx of [-1, 1]) b.box('brass', sx * (w / 2 - 0.08), 0, 0, 0.04, 0.78, 0.38)
    b.box('brass', 0, 0.12, 0, w - 0.1, 0.02, 0.36)
    b.cyl('ceramic', -w / 4, 0.83, 0, 0.12, 0.4, 14, 0.07); for (let k = 0; k < 5; k++) b.sphere('flowerRed', -w / 4 + Math.cos(k * 1.3) * 0.12, 1.35, Math.sin(k * 1.3) * 0.08, 0.08, 1, 1, 1, 1)
    tableLamp(b, w / 3, 0.83, 0)
    b.box('woodDark', 0, 1.15, -0.23, w * 0.9, 1.0, 0.03); b.box('artCanvas', 0, 1.2, -0.21, w * 0.9 - 0.08, 0.9, 0.01)
  },
  deskRow: (b, it) => {
    // reception / office desk: walnut and marble, chairs on the +Z side
    const w = it.w ?? 2.3, n = it.n ?? 3
    b.rbox('woodDark', 0, 0, 0, w, 0.74, 0.75, 0.02); b.box('marble', 0, 0.74, 0, w + 0.04, 0.03, 0.8); b.box('brass', 0, 0.06, -0.38, w - 0.1, 0.02, 0.01)
    for (let k = 0; k < n; k++) { const x = -w / 2 + (w / n) * (k + 0.5); officeChair(b, x, 0.72, Math.PI); if (k % 2 === 0) monitor(b, x, 0, 0.77) }
    tableLamp(b, w / 2 - 0.2, 0.77, -0.2)
  },
  deskSingle: (b, it) => {
    // director's desk: chair behind (-Z), two visitor chairs in front
    const w = it.w ?? 1.6
    b.rbox('woodDark', 0, 0, 0, w, 0.75, 0.8, 0.02); b.rbox('leather', 0, 0.75, 0, w - 0.2, 0.01, 0.55, 0.01)
    officeChair(b, 0, -0.75, 0); for (const sx of [-1, 1]) chair(b, sx * 0.4, 0.85, Math.PI, 'velvetGreen')
    monitor(b, 0.3, -0.15, 0.76); tableLamp(b, -w / 2 + 0.2, 0.76, -0.2)
  },
  storage: (b, it) => {
    const w = it.w ?? 3.6, n = Math.max(2, Math.round(w / 0.6))
    b.box('woodDark', 0, 0, 0, w, 2.3, 0.45)
    for (let k = 1; k < n; k++) b.box('blackMetal', -w / 2 + (w / n) * k, 0.05, 0.23, 0.008, 2.2, 0.005)
    for (let k = 0; k < n; k++) b.box('brass', -w / 2 + (w / n) * (k + 0.5) + (k % 2 ? -0.22 : 0.22), 0.95, 0.235, 0.015, 0.4, 0.015)
    b.box('glowStrip', 0, 2.25, 0.23, w - 0.1, 0.015, 0.01)
  },
  deskPair: (b) => {
    b.rbox('woodDark', 0, 0, 0, 1.6, 0.75, 0.75, 0.02); b.box('marble', 0, 0.75, 0, 1.64, 0.03, 0.8)
    officeChair(b, 0, -0.72, 0); for (const sx of [-1, 1]) chair(b, sx * 0.4, 0.8, Math.PI, 'leather'); monitor(b, 0, -0.12, 0.78)
  },
  cocktail: (b) => {
    // standing poseur table dressed in ivory with gold sash and a glass bud vase
    b.cyl('linen', 0, 0, 0, 0.42, 1.08, 24, 0.33); b.cyl('linen', 0, 1.08, 0, 0.34, 0.02, 24); b.cyl('goldPolished', 0, 0.55, 0, 0.4, 0.1, 24, 0.37)
    b.cyl('crystal', 0, 1.1, 0, 0.04, 0.22, 10); b.sphere('flowerRed', 0, 1.36, 0, 0.07, 1, 1, 1, 1)
  },
  welcomeBar: (b, it) => {
    const w = it.w ?? 2.6
    b.rbox('onyx', 0, 0, 0, w, 1.05, 0.65, 0.03); b.box('glowStrip', 0, 0.05, 0.33, w - 0.1, 0.02, 0.01); b.box('goldPolished', 0, 1.05, 0, w + 0.08, 0.04, 0.72)
    b.box('marbleNero', 0, 0, -0.9, w, 0.9, 0.5); b.box('glassClear', 0, 1.2, -1.1, w, 0.01, 0.25); b.box('glassClear', 0, 1.6, -1.1, w, 0.01, 0.25)
    for (let k = 0; k < 14; k++) b.cyl(k % 3 ? 'glassClear' : 'bronze', -w / 2 + 0.15 + k * (w - 0.3) / 13, 1.21 + (k % 2) * 0.4, -1.1, 0.04, 0.3, 8)
    b.box('mirror', 0, 1.0, -1.18, w, 1.2, 0.02)
    for (let k = 0; k < 3; k++) { b.cyl('crystal', -w / 3 + k * w / 3, 1.09, 0.1, 0.035, 0.16, 8) }
  },
  flowerArch: (b) => {
    // floral arch framing the banquet doors
    const g = new THREE.TorusGeometry(1.3, 0.05, 8, 40, Math.PI); g.translate(0, 1.1, 0); b.push('goldPolished', g)
    for (const sx of [-1, 1]) b.cyl('goldPolished', sx * 1.3, 0, 0, 0.05, 1.1, 10)
    const r = rnd(5); for (let k = 0; k < 70; k++) { const a = r() * Math.PI, rr = 1.3 + (r() - 0.5) * 0.18; b.sphere(k % 3 === 0 ? 'leafLight' : k % 3 === 1 ? 'flowerRed' : 'linen', Math.cos(a) * rr, 1.1 + Math.sin(a) * rr, (r() - 0.5) * 0.2, 0.09 + r() * 0.05, 1, 1, 1, 0) }
    for (const sx of [-1, 1]) for (let k = 0; k < 12; k++) b.sphere(k % 2 ? 'leafLight' : 'flowerRed', sx * 1.3 + (r() - 0.5) * 0.2, 0.15 + k * 0.08, (r() - 0.5) * 0.2, 0.1, 1, 1, 1, 0)
  },
  // ---------------- gym (6th)
  plateMachine: (b) => { frame(b, 1.2, 1.6, 1.4); pad(b, 0, 0.5, 0.1, 0.4, 0.9); b.rbox('leather', 0, 0.6, -0.45, 0.4, 0.7, 0.08, 0.03); for (const sx of [-1, 1]) { b.cylX('chrome', sx * 0.55, 0.9, -0.2, 0.02, 0.3); for (let k = 0; k < 3; k++) b.cylX('blackMetal', sx * (0.72 + k * 0.04), 0.9, -0.2, 0.22 - k * 0.04, 0.03, 24) } b.box('ttBlue', 0, 1.52, 0.7, 1.2, 0.08, 0.02) },
  legPress: (b) => { b.box('graphite', 0, 0, 0, 0.8, 0.12, 2.2); const g = new THREE.BoxGeometry(0.8, 0.08, 1.8); g.rotateX(-0.75); g.translate(0, 0.75, 0.2); b.push('graphite', g); pad(b, 0, 0.35, 0.7, 0.55, 0.6, 0); const s = new THREE.BoxGeometry(0.55, 0.08, 0.7); s.rotateX(-1.1); s.translate(0, 0.75, 1.05); b.push('leather', s); b.box('chrome', 0, 0.9, -0.3, 0.75, 0.6, 0.06); for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) b.cylX('blackMetal', sx * (0.5 + k * 0.04), 1.15, -0.3, 0.22 - k * 0.04, 0.03, 24) },
  multiStation: (b) => { frame(b, 2.4, 2.3, 1.6); weightStack(b, -0.7, -0.6); weightStack(b, 0.7, -0.6); pad(b, -0.7, 0.45, 0.2, 0.4, 0.6); pad(b, 0.7, 0.45, 0.2, 0.4, 0.6); b.rbox('leather', -0.7, 0.55, -0.15, 0.4, 0.6, 0.08, 0.03); b.rbox('leather', 0.7, 0.55, -0.15, 0.4, 0.6, 0.08, 0.03); b.cylX('chrome', 0, 2.1, 0.5, 0.02, 1.6); b.box('ttBlue', 0, 2.2, 0.8, 2.4, 0.08, 0.02) },
  machine: (b, _it, _at, i) => {
    // selectorised strength machine (alternating chest press / lat pulldown / seated row) with a glass guard on the stack
    weightStack(b, 0, -0.45); b.box('graphite', 0, 0, -0.45, 0.5, 0.06, 0.4); b.box('graphite', 0, 0, 0.1, 0.12, 0.08, 1.0)
    b.box('graphite', 0, 0, 0.25, 0.08, 0.45, 0.08); pad(b, 0, 0.45, 0.3, 0.42, 0.42)
    if (i % 3 === 0) { b.rbox('leather', 0, 0.55, 0.0, 0.42, 0.65, 0.08, 0.03); for (const sx of [-1, 1]) b.cylX('chrome', sx * 0.3, 1.0, 0.2, 0.02, 0.35) }
    else if (i % 3 === 1) { b.box('chrome', 0, 2.1, -0.1, 0.06, 0.06, 0.9); b.cylX('chrome', 0, 1.9, 0.3, 0.018, 1.2); for (const sx of [-1, 1]) b.box('leather', sx * 0.15, 0.72, 0.35, 0.12, 0.12, 0.16) }
    else { b.rbox('leather', 0, 0.55, 0.65, 0.3, 0.4, 0.08, 0.03); b.cylX('chrome', 0, 0.85, -0.05, 0.018, 0.5) }
    b.box('ttBlue', 0, 2.06, -0.32, 0.4, 0.06, 0.02)
  },
  treadmill: (b) => { treadmill(b); b.box('glowStrip', 0, 0.06, 0.96, 0.7, 0.02, 0.01); b.box('tvScreen', 0, 1.33, -0.6, 0.5, 0.3, 0.015) },
  cableCross: (b) => { for (const sx of [-1, 1]) { b.box('graphite', sx * 1.4, 0, 0, 0.35, 2.4, 0.5); weightStack(b, sx * 1.4, 0.3) } b.box('graphite', 0, 2.35, 0, 3.15, 0.1, 0.1); for (let k = 0; k < 5; k++) b.cylX('chrome', -0.6 + k * 0.3, 2.3, 0.05, 0.015, 0.25); b.plane('rugKids', 0, 0.02, 0.4, 2.2, 1.2) },
  dbRack: (b, it) => {
    const w = it.w ?? 2.6
    for (const sx of [-1, 1]) b.box('graphite', sx * w / 2, 0, 0, 0.06, 0.95, 0.55)
    for (const [y, z] of [[0.4, 0.1], [0.8, -0.08]] as [number, number][]) { b.box('chrome', 0, y, z, w, 0.03, 0.3); const n = Math.floor(w / 0.26); for (let k = 0; k < n; k++) { const x = -w / 2 + 0.13 + k * 0.26, rr = 0.05 + (k / n) * 0.05; b.cylX('chrome', x, y + 0.03 + rr, z, 0.015, 0.22); for (const ex of [-0.08, 0.08]) b.cylX('blackMetal', x + ex, y + 0.03 + rr, z, rr, 0.05, 12) } }
    b.box('mirror', 0, 0.4, -0.35, w + 0.6, 2.0, 0.02)
  },
  elliptical: (b) => { b.rbox('graphite', 0, 0, 0, 0.6, 0.12, 1.8, 0.04); b.cylX('chrome', 0, 0.35, 0.65, 0.3, 0.12, 24); for (const sx of [-1, 1]) { b.box('leather', sx * 0.15, 0.3, 0, 0.14, 0.04, 0.45); const g = new THREE.BoxGeometry(0.04, 1.6, 0.04); g.rotateX(0.25); g.translate(sx * 0.25, 0.95, -0.55); b.push('chrome', g) } b.box('graphite', 0, 0, -0.75, 0.12, 1.4, 0.12); b.box('tvScreen', 0, 1.35, -0.72, 0.35, 0.22, 0.02) },
  bike: (b) => { bike(b); b.box('tvScreen', 0, 1.1, -0.36, 0.25, 0.16, 0.02) },
  bench: (b) => { bench(b); for (const sz of [-1, 1]) { const g = new THREE.BoxGeometry(0.08, 1.4, 0.08); g.translate(0.45, 0.7, sz * 0.4); b.push('graphite', g) } b.cylX('chrome', 0.45, 1.25, 0, 0.015, 1.9); for (const sz of [-1, 1]) b.cylX('blackMetal', 0.45, 1.25, sz * 0.75, 0.2, 0.04, 24) },
  powerRack: (b, it) => {
    if (it.small) {
      // compact squat rack (no lifting platform): bar and plates kept within the rack width
      frame(b, 1.2, 2.3, 1.1); const g = new THREE.CylinderGeometry(0.014, 0.014, 1.4, 8); g.rotateZ(Math.PI / 2); g.translate(0, 1.35, -0.45); b.push('chrome', g)
      for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) b.cylX('blackMetal', sx * (0.62 + k * 0.035), 1.35, -0.45, 0.2 - k * 0.04, 0.03, 24)
      b.plane('gymRubber', 0, 0.02, 0, 1.4, 1.4); return
    }
    frame(b, 1.3, 2.4, 1.3); b.plane('woodLight', 0, 0.06, 0, 2.4, 2.4); b.box('woodLight', 0, 0, 0, 2.4, 0.05, 2.4)
    const g = new THREE.CylinderGeometry(0.015, 0.015, 2.2, 8); g.rotateZ(Math.PI / 2); g.translate(0, 1.35, -0.55); b.push('chrome', g)
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) b.cylX('blackMetal', sx * (0.85 + k * 0.05), 1.35, -0.55, 0.23 - k * 0.04, 0.035, 24)
    for (let k = 0; k < 6; k++) b.cylX('blackMetal', 0.8, 0.25 + (k % 3) * 0.02, 0.8 - Math.floor(k / 3) * 0.06, 0.22, 0.04, 24)
  },
  stretchMat: (b, it) => { const w = it.w ?? 2.6; b.plane('sage', 0, 0.02, 0, w, 1.6); for (let k = 0; k < 3; k++) { b.rbox('ttBlue', -w / 2 + 0.5 + k * 0.8, 0.02, 0.2, 0.6, 0.012, 1.7, 0.005) } b.sphere('kidsB', w / 2 - 0.3, 0.33, -0.5, 0.33, 1, 1, 1, 1); b.box('woodLight', -w / 2 + 0.2, 0, -0.75, 0.6, 2.2, 0.06); for (let k = 0; k < 8; k++) b.box('woodLight', -w / 2 + 0.2, 0.25 + k * 0.25, -0.7, 0.6, 0.03, 0.04) },
  // ---------------- 7th: indoor games
  loungeSmall: (b, _it, at) => { at(0, 0.05); rug(b, 2.6, 2.4); at(0, -0.8); sofa(b, 1.9, 0.9, 'velvetGreen'); at(0, 0.2); coffeeTable(b, 0.8, 0.8, true); for (const sx of [-1, 1]) { at(sx * 1.1, 0.4, -sx * Math.PI / 2); loungeChair(b, 'boucle') } },
  poolTable: (b) => { poolTable(b); b.box('woodDark', 0, 0, 0, 0.4, 0.12, 0.6); for (let k = 0; k < 3; k++) b.cyl('woodLight', -0.9 + k * 0.03, 0, -1.6, 0.012, 1.45, 6) },
  cardRound: (b) => { b.cyl('feltGreen', 0, 0.72, 0, 0.6, 0.04, 32); b.cyl('woodDark', 0, 0.7, 0, 0.66, 0.05, 32); b.cyl('bronze', 0, 0, 0, 0.12, 0.7, 14, 0.06); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; officeChair(b, Math.cos(a) * 0.95, Math.sin(a) * 0.95, Math.atan2(-Math.cos(a), -Math.sin(a))) } for (let k = 0; k < 4; k++) b.cyl(k % 2 ? 'flowerRed' : 'whiteGloss', 0.1 + k * 0.03, 0.76, -0.1, 0.02, 0.04 + k * 0.01, 10) },
  foosball: (b) => { b.rbox('woodDark', 0, 0.55, 0, 1.4, 0.35, 0.75, 0.03); b.box('feltGreen', 0, 0.86, 0, 1.2, 0.01, 0.65); b.box('glassClear', 0, 0.9, 0, 1.2, 0.005, 0.65); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('blackMetal', sx * 0.6, 0, sz * 0.3, 0.06, 0.55, 0.06); for (let k = 0; k < 8; k++) { b.cyl('chrome', -0.55 + k * 0.157, 0.82, 0, 0.012, 0.01); const g = new THREE.CylinderGeometry(0.012, 0.012, 1.3, 8); g.rotateX(Math.PI / 2); g.translate(-0.55 + k * 0.157, 0.82, 0); b.push('chrome', g); for (let m = 0; m < 3; m++) b.box(k % 2 ? 'kidsA' : 'kidsB', -0.55 + k * 0.157, 0.76, -0.2 + m * 0.2, 0.03, 0.1, 0.04) } },
  cardSquare: (b) => { b.box('feltGreen', 0, 0.74, 0, 0.95, 0.03, 0.95); b.rbox('woodDark', 0, 0.7, 0, 1.0, 0.05, 1.0, 0.02); b.box('bronze', 0, 0, 0, 0.12, 0.7, 0.12); for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; officeChair(b, Math.cos(a) * 0.8, Math.sin(a) * 0.8, Math.atan2(-Math.cos(a), -Math.sin(a))) } },
  airHockey: (b) => { b.rbox('whiteGloss', 0, 0.2, 0, 1.25, 0.6, 2.2, 0.04); b.box('ttBlue', 0, 0.8, 0, 1.15, 0.01, 2.1); b.box('glowStrip', 0, 0.8, 0, 1.15, 0.012, 0.02); b.box('kidsA', 0, 0.78, 0, 1.25, 0.08, 0.06); for (const sz of [-1, 1]) { b.cyl('kidsA', 0.2, 0.81, sz * 0.8, 0.05, 0.06, 16); b.box('glowStrip', 0, 0.85, sz * 1.08, 1.2, 0.05, 0.02) } for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('graphite', sx * 0.5, 0, sz * 0.9, 0.1, 0.2, 0.1) },
  ttTable: (b) => { ttTable(b); b.plane('gymRubber', 0, 0.015, 0, 3.4, 6.0) },
  barStool: (b) => { stool(b, 0, 0) },
  barCounter: (b, it) => { const w = it.w ?? 1.4; b.rbox('onyx', 0, 0, 0, w, 1.05, 0.55, 0.03); b.box('glowStrip', 0, 0.05, 0.28, w - 0.1, 0.02, 0.01); b.box('marbleNero', 0, 1.05, 0, w + 0.1, 0.04, 0.65); b.box('brass', 0, 0.25, 0.3, w, 0.03, 0.03) },
  simRig: (b) => { b.box('graphite', 0, 0, 0, 0.7, 0.08, 1.5); b.rbox('leather', 0, 0.12, 0.35, 0.55, 0.3, 0.6, 0.05); const g = new THREE.BoxGeometry(0.55, 0.75, 0.12); g.rotateX(0.3); g.translate(0, 0.7, 0.62); b.push('leather', g); b.box('graphite', 0, 0, -0.45, 0.1, 0.75, 0.1); b.cyl('blackMetal', 0, 0.85, -0.38, 0.16, 0.04, 20); b.box('graphite', 0, 0.1, -0.2, 0.4, 0.08, 0.25); for (const a of [-0.5, 0, 0.5]) { b.box('blackMetal', Math.sin(a) * 1.0, 0.75, -0.85 + (1 - Math.cos(a)) * 0.8, 0.8, 0.5, 0.04, a); b.box('tvScreen', Math.sin(a) * 0.98, 0.77, -0.83 + (1 - Math.cos(a)) * 0.8, 0.76, 0.45, 0.01, a) } b.box('graphite', 0, 0, -0.95, 0.08, 0.8, 0.08) },
  massageChair: (b) => { b.rbox('leather', 0, 0, 0.1, 0.8, 0.5, 1.0, 0.1); const g = new THREE.BoxGeometry(0.78, 1.0, 0.3); g.rotateX(-0.35); g.translate(0, 0.85, -0.35); b.push('leather', g); for (const sx of [-1, 1]) b.rbox('graphite', sx * 0.4, 0.3, 0.05, 0.14, 0.5, 0.9, 0.06); b.rbox('leather', 0, 0, 0.75, 0.6, 0.35, 0.45, 0.06); b.box('glowStrip', 0, 0.5, 0.56, 0.6, 0.01, 0.01) },
  gamesDesk: (b, it) => { const w = it.w ?? 2.2; b.box('graphite', 0, 0.74, 0, w, 0.03, 0.75); for (const sx of [-1, 1]) b.box('graphite', sx * (w / 2 - 0.1), 0, 0, 0.06, 0.74, 0.65); b.box('glowStrip', 0, 0.72, -0.37, w - 0.1, 0.015, 0.01); for (const sx of [-0.5, 0.5]) { monitor(b, sx * w / 2, 0, 0.77); officeChair(b, sx * w / 2, 0.7, Math.PI) } },
  // ---------------- 7th: business centre
  meetingTable: (b, it) => {
    const n = it.n ?? 8, per = Math.ceil(n / 2), w = per * 0.75 + 0.6
    b.rbox('woodDark', 0, 0.72, 0, w, 0.05, 1.2, 0.3); b.box('marbleNero', 0, 0.77, 0, w - 0.6, 0.005, 0.3); for (const sx of [-1, 1]) b.box('chrome', sx * (w / 2 - 0.5), 0, 0, 0.08, 0.72, 0.6)
    for (let k = 0; k < per; k++) { const x = -((per - 1) * 0.75) / 2 + k * 0.75; officeChair(b, x, 0.85, Math.PI); officeChair(b, x, -0.85, 0) }
  },
  roundMeet: (b, it) => { const n = it.n ?? 6; smallTable(b, 0, 0, 0.65, 0.74, 'marble'); for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + 0.3; officeChair(b, Math.cos(a) * 1.0, Math.sin(a) * 1.0, Math.atan2(-Math.cos(a), -Math.sin(a))) } b.cyl('ceramic', 0, 0.75, 0, 0.08, 0.18, 12, 0.05) },
  workPair: (b) => { b.rbox('woodLight', 0, 0.74, 0, 1.4, 0.04, 0.7, 0.01); for (const sx of [-1, 1]) b.box('blackMetal', sx * 0.65, 0, 0, 0.04, 0.74, 0.6); b.box('sage', 0, 0.78, -0.36, 1.4, 0.45, 0.03); for (const sx of [-0.35, 0.35]) { monitor(b, sx, 0.05, 0.78); officeChair(b, sx, 0.6, Math.PI) } tableLamp(b, 0, 0.78, -0.25) },
  loungeChair2: (b) => { for (const sx of [-0.55, 0.55]) { armchairAt(b, sx) } smallTable(b, 0, -0.1, 0.22, 0.5) },
  loungeL: (b, _it, at) => { at(0, 0.05); rug(b, 3.6, 3.0); at(0, -0.9); sofa(b, 2.6, 0.95, 'fabricDark'); at(-1.75, 0.3, Math.PI / 2); sofa(b, 1.6, 0.95, 'fabricDark'); at(0.2, 0.3); coffeeTable(b, 1.2, 0.7); at(1.6, 0.4, -Math.PI / 2); loungeChair(b, 'velvetGreen'); at(1.6, -1.0); floorLamp(b) },
  // ---------------- 7th: guest suite
  bedSuite: (b, it, at) => { if (it.small) { at(); bed(b, 1.5, 2.0); at(0, -1.07); b.box('woodDark', 0, 1.35, 0, 2.2, 0.9, 0.03); b.box('artCanvas', 0, 1.4, 0.02, 1.2, 0.6, 0.01); return } at(); bed(b, 1.8, 2.1); at(0, 1.45); b.rbox('leather', 0, 0, 0, 1.4, 0.45, 0.45, 0.04); b.box('brass', 0, 0, 0, 1.3, 0.05, 0.4); at(0, -1.12); b.box('woodDark', 0, 1.35, 0, 2.6, 0.9, 0.03); b.box('artCanvas', 0, 1.4, 0.02, 1.4, 0.7, 0.01); for (const sx of [-1, 1]) { b.cyl('bronze', sx * 1.1, 1.65, 0.12, 0.08, 0.2, 12, 0.06); b.sphere('glowSconce', sx * 1.1, 1.62, 0.12, 0.06) } },
  wardrobe: (b, it) => { const w = it.w ?? 1.8; wardrobe(b, w, 2.5); b.box('mirror', 0, 0.3, 0.31, Math.min(0.5, w / 3), 1.8, 0.005); b.box('glowStrip', 0, 2.48, 0.31, w - 0.1, 0.015, 0.01) },
  // ---------------- 7th: creche
  kidsTableSet: (b) => { b.cyl('kidsB', 0, 0, 0, 0.55, 0.48, 28); b.cyl('whiteGloss', 0, 0.48, 0, 0.6, 0.03, 28); const cols: MK[] = ['kidsA', 'kidsB', 'kidsC']; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const x = Math.cos(a) * 0.85, z = Math.sin(a) * 0.85; b.rbox(cols[k % 3], x, 0, z, 0.32, 0.3, 0.32, 0.06); b.rbox(cols[(k + 1) % 3], x - Math.cos(a) * 0.14, 0.3, z - Math.sin(a) * 0.14 + 0, 0.06 + Math.abs(Math.sin(a)) * 0.26, 0.3, 0.06 + Math.abs(Math.cos(a)) * 0.26, 0.03) } for (let k = 0; k < 5; k++) b.box(cols[k % 3], -0.3 + k * 0.15, 0.51, 0.1, 0.1, 0.02, 0.14) },
  softPlay: (b, it) => { if (it.small) { const cs: MK[] = ['kidsA', 'kidsB', 'kidsC']; b.plane('kidsFloor', 0, 0.015, 0, 1.8, 1.8); for (let k = 0; k < 4; k++) b.rbox(cs[k % 3], -0.42 + (k % 2) * 0.84, 0, -0.42 + Math.floor(k / 2) * 0.84, 0.8, 0.25 + (k % 2) * 0.2, 0.8, 0.1); const g = new THREE.TorusGeometry(0.3, 0.1, 10, 20, Math.PI); g.translate(0, 0.45, -0.42); b.push('kidsC', g); return } b.plane('kidsFloor', 0, 0.015, 0, 2.6, 2.6); const cols: MK[] = ['kidsA', 'kidsB', 'kidsC']; for (let k = 0; k < 6; k++) b.rbox(cols[k % 3], -0.9 + (k % 3) * 0.9, 0, -0.6 + Math.floor(k / 3) * 1.0, 0.8, 0.25 + (k % 2) * 0.25, 0.8, 0.1); const g = new THREE.TorusGeometry(0.45, 0.15, 10, 24, Math.PI); g.translate(0, 0, 0.9); b.push('kidsC', g); for (let k = 0; k < 18; k++) b.sphere(cols[k % 3], -1.0 + (k % 6) * 0.4, 0.12, 1.05 + Math.floor(k / 6) * 0.08, 0.1) },
  slide: (b) => { const cols: MK[] = ['kidsA', 'kidsB', 'kidsC']; b.rbox(cols[0], 0, 0, -0.7, 0.9, 1.0, 0.9, 0.1); for (let k = 0; k < 4; k++) b.rbox(cols[1], 0, k * 0.25, -1.3 + k * 0.0 - 0.2 + 0, 0.6, 0.06, 0.25, 0.03); const g = new THREE.BoxGeometry(0.6, 0.06, 1.8); g.rotateX(0.5); g.translate(0, 0.55, 0.45); b.push('kidsC', g); for (const sx of [-1, 1]) { const r = new THREE.BoxGeometry(0.06, 0.2, 1.8); r.rotateX(0.5); r.translate(sx * 0.3, 0.65, 0.45); b.push('kidsB', r) } const roof = new THREE.ConeGeometry(0.7, 0.6, 4); roof.rotateY(Math.PI / 4); roof.translate(0, 2.0, -0.7); b.push('kidsA', roof); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('whiteGloss', sx * 0.4, 1.0, -0.7 + sz * 0.4, 0.03, 0.75, 8) },
  playMat: (b) => { b.plane('rugKids', 0, 0.014, 0, 3.0, 2.4); const cols: MK[] = ['kidsA', 'kidsB', 'kidsC']; for (let k = 0; k < 5; k++) b.rbox(cols[k % 3], -1.0 + k * 0.5, 0, 0.6, 0.32, 0.32, 0.32, 0.05); b.cyl('kidsB', 0.7, 0, -0.5, 0.35, 0.35, 20); b.sphere('kidsA', -0.8, 0.2, -0.6, 0.2); b.cyl('woodLight', 0, 0, -0.2, 0.25, 0.15, 6) },
  bunkBed: (b) => { const cols: MK[] = ['kidsA', 'kidsB', 'kidsC']; for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('woodLight', sx * 0.48, 0, sz * 1.0, 0.06, 1.75, 0.06); for (const y of [0.25, 1.15]) { b.box('woodLight', 0, y, 0, 1.0, 0.08, 2.05); b.rbox('linen', 0, y + 0.08, 0, 0.9, 0.16, 1.95, 0.04); b.rbox(cols[y > 1 ? 1 : 2], 0, y + 0.22, 0.25, 0.92, 0.04, 1.3, 0.02); b.rbox('linen', 0, y + 0.24, -0.75, 0.6, 0.12, 0.35, 0.05) } b.box('woodLight', 0, 1.5, 0, 1.0, 0.2, 0.05); for (let k = 0; k < 5; k++) b.box('woodLight', 0.5, 0.3 + k * 0.28, 0.75, 0.04, 0.03, 0.4) },
  toyShelf: (b, it) => { const w = it.w ?? 1.8; const cols: MK[] = ['kidsA', 'kidsB', 'kidsC']; b.box('woodLight', 0, 0, 0, w, 1.05, 0.38); for (let k = 0; k < 2; k++) b.box('whiteGloss', 0, 0.35 + k * 0.35, 0.02, w - 0.04, 0.02, 0.36); const n = Math.floor(w / 0.42); for (let r = 0; r < 3; r++) for (let k = 0; k < n; k++) b.rbox(cols[(k + r) % 3], -w / 2 + 0.24 + k * 0.42, 0.04 + r * 0.35, 0.05, 0.36, 0.26, 0.3, 0.03); b.sphere('kidsB', -w / 3, 1.2, 0, 0.14); b.rbox('kidsC', w / 4, 1.05, 0, 0.3, 0.3, 0.3, 0.06) },
  // ---------------- 7th: reader's lounge
  cafeRound: (b) => { smallTable(b, 0, 0, 0.42, 0.74, 'marble'); for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5; chair(b, Math.cos(a) * 0.7, Math.sin(a) * 0.7, Math.atan2(-Math.cos(a), -Math.sin(a)), 'velvetGreen') } tableLamp(b, 0.15, 0.74, 0) },
  bookWall: (b, it) => { const w = it.w ?? 5; bookshelf(b, w, 2.6); b.box('glowStrip', 0, 2.58, 0.3, w - 0.1, 0.015, 0.01); for (let k = 0; k < 5; k++) b.box('glowStrip', 0, 0.5 + k * 0.52, 0.3, w - 0.1, 0.006, 0.006); b.box('woodDark', 0, 2.6, 0.12, w + 0.1, 0.12, 0.4) },
  readChair: (b) => { armchair(b, 'velvetGreen'); b.rbox('velvetGreen', 0, 0, 0.75, 0.55, 0.38, 0.45, 0.06); floorLampAt(b, 0.6, -0.3); b.cyl('marble', -0.6, 0.5, 0, 0.2, 0.03, 18); b.cyl('bronze', -0.6, 0, 0, 0.025, 0.5, 8); b.box('fabricAccent', -0.6, 0.53, 0, 0.15, 0.04, 0.22) },
  readSofaL: (b, _it, at) => { at(0, 0.05); rug(b, 3.6, 3.0); at(0, -0.9); sofa(b, 2.8, 0.95, 'boucle'); at(-1.85, 0.3, Math.PI / 2); sofa(b, 1.6, 0.95, 'boucle'); at(0.1, 0.3); coffeeTable(b, 1.1, 1.1, true); for (const sx of [-1, 1]) { at(sx * 1.6, -1.1); floorLamp(b) } },
}

// helpers used above that need their own local transforms
const armchairAt = (b: Batch, x: number) => {
  // armchair offset along local x (drawn with explicit offsets so it shares the item transform)
  const k: MK = 'boucle'
  b.rbox(k, x, 0.12, 0, 0.8, 0.3, 0.8, 0.06); b.rbox(k, x, 0.42, 0.06, 0.55, 0.14, 0.6, 0.06); b.rbox(k, x, 0.12, -0.32, 0.8, 0.66, 0.16, 0.06)
  b.rbox(k, x - 0.34, 0.12, 0, 0.12, 0.5, 0.8, 0.05); b.rbox(k, x + 0.34, 0.12, 0, 0.12, 0.5, 0.8, 0.05)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('brass', x + sx * 0.32, 0, sz * 0.32, 0.04, 0.12, 0.04)
}
const floorLampAt = (b: Batch, x: number, z: number) => { b.cyl('bronze', x, 0, z, 0.15, 0.02, 16); b.cyl('bronze', x, 0.02, z, 0.012, 1.4, 8); b.cyl('glowShade', x, 1.38, z, 0.2, 0.3, 20, 0.16) }
