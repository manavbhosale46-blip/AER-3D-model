import * as THREE from 'three'
import type { MK } from './kit'
import { Batch, sofa, armchair, coffeeTable, sideTable, plant, chair, curtains, treadmill, bike, bench, station, art, reception } from './kit'

/** Double height amenity rooms (+7.7 m) furnished to the client's references: gym with a slatted timber raft and
 *  cove light, spa with mosaic steam rooms, star ceilings and backlit onyx, creche with a timber play tower, spiral
 *  slide, ball pit and mural, readers lounge with backlit bronze shelving and boucle seating, banquet hall with tray
 *  ceilings and crystal clusters, business centre, lounge and society office.
 *
 *  Each room is drawn in its own frame: local x along the room (length L), local z across it (width W), z = -W/2 is
 *  the inner (core) side, z = +W/2 the glazing; y from the finished floor. */
export interface RoomFrame { L: number; W: number; H: number; at: (x: number, z: number, rot?: number, y?: number) => Batch }

export const roomFrame = (b: Batch, cx: number, y0: number, cz: number, g: number, L: number, W: number, H: number): RoomFrame => ({
  L, W, H,
  at: (x, z, rot = 0, y = 0) => { const cs = Math.cos(g), sn = Math.sin(g); b.atAng(cx + x * cs + z * sn, y0 + y, cz - x * sn + z * cs, g + rot); return b },
})

const rnd = (s: number) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }

/** box with planar UVs in metres on every face (for mosaic, onyx, stone) */
export const mbox = (b: Batch, k: MK, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) => {
  const g = new THREE.BoxGeometry(w, h, d); const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i))
    if (ax > 0.5) uv.setXY(i, p.getZ(i), p.getY(i) + h / 2); else if (ay > 0.5) uv.setXY(i, p.getX(i), p.getZ(i)); else uv.setXY(i, p.getX(i), p.getY(i) + h / 2)
  }
  if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); b.push(k, g)
}
/** vertical picture plane with 0..1 UVs (mural, art) facing +z */
const vplane = (b: Batch, k: MK, x: number, y: number, z: number, w: number, h: number, ry = 0) => {
  const g = new THREE.PlaneGeometry(w, h); if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); b.push(k, g)
}

// ------------------------------------------------------------------ shared architectural pieces

/** stepped tray ceiling: plaster band dropped `drop` round the room, cove LED line on its inner face, inner tray */
export const trayCeiling = (R: RoomFrame, b: Batch, inset = 0.9, drop = 0.5, k: MK = 'plaster') => {
  const { L, W, H } = R; R.at(0, 0)
  const y = H - drop
  b.box(k, 0, y, -W / 2 + inset / 2, L, drop, inset); b.box(k, 0, y, W / 2 - inset / 2, L, drop, inset)
  b.box(k, -L / 2 + inset / 2, y, 0, inset, drop, W - 2 * inset); b.box(k, L / 2 - inset / 2, y, 0, inset, drop, W - 2 * inset)
  // cove: glowing line on the inner faces, near the top of the band
  const ci = inset + 0.012
  b.box('glowStrip', 0, H - 0.14, -W / 2 + ci, L - 2 * inset, 0.06, 0.02); b.box('glowStrip', 0, H - 0.14, W / 2 - ci, L - 2 * inset, 0.06, 0.02)
  b.box('glowStrip', -L / 2 + ci, H - 0.14, 0, 0.02, 0.06, W - 2 * inset); b.box('glowStrip', L / 2 - ci, H - 0.14, 0, 0.02, 0.06, W - 2 * inset)
  // bronze reveal under the band and downlights in it
  b.box('bronze', 0, y - 0.02, -W / 2 + inset - 0.03, L - 2 * inset, 0.02, 0.06); b.box('bronze', 0, y - 0.02, W / 2 - inset + 0.03, L - 2 * inset, 0.02, 0.06)
  for (let x = -L / 2 + 0.8; x <= L / 2 - 0.7; x += 1.6) for (const z of [-W / 2 + inset / 2, W / 2 - inset / 2]) b.disc('glowDown', x, y - 0.005, z, 0.06)
}

/** crystal cluster: n drops on fine wires inside an ellipse rx x rz, hanging between drop0 and drop1 below yTop */
export const crystals = (R: RoomFrame, b: Batch, cx: number, cz: number, rx: number, rz: number, yTop: number, n: number, drop0: number, drop1: number, seed = 7) => {
  const r = rnd(seed); R.at(0, 0)
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, q = Math.sqrt(r()), x = cx + Math.cos(a) * rx * q, z = cz + Math.sin(a) * rz * q
    const d = drop0 + (drop1 - drop0) * (0.35 * r() + 0.65 * (1 - q) * r() + 0.3 * (1 - q))
    b.cyl('chrome', x, yTop - d, z, 0.003, d, 3)
    const s = 0.035 + r() * 0.035; const g = new THREE.OctahedronGeometry(s, 0); g.scale(1, 1.5, 1); g.translate(x, yTop - d - s, z); b.push('crystal', g)
  }
  b.cyl('goldPolished', cx, yTop - 0.04, cz, Math.min(rx, rz) * 0.35, 0.04, 24)
}

/** bronze pilasters with cream stone panels and glowing sconces on the wall at z = zw (facing +z) */
export const pilasterWall = (R: RoomFrame, b: Batch, zw: number, h: number, step = 2.4, x0 = -R.L / 2, x1 = R.L / 2) => {
  R.at(0, 0)
  mbox(b, 'travertine', (x0 + x1) / 2, 0, zw + 0.03, x1 - x0, h, 0.06)
  for (let x = x0 + step / 2; x < x1; x += step) {
    b.box('bronze', x, 0, zw + 0.08, 0.3, h, 0.08); b.box('bronzeDark', x, 0, zw + 0.125, 0.12, h, 0.01)
    b.rbox('glowSconce', x, 2.3, zw + 0.17, 0.11, 0.62, 0.08, 0.03); b.box('goldPolished', x, 2.25, zw + 0.13, 0.16, 0.72, 0.02)
  }
}

/** sheer floor to ceiling drapes along the glazing, in panels */
const drapes = (R: RoomFrame, b: Batch, z: number, h: number, x0: number, x1: number, every = 3.2, w = 1.4) => {
  for (let x = x0 + w / 2; x <= x1 - w / 2 + 0.01; x += every) { R.at(x, z, Math.PI); curtains(b, w, h) }
  R.at(0, 0); b.box('blackMetal', (x0 + x1) / 2, h + 0.02, z, x1 - x0, 0.04, 0.04)
}

/** rounded boucle sofa on an arc of radius r (centre at the local origin), facing the centre */
const curvedSofa = (R: RoomFrame, b: Batch, cx: number, cz: number, r: number, a0: number, a1: number, k: MK = 'boucle') => {
  R.at(cx, cz)
  const seg = Math.max(6, Math.round(((a1 - a0) * r) / 0.35))
  for (let i = 0; i < seg; i++) {
    const a = a0 + ((i + 0.5) / seg) * (a1 - a0), w = ((a1 - a0) * r) / seg + 0.04
    const x = Math.cos(a) * r, z = Math.sin(a) * r, ry = -a + Math.PI / 2
    const base = new THREE.BoxGeometry(w * 1.02, 0.38, 0.95); base.rotateY(ry); base.translate(x, 0.19, z); b.push(k, base)
    const bx = Math.cos(a) * (r + 0.36), bz = Math.sin(a) * (r + 0.36)
    const back = new THREE.BoxGeometry(w * 1.08, 0.42, 0.26); back.rotateY(ry); back.translate(bx, 0.59, bz); b.push(k, back)
  }
  for (let i = 1; i < 4; i++) { const a = a0 + (i / 4) * (a1 - a0); b.rbox('linen', Math.cos(a) * (r + 0.18), 0.4, Math.sin(a) * (r + 0.18), 0.45, 0.42, 0.14, 0.06, -a + Math.PI / 2) }
}

/** sculptural swivel lounge chair (boucle shell on a bronze plinth), facing +z */
const shellChair = (b: Batch, k: MK = 'boucle') => {
  b.cyl('goldPolished', 0, 0, 0, 0.36, 0.06, 28)
  b.sphere(k, 0, 0.36, 0, 0.42, 1.05, 0.62, 1.0, 2)
  b.rbox(k, 0, 0.42, -0.26, 0.86, 0.5, 0.28, 0.13)
  b.sphere(k, -0.36, 0.56, -0.05, 0.16, 1, 1.3, 2.1, 1); b.sphere(k, 0.36, 0.56, -0.05, 0.16, 1, 1.3, 2.1, 1)
}
/** bronze drum and marble top drinks table */
const drumTable = (b: Batch, r = 0.45, h = 0.42) => { b.cyl('goldPolished', 0, 0, 0, r * 0.75, h - 0.04, 32); b.cyl('travertine', 0, h - 0.04, 0, r, 0.04, 40) }
/** mushroom table lamp */
const mushroomLamp = (b: Batch, x: number, y: number, z: number) => { b.cyl('goldPolished', x, y, z, 0.07, 0.38, 16); const g = new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.translate(x, y + 0.38, z); b.push('glowShade', g) }
/** dried pampas in a dark vase */
const pampas = (b: Batch, x: number, y: number, z: number, h = 1.0, seed = 3) => {
  const r = rnd(seed); b.cyl('graniteBlack', x, y, z, 0.13, 0.4, 14, 0.1)
  for (let i = 0; i < 14; i++) { const a = r() * Math.PI * 2, t = 0.1 + r() * 0.3, l = h * (0.7 + r() * 0.4); const g = new THREE.CylinderGeometry(0.004, 0.004, l, 3); g.rotateZ(t); g.rotateY(a); g.translate(x + Math.sin(t) * Math.cos(a) * l / 2, y + 0.38 + l / 2, z + Math.sin(t) * Math.sin(a) * l / 2); b.push('woodLight', g)
    b.sphere('linen', x + Math.sin(t) * Math.cos(a) * l * 1.0, y + 0.38 + Math.cos(t) * l, z - Math.sin(t) * Math.sin(a) * l * 0.0, 0.06, 1, 2.2, 1, 0) }
}
/** olive tree in a bronze planter */
const oliveTree = (b: Batch, x: number, z: number, h = 2.6, seed = 5) => {
  const r = rnd(seed); b.cyl('goldPolished', x, 0, z, 0.36, 0.62, 24, 0.4); b.cyl('soil', x, 0.6, z, 0.36, 0.02, 20)
  b.cyl('woodDark', x, 0.6, z, 0.04, h * 0.55, 8, 0.03)
  for (let i = 0; i < 16; i++) { const a = r() * Math.PI * 2, q = r(); b.sphere(i % 3 ? 'leafLight' : 'plantLeaf', x + Math.cos(a) * 0.5 * q, 0.6 + h * (0.5 + r() * 0.45), z + Math.sin(a) * 0.5 * q, 0.22 + r() * 0.12, 1, 0.8, 1, 1) }
}

// ------------------------------------------------------------------ gymnasium

export const gymRoom = (R: RoomFrame, b: Batch) => {
  const { L, W } = R
  // floating slatted timber raft at 4.6 m with a cove line round it, battens along the room
  const yr = 4.6, rl = L - 1.6, rw = W - 1.5
  R.at(0, 0)
  for (let z = -rw / 2 + 0.06; z <= rw / 2 - 0.05; z += 0.12) b.box('woodLight', 0, yr, z, rl, 0.12, 0.05)
  b.box('plaster', 0, yr + 0.12, 0, rl + 0.6, 0.08, rw + 0.6)
  b.box('glowStrip', 0, yr + 0.06, -rw / 2 - 0.1, rl + 0.2, 0.03, 0.03); b.box('glowStrip', 0, yr + 0.06, rw / 2 + 0.1, rl + 0.2, 0.03, 0.03)
  for (let x = -rl / 2 + 0.6; x <= rl / 2; x += 1.3) for (const z of [-rw / 2 - 0.2, rw / 2 + 0.2]) b.disc('glowDown', x, yr + 0.115, z, 0.05)
  // cardio line along the glazing, facing out; drapes behind
  const nT = Math.min(7, Math.floor((L - 7) / 1.1))
  for (let i = 0; i < nT; i++) { R.at(-L / 2 + 6.2 + i * 1.1, W / 2 - 1.35, Math.PI); treadmill(b) }
  for (let i = 0; i < 3; i++) { R.at(L / 2 - 1.0 - i * 0.9, W / 2 - 1.2, Math.PI); bike(b) }
  drapes(R, b, W / 2 - 0.12, 7.2, -L / 2 + 0.3, L / 2 - 0.3, 3.0, 1.2)
  // strength: dumbbell racks on a round grey rug, benches, a functional station behind a frosted glass screen
  R.at(-L / 2 + 3.0, -W / 2 + 1.6); b.cyl('rug', 0, 0.005, 0, 1.9, 0.012, 40)
  for (const dx of [-0.8, 0.8]) {
    R.at(-L / 2 + 3.0 + dx, -W / 2 + 1.2)
    b.rbox('stoneBeige', 0, 0, 0, 1.3, 0.55, 0.55, 0.03); b.box('bronze', 0, 0.55, 0, 1.36, 0.03, 0.6)
    for (let i = 0; i < 5; i++) for (const tier of [0, 1]) {
      const x = -0.5 + i * 0.25, y = 0.62 + tier * 0.0, z = tier ? 0.14 : -0.14
      b.cylX('chrome', x, y + 0.08, z, 0.014, 0.24); for (const s of [-0.09, 0.09]) b.cylX('bronze', x + s, y + 0.08, z, 0.055 + i * 0.006, 0.05, 18)
    }
  }
  for (let i = 0; i < 2; i++) { R.at(-L / 2 + 5.6 + i * 1.6, -W / 2 + 1.9, Math.PI / 2); bench(b) }
  // functional training corner on a grey rubber mat (open, no free standing screen)
  R.at(0, 0); b.box('rug', L / 2 - 2.4, 0.004, -W / 2 + 1.5, 4.0, 0.012, 2.6)
  R.at(L / 2 - 2.3, -W / 2 + 1.1); station(b)
  // end feature wall: walnut slats, framed art, planter with ferns
  R.at(0, 0)
  for (let z = -W / 2 + 0.4; z <= W / 2 - 0.4; z += 0.1) b.box('woodDark', -L / 2 + 0.08, 0, z, 0.05, 5.8, 0.06)
  b.box('glowStrip', -L / 2 + 0.12, 5.8, 0, 0.02, 0.04, W - 0.8)
  R.at(-L / 2 + 0.16, 0, Math.PI / 2); art(b, 1.4, 2.0, 1.4)
  R.at(0, 0); b.rbox('plaster', -L / 2 + 0.6, 0, 0, 0.7, 0.55, 2.6, 0.04)
  for (let i = 0; i < 9; i++) b.sphere(i % 2 ? 'leafTropical' : 'leafLight', -L / 2 + 0.6, 0.7, -1.1 + i * 0.28, 0.24, 1.2, 0.7, 1, 1)
  // mirror on the inner wall
  b.box('mirror', -L / 2 + 6.5, 0.1, -W / 2 + 0.05, 5.0, 2.6, 0.02); b.box('bronze', -L / 2 + 6.5, 2.7, -W / 2 + 0.06, 5.0, 0.04, 0.03)
}

// ------------------------------------------------------------------ spa

const steamPod = (R: RoomFrame, b: Batch, x: number, w: number, d: number, kind: 'steam' | 'hammam') => {
  const { W } = R, h = 3.0, z0 = -W / 2 + 0.1, zc = z0 + d / 2
  R.at(0, 0)
  // shell: mosaic walls inside and out, glass front
  mbox(b, 'mosaic', x, 0, z0 + 0.06, w, h, 0.12); mbox(b, 'mosaic', x - w / 2 + 0.06, 0, zc, 0.12, h, d); mbox(b, 'mosaic', x + w / 2 - 0.06, 0, zc, 0.12, h, d)
  mbox(b, 'mosaic', x, h, zc, w, 0.12, d)
  b.box('glassClear', x - 0.4, 0, z0 + d, w - 0.9, h, 0.02); b.box('bronze', x, h - 0.06, z0 + d, w, 0.06, 0.06)
  b.box('glassClear', x + w / 2 - 0.45, 0, z0 + d + 0.02, 0.8, 2.3, 0.02); b.box('bronze', x + w / 2 - 0.82, 0.9, z0 + d + 0.05, 0.03, 0.5, 0.03)
  if (kind === 'steam') {
    // L shaped bench, under glow, backlit onyx band, star ceiling
    mbox(b, 'mosaic', x, 0, z0 + 0.5, w - 0.3, 0.48, 0.75); mbox(b, 'mosaic', x - w / 2 + 0.5, 0, zc + 0.2, 0.75, 0.48, d - 0.9)
    b.box('glowStrip', x, 0.06, z0 + 0.89, w - 0.4, 0.03, 0.02)
    mbox(b, 'onyx', x, 0.95, z0 + 0.135, w - 0.5, 0.45, 0.02)
    const r = rnd(11); for (let i = 0; i < 160; i++) b.disc('glowDown', x - w / 2 + 0.2 + r() * (w - 0.4), h - 0.005, z0 + 0.2 + r() * (d - 0.4), 0.008 + r() * 0.01)
  } else {
    // hammam: rounded heated platform with under glow, tall onyx panel between bronze relief tiles, singing bowl
    b.rslab('mosaic', x, 0.05, zc + 0.1, w - 1.6, 0.42, d - 1.3, 0.35); b.box('glowStrip', x, 0.02, zc + 0.1 + (d - 1.3) / 2 + 0.01, w - 2.0, 0.03, 0.02)
    mbox(b, 'mosaic', x, 0, z0 + 0.45, w - 0.3, 0.48, 0.62)
    mbox(b, 'onyx', x, 0.48, z0 + 0.13, 0.85, h - 0.6, 0.02)
    for (const s of [-1, 1]) for (let j = 0; j < 8; j++) b.box(j % 2 ? 'goldPolished' : 'bronzeTex', x + s * 0.72, 0.6 + j * 0.27, z0 + 0.135, 0.26, 0.25, 0.02)
    for (const s of [-1, 1]) b.box('glowStrip', x + s * 0.9, 0.5, z0 + 0.15, 0.02, h - 0.7, 0.02)
    b.cyl('goldPolished', x, 0.47, z0 + 0.45, 0.16, 0.12, 24, 0.2)
  }
}

const treatmentRoom = (R: RoomFrame, b: Batch, x: number, w: number, d: number) => {
  const { W } = R, z0 = -W / 2 + 0.1, h = 3.2
  R.at(0, 0)
  // curved cream plaster walls, golden sweep over the bed
  b.box('plaster', x - w / 2, 0, z0 + d / 2, 0.12, h, d); b.box('plaster', x + w / 2, 0, z0 + d / 2, 0.12, h, d); b.box('plaster', x, h, z0 + d / 2, w + 0.12, 0.1, d)
  b.box('plaster', x, 0, z0 + 0.05, w, h, 0.1)
  b.box('goldLining', x, h - 0.12, z0 + d / 2, w - 0.3, 0.02, d - 0.4); b.box('glowStrip', x, h - 0.14, z0 + d / 2, w - 0.6, 0.01, 0.03)
  // niche with glowing shelves and oils
  b.box('plaster', x + w / 2 - 0.25, 0, z0 + d / 2, 0.4, h, 1.6)
  for (const y of [1.1, 1.5]) { b.box('travertine', x + w / 2 - 0.45, y, z0 + d / 2, 0.04, 0.03, 1.4); b.box('glowStrip', x + w / 2 - 0.46, y + 0.32, z0 + d / 2, 0.01, 0.02, 1.4); for (let i = 0; i < 4; i++) b.cyl(i % 2 ? 'bronzeDark' : 'ceramic', x + w / 2 - 0.5, y + 0.03, z0 + d / 2 - 0.5 + i * 0.3, 0.035, 0.16, 10) }
  // draped bed, round mirror, pampas, sheer curtain front
  R.at(x - 0.2, z0 + d / 2 + 0.1, Math.PI / 2)
  b.rbox('woodLight', 0, 0, 0, 0.8, 0.6, 1.95, 0.03); b.rbox('linen', 0, 0.6, 0, 0.84, 0.12, 2.0, 0.05); b.box('linen', 0, 0.12, 0, 0.9, 0.5, 2.02)
  b.rbox('linen', 0, 0.72, -0.78, 0.38, 0.1, 0.26, 0.04)
  R.at(0, 0); { const g = new THREE.TorusGeometry(0.42, 0.025, 8, 40); g.scale(0.75, 1, 1); g.translate(x - w / 2 + 0.08, 1.7, z0 + d / 2 - 0.4); g.rotateY(0); b.push('goldPolished', g) }
  pampas(b, x - w / 2 + 0.45, 0, z0 + d - 0.5, 0.9, 9)
  R.at(x, z0 + d, Math.PI); curtains(b, w - 0.2, h - 0.1)
}

export const spaRoom = (R: RoomFrame, b: Batch) => {
  const { L, W } = R
  // reception at the entry end in front of a full height backlit onyx wall framed in bronze
  R.at(0, 0)
  mbox(b, 'onyx', -L / 2 + 0.12, 0, 0, 0.04, 5.6, W - 1.6, 0)
  b.box('bronze', -L / 2 + 0.16, 0, -(W - 1.6) / 2 - 0.08, 0.06, 5.6, 0.16); b.box('bronze', -L / 2 + 0.16, 0, (W - 1.6) / 2 + 0.08, 0.06, 5.6, 0.16); b.box('bronze', -L / 2 + 0.16, 5.6, 0, 0.06, 0.16, W - 1.3)
  R.at(-L / 2 + 1.6, 0, -Math.PI / 2); reception(b, 2.4)
  R.at(-L / 2 + 3.2, W / 2 - 1.0, Math.PI); shellChair(b); R.at(-L / 2 + 4.3, W / 2 - 1.0, Math.PI); shellChair(b)
  R.at(-L / 2 + 3.75, W / 2 - 1.6); drumTable(b, 0.32, 0.48); pampas(b, 0, 0.48, 0, 0.7, 4)
  // steam room and hammam on the inner side, two treatment rooms beyond
  const x0 = -L / 2 + 5.2
  steamPod(R, b, x0 + 2.1, 4.0, W - 2.6, 'steam')
  steamPod(R, b, x0 + 6.4, 4.2, W - 2.6, 'hammam')
  treatmentRoom(R, b, x0 + 10.0, 2.8, W - 2.2)
  if (L > 18) treatmentRoom(R, b, x0 + 12.9, 2.8, W - 2.2)
  // relaxation line along the glazing: loungers in linen, side tables, sheers
  R.at(0, 0)
  for (let i = 0; i < 5; i++) { const x = x0 + 0.8 + i * 1.8; if (x > L / 2 - 1) break; R.at(x, W / 2 - 0.95, Math.PI); b.rbox('woodLight', 0, 0.2, 0, 0.72, 0.1, 1.6, 0.03); b.rbox('linen', 0, 0.3, 0, 0.68, 0.1, 1.55, 0.05); { const g = new THREE.BoxGeometry(0.68, 0.1, 0.62); g.rotateX(-0.75); g.translate(0, 0.55, -0.72); b.push('linen', g) } }
  drapes(R, b, W / 2 - 0.12, 7.2, -L / 2 + 4.5, L / 2 - 0.3, 2.6, 1.3)
  // warm sweep: gold soffit ribbon over the lounge line
  R.at(0, 0)
  { const pts: THREE.Vector2[] = []; for (let i = 0; i <= 40; i++) { const x = -L / 2 + 4.6 + (i / 40) * (L - 5.2); pts.push(new THREE.Vector2(x, W / 2 - 1.6 + Math.sin(i / 40 * Math.PI * 2.2) * 0.6)) }
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], c = pts[i + 1], l = a.distanceTo(c); const g = new THREE.BoxGeometry(l + 0.02, 0.04, 1.4); g.rotateY(-Math.atan2(c.y - a.y, c.x - a.x)); g.translate((a.x + c.x) / 2, 4.2, (a.y + c.y) / 2); b.push('goldLining', g)
      const e = new THREE.BoxGeometry(l + 0.02, 0.03, 0.03); e.rotateY(-Math.atan2(c.y - a.y, c.x - a.x)); e.translate((a.x + c.x) / 2, 4.17, (a.y + c.y) / 2 + 0.7); b.push('glowStrip', e) } }
}

// ------------------------------------------------------------------ creche and kids activity

const helixSlide = (b: Batch, x: number, z: number, r: number, h: number, turns = 1.25, k: MK = 'sage') => {
  const n = 64, w = 0.55
  const pos: number[] = [], idx: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = t * turns * Math.PI * 2, y = h * (1 - t) + 0.25
    for (const [rr, dy] of [[r - w / 2, 0.22], [r - w / 2, 0], [r + w / 2, 0], [r + w / 2, 0.22]] as [number, number][]) pos.push(x + Math.cos(a) * rr, y + dy, z + Math.sin(a) * rr)
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, c = (i + 1) * 4 + j; idx.push(a, c, a + 1, a + 1, c, c + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  const ng = g.toNonIndexed(); ng.computeVertexNormals(); const dbl = ng.clone(); const ix = dbl.attributes.position
  for (let i = 0; i < ix.count; i += 3) { const ax = ix.getX(i), ay = ix.getY(i), az = ix.getZ(i); ix.setXYZ(i, ix.getX(i + 2), ix.getY(i + 2), ix.getZ(i + 2)); ix.setXYZ(i + 2, ax, ay, az) }
  dbl.computeVertexNormals(); b.push(k, ng); b.push(k, dbl)
  b.cyl('sage', x, 0, z, 0.06, h + 0.3, 10)
}

/** timber play tower with round windows, net, ladder and spiral slide; ball pit; poufs; tables; mural */
export const playZone = (R: RoomFrame, b: Batch, x0: number, x1: number, mural = true) => {
  const { W } = R, xm = (x0 + x1) / 2
  R.at(0, 0)
  b.plane('woodFloor', xm, 0.016, 0, x1 - x0, W - 0.2)
  b.plane('velvetGreen', xm - 0.6, 0.022, 0.7, Math.min(5, x1 - x0 - 1.6), 2.4)
  // mural on the inner wall
  if (mural) { b.box('plaster', xm, 0, -W / 2 + 0.04, x1 - x0 - 0.4, 3.2, 0.06); vplane(b, 'mural', xm, 0, -W / 2 + 0.08, x1 - x0 - 0.6, 3.0) }
  // play tower 1.8 x 1.6 x 3.4 against the inner side at x0 + 1.6
  const tx = x0 + 1.5, tz = -W / 2 + 1.2
  b.box('woodLight', tx, 0, tz - 0.8, 1.8, 3.4, 0.08); b.box('woodLight', tx - 0.9, 0, tz, 0.08, 3.4, 1.6); b.box('woodLight', tx, 1.6, tz, 1.8, 0.06, 1.6); b.box('woodLight', tx, 3.4, tz, 1.95, 0.08, 1.75)
  for (let i = 0; i < 4; i++) b.box('woodLight', tx + 0.9, 1.75 + i * 0.28, tz, 0.04, 0.04, 1.5)  // guard rails on the open side
  for (const y of [0.9, 2.5]) { const g = new THREE.TorusGeometry(0.34, 0.07, 10, 32); g.translate(tx, y, tz + 0.82); b.push('sage', g); b.disc('sageDark', tx, y, tz + 0.79, 0.3, false) }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) b.box('woodLight', tx - 0.55 + i * 0.22, 1.7 + j * 0.42, tz + 0.82, 0.03, 0.03, 0.02)
  for (let k = 0; k < 6; k++) b.cylX('terracotta', tx + 0.25, 0.25 + k * 0.27, tz + 0.95, 0.025, 0.5)
  for (const s of [0, 0.5]) b.cyl('terracotta', tx + s, 0, tz + 0.95, 0.03, 1.75, 8)
  helixSlide(b, tx + 1.55, tz + 0.2, 0.75, 1.55, 1.1)
  // ball pit: padded ring with cream and tan balls, mini slide
  const bx = x0 + 4.4, bz = 0.6, br = 1.05
  { const g = new THREE.TorusGeometry(br, 0.22, 12, 40); g.rotateX(Math.PI / 2); g.scale(1, 1.6, 1); g.translate(bx, 0.34, bz); b.push('terracotta', g) }
  b.cyl('terracotta', bx, 0, bz, br, 0.12, 40)
  { const r = rnd(21); for (let i = 0; i < 180; i++) { const a = r() * Math.PI * 2, q = Math.sqrt(r()) * (br - 0.08); b.sphere(i % 3 ? 'linen' : 'woodLight', bx + Math.cos(a) * q, 0.2 + r() * 0.22, bz + Math.sin(a) * q, 0.07, 1, 1, 1, 0) } }
  { const g = new THREE.BoxGeometry(0.5, 0.05, 1.4); g.rotateX(0.5); g.translate(bx - br - 0.3, 0.45, bz); g.rotateY(0); b.push('plaster', g) }
  // poufs and cushions in sage, terracotta and cream
  const pal: MK[] = ['sage', 'terracotta', 'boucle', 'sageDark', 'sage']
  { const r = rnd(5); for (let i = 0; i < 7; i++) { const x = x1 - 1.0 - r() * Math.min(3.4, x1 - x0 - 6), z = W / 2 - 0.8 - r() * 1.6; b.sphere(pal[i % pal.length], x, 0.18, z, 0.32 + r() * 0.12, 1.25, 0.5, 1.25, 2) } }
  // round table with four little chairs, white globe pendants at varied heights
  R.at(x1 - 1.8, -0.6)
  b.cyl('whiteGloss', 0, 0.5, 0, 0.5, 0.04, 32); b.cyl('whiteGloss', 0, 0, 0, 0.06, 0.5, 12)
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; R.at(x1 - 1.8 + Math.cos(a) * 0.72, -0.6 + Math.sin(a) * 0.72, Math.atan2(-Math.cos(a), -Math.sin(a))); b.cyl('woodLight', 0, 0, 0, 0.18, 0.3, 16); b.rbox('boucle', 0, 0.3, 0, 0.36, 0.06, 0.36, 0.03); b.sphere('woodLight', -0.12, 0.55, -0.14, 0.08, 1, 1.6, 0.6, 1); b.sphere('woodLight', 0.12, 0.55, -0.14, 0.08, 1, 1.6, 0.6, 1) }
  R.at(0, 0)
  { const r = rnd(17); for (let i = 0; i < 12; i++) { const x = x0 + 1 + r() * (x1 - x0 - 2), z = -W / 2 + 0.8 + r() * (W - 1.6), y = 3.2 + r() * 2.6; b.cyl('chrome', x, y, z, 0.004, 7.6 - y, 3); b.sphere(i % 4 === 3 ? 'terracotta' : i % 4 === 2 ? 'sage' : 'glowShade', x, y - 0.25, z, 0.25 + r() * 0.15, 1, 1, 1, 2) } }
  // pole screen at the end
  for (let i = 0; i < 9; i++) b.cyl('woodLight', x1 - 0.15, 0, -W / 2 + 0.6 + i * ((W - 1.2) / 8), 0.06, 3.4, 10)
  oliveTree(b, x0 + 3.2, W / 2 - 0.7, 2.6, 13)
}

// ------------------------------------------------------------------ readers lounge

/** full height bronze framed shelving, backlit, with books and vases */
export const backlitShelves = (R: RoomFrame, b: Batch, x0: number, x1: number, z: number, h = 4.6) => {
  R.at(0, 0)
  const w = x1 - x0, bays = Math.max(2, Math.round(w / 0.95)), bw = w / bays, rows = 6, rh = h / rows
  b.box('travertine', (x0 + x1) / 2, 0, z + 0.03, w, h, 0.05)
  const r = rnd(29)
  for (let i = 0; i <= bays; i++) b.box('bronze', x0 + i * bw, 0, z + 0.22, 0.05, h, 0.36)
  for (let j = 0; j <= rows; j++) { b.box('bronze', (x0 + x1) / 2, j * rh, z + 0.22, w, 0.035, 0.36); if (j < rows) b.box('glowStrip', (x0 + x1) / 2, (j + 1) * rh - 0.05, z + 0.07, w - 0.1, 0.012, 0.02) }
  for (let i = 0; i < bays; i++) for (let j = 0; j < rows; j++) {
    const cx = x0 + (i + 0.5) * bw, y = j * rh + 0.035, t = r()
    if (t < 0.45) { const n = 4 + Math.floor(r() * 6); for (let k = 0; k < n; k++) b.box(k % 3 === 0 ? 'fabricDark' : k % 3 === 1 ? 'linen' : 'leather', cx - bw / 2 + 0.12 + k * 0.045, y, z + 0.22, 0.035, 0.22 + r() * 0.08, 0.22) }
    else if (t < 0.8) { b.sphere(r() < 0.5 ? 'bronzeDark' : 'ceramic', cx + (r() - 0.5) * 0.3, y + 0.14, z + 0.22, 0.12, 1, 1.15, 1, 2); b.cyl('bronzeDark', cx + 0.22, y, z + 0.22, 0.05, 0.28, 12, 0.03) }
    else { b.box('linen', cx, y, z + 0.22, 0.28, 0.04, 0.2); b.box('fabricDark', cx, y + 0.04, z + 0.22, 0.26, 0.04, 0.19); b.sphere('goldPolished', cx + 0.15, y + 0.17, z + 0.22, 0.06) }
  }
}

export const loungeRoom = (R: RoomFrame, b: Batch, x0: number, x1: number, fireplace = true) => {
  const { W } = R, xm = (x0 + x1) / 2
  R.at(0, 0)
  b.plane('rug', xm, 0.02, 0.3, Math.min(6.5, x1 - x0 - 1.4), W - 2.0)
  backlitShelves(R, b, x0 + 0.3, Math.min(x1 - 0.3, x0 + 6.0), -W / 2 + 0.06)
  // walnut fluted pier with a linear fireplace and abstract art beyond the shelves
  if (fireplace && x1 - x0 > 8) {
    const fx = x0 + 6.0 + (x1 - x0 - 6.0) / 2
    b.box('stoneBeige', fx, 0, -W / 2 + 0.12, x1 - x0 - 6.6, 4.6, 0.2)
    for (let x = x0 + 6.3; x <= x1 - 0.5; x += 0.1) b.box('woodDark', x, 0, -W / 2 + 0.25, 0.05, 0.9, 0.06)
    b.box('graniteBlack', fx, 0.95, -W / 2 + 0.24, 1.8, 0.35, 0.06); b.box('flame', fx, 1.0, -W / 2 + 0.26, 1.6, 0.18, 0.03)
    R.at(fx, -W / 2 + 0.24); art(b, 1.5, 1.9, 1.6)
  }
  // sofas: curved boucle facing a marble and bronze table, two shell chairs, side tables, mushroom lamps
  curvedSofa(R, b, xm - 0.6, -0.3, 1.5, Math.PI * 0.15, Math.PI * 0.85)
  R.at(xm - 0.6, 0.55); drumTable(b, 0.55, 0.42)
  R.at(xm - 0.6, 0.55); b.cyl('travertine', 0.25, 0.42, 0.0, 0.14, 0.1, 16); b.sphere('goldPolished', -0.2, 0.55, 0.05, 0.11)
  R.at(xm + 1.6, W / 2 - 1.3, -Math.PI * 0.75); shellChair(b)
  R.at(xm - 2.8, W / 2 - 1.3, Math.PI * 0.75); shellChair(b)
  R.at(xm + 1.2, -0.9); drumTable(b, 0.3, 0.55); mushroomLamp(b, 0, 0.55, 0)
  R.at(xm - 2.4, -0.9); drumTable(b, 0.3, 0.55); mushroomLamp(b, 0, 0.55, 0)
  oliveTree(b, x1 - 0.9, W / 2 - 0.8, 2.8, 31); oliveTree(b, x0 + 0.9, W / 2 - 0.8, 2.6, 37)
  // sculpted wave ceiling feature with a glowing edge, hung at 4.4 m
  R.at(0, 0)
  { const n = 36, w = Math.min(6, x1 - x0 - 1), d = W - 2.4
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, xa = xm - w / 2 + t0 * w, xb = xm - w / 2 + t1 * w, ya = 4.4 + Math.sin(t0 * Math.PI * 2) * 0.3, yb = 4.4 + Math.sin(t1 * Math.PI * 2) * 0.3
      const l = Math.hypot(xb - xa, yb - ya), g = new THREE.BoxGeometry(l + 0.01, 0.05, d); g.rotateZ(Math.atan2(yb - ya, xb - xa)); g.translate((xa + xb) / 2, (ya + yb) / 2, 0); b.push('plaster', g)
      for (const s of [-1, 1]) { const e = new THREE.BoxGeometry(l + 0.01, 0.03, 0.03); e.rotateZ(Math.atan2(yb - ya, xb - xa)); e.translate((xa + xb) / 2, (ya + yb) / 2 - 0.035, s * d / 2); b.push('glowStrip', e) } }
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.cyl('blackMetal', xm + s * w * 0.4, 4.45, t * (d / 2 - 0.3), 0.006, 3.2, 3) }
}

/** round banquet table in white linen, eight slip covered chairs, hydrangea centrepiece in a glass vase */
export const banquetRound = (R: RoomFrame, b: Batch, cx: number, cz: number, seed: number) => {
  R.at(cx, cz)
  b.cyl('linen', 0, 0.03, 0, 0.92, 0.72, 40, 0.84); b.cyl('linen', 0, 0.75, 0, 0.88, 0.02, 40)
  b.cyl('glassClear', 0, 0.77, 0, 0.07, 0.32, 12, 0.09)
  { const r = rnd(seed); for (let k = 0; k < 14; k++) { const a = r() * Math.PI * 2, q = r() * 0.16; b.sphere(k % 4 ? 'linen' : 'boucle', Math.cos(a) * q, 1.12 + r() * 0.1, Math.sin(a) * q, 0.09, 1, 1, 1, 1) } for (let k = 0; k < 5; k++) b.sphere('leafLight', Math.cos(k * 1.3) * 0.2, 1.02, Math.sin(k * 1.3) * 0.2, 0.06, 1.4, 0.5, 1, 0) }
  for (const a0 of [0.1, 1.6, 3.2, 4.7]) b.cyl('glassClear', Math.cos(a0) * 0.6, 0.77, Math.sin(a0) * 0.6, 0.035, 0.18, 8)
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2; const x = cx + Math.cos(a) * 1.2, z = cz + Math.sin(a) * 1.2; R.at(x, z, Math.atan2(-Math.cos(a), -Math.sin(a)))
    b.rbox('linen', 0, 0, 0, 0.5, 0.48, 0.52, 0.03); b.rbox('linen', 0, 0.46, -0.22, 0.48, 0.62, 0.08, 0.04); b.box('linen', 0, 0.02, -0.25, 0.5, 0.5, 0.04) }
}

// ------------------------------------------------------------------ banquet

export const banquetRoom = (R: RoomFrame, b: Batch, withWall = true) => {
  const { L, W, H } = R
  R.at(0, 0)
  b.plane('carpet', 0, 0.018, 0, L - 0.2, W - 0.2)
  trayCeiling(R, b, 0.9, 0.55)
  // second tray and crystal clusters, one per bay
  const bays = Math.max(2, Math.round((L - 1.8) / 4.2)), bl = (L - 1.8) / bays
  for (let i = 0; i < bays; i++) {
    const cx = -L / 2 + 0.9 + (i + 0.5) * bl
    R.at(0, 0); b.box('plaster', cx, H - 1.0, 0, bl - 0.5, 0.06, W - 3.0)
    b.box('glowStrip', cx, H - 1.04, -(W - 3.0) / 2, bl - 0.5, 0.02, 0.02); b.box('glowStrip', cx, H - 1.04, (W - 3.0) / 2, bl - 0.5, 0.02, 0.02)
    crystals(R, b, cx, 0, (bl - 1.0) / 2, (W - 3.4) / 2, H - 1.04, 150, 0.4, 1.8, 41 + i)
  }
  if (withWall) pilasterWall(R, b, -W / 2 + 0.02, H - 0.6, 2.4)
  // narrow hall (about 5.6 m): one row of round tables with clear aisles both sides, a buffet counter at the
  // entry end, a raised stage with a parquet dance floor at the drape end; no planting inside
  const xb = -L / 2 + 1.2, xd = L / 2 - 2.6, xs0 = xb + 2.4, xs1 = xd - 3.3
  const nT = Math.max(1, Math.floor((xs1 - xs0) / 3.4) + 1)
  for (let i = 0; i < nT; i++) banquetRound(R, b, nT > 1 ? xs0 + (i * (xs1 - xs0)) / (nT - 1) : (xs0 + xs1) / 2, 0.15, 60 + i)
  R.at(0, 0)
  // buffet: stone counter with bronze sneeze guard and chafing domes
  b.rbox('stoneBeige', xb, 0, 0.15, 0.8, 0.9, Math.min(3.6, W - 1.8), 0.03); b.box('bronze', xb, 0.9, 0.15, 0.86, 0.03, Math.min(3.7, W - 1.7))
  for (let k = 0; k < 4; k++) b.sphere('chrome', xb, 0.95, 0.15 - 1.2 + k * 0.8, 0.2, 0.55, 1, 1, 1)
  // dance floor and stage
  b.box('woodLight', xd - 1.6, 0.002, 0.15, 2.4, 0.02, W - 1.6)
  b.box('woodDark', L / 2 - 1.2, 0, 0.15, 1.9, 0.4, W - 0.8); b.box('glowStrip', L / 2 - 2.16, 0.36, 0.15, 0.02, 0.02, W - 0.8)
  // stage end: golden pleated drape
  for (let z = -W / 2 + 0.5; z <= W / 2 - 0.5; z += 0.09) b.box(Math.round(z / 0.09) % 2 ? 'goldPolished' : 'brass', L / 2 - 0.12 - (Math.round(z / 0.09) % 2) * 0.03, 0, z, 0.04, H - 1.3, 0.07)
  b.box('glowStrip', L / 2 - 0.3, H - 1.3, 0, 0.04, 0.03, W - 1.0)
}

// ------------------------------------------------------------------ business centre, office, lounge

export const officeSuite = (R: RoomFrame, b: Batch) => {
  const { L, W } = R, xs = 0.4
  R.at(0, 0)
  b.plane('travertine', 0, 0.016, 0, L - 0.2, W - 0.2)
  // glass partition with bronze frame between the cabin (x < xs) and the meeting room
  for (let z = -W / 2 + 0.2; z <= W / 2 - 0.2; z += 1.2) b.box('bronze', xs, 0, z, 0.05, 3.2, 0.05)
  b.box('glassClear', xs, 0, 0, 0.02, 3.2, W - 0.4); b.box('bronze', xs, 3.2, 0, 0.08, 0.06, W - 0.4)
  // cabin: oak and black desk with a curved credenza, white leather chair, plaster disc art, linear brass pendant
  const dx = (-L / 2 + xs) / 2
  R.at(0, 0); b.box('woodLight', dx, 0, -W / 2 + 0.06, xs + L / 2 - 0.4, 3.6, 0.06)
  { const g = new THREE.CylinderGeometry(0.75, 0.75, 0.06, 48); g.scale(1, 1, 1); g.rotateX(Math.PI / 2); g.translate(dx, 2.0, -W / 2 + 0.13); b.push('plaster', g) }
  R.at(dx, -0.2)
  b.rbox('woodLight', 0, 0.72, 0, 2.2, 0.05, 0.95, 0.02); b.box('graphite', -0.95, 0, 0, 0.1, 0.72, 0.85); b.rbox('woodLight', 0.75, 0, -0.1, 0.7, 0.72, 0.7, 0.2)
  b.box('chrome', 0.2, 0.77, 0, 0.36, 0.02, 0.25); b.box('chrome', 0.2, 0.78, -0.12, 0.36, 0.24, 0.01)
  R.at(dx, -0.95)
  b.cyl('goldPolished', 0, 0, 0, 0.32, 0.04, 5); b.cyl('goldPolished', 0, 0.04, 0, 0.03, 0.4, 8); b.rbox('whiteGloss', 0, 0.44, 0.05, 0.56, 0.1, 0.52, 0.05); b.rbox('whiteGloss', 0, 0.5, -0.22, 0.56, 0.75, 0.1, 0.06)
  R.at(dx, -0.2); for (const s of [-1, 1]) { b.box('goldPolished', s * 0.3, 2.6, 0, 0.9, 0.025, 0.025); b.box('glowStrip', s * 0.3, 2.58, 0, 0.88, 0.01, 0.02); b.cyl('blackMetal', s * 0.3, 2.62, 0, 0.003, 4.5, 3) }
  pampas(b, -0.9, 0.77, 0.2, 0.6, 12)
  R.at(dx - 0.9, W / 2 - 1.0, Math.PI); armchair(b, 'boucle'); R.at(dx + 0.5, W / 2 - 1.0, Math.PI); armchair(b, 'boucle')
  // meeting room: oval travertine table on three columns, eight cream swivel chairs, brass linear pendant, art
  const mx = (xs + L / 2) / 2
  R.at(mx, 0)
  { const g = new THREE.CylinderGeometry(1, 1, 0.06, 48); g.scale(Math.min(1.9, (L / 2 - xs) / 2 - 0.8), 1, 0.8); g.translate(0, 0.75, 0); b.push('travertine', g) }
  for (const s of [-0.9, 0, 0.9]) b.cyl('travertine', s, 0, 0, 0.14, 0.75, 20)
  for (let i = 0; i < 8; i++) { const sgn = i < 4 ? -1 : 1, x = -1.35 + (i % 4) * 0.9; R.at(mx + x, sgn * 1.25, sgn < 0 ? 0 : Math.PI); b.cyl('blackMetal', 0, 0, 0, 0.28, 0.03, 5); b.cyl('blackMetal', 0, 0.03, 0, 0.025, 0.4, 8); b.rbox('boucle', 0, 0.44, 0.04, 0.58, 0.1, 0.55, 0.05); b.rbox('boucle', 0, 0.5, -0.24, 0.6, 0.42, 0.12, 0.08) }
  R.at(mx, 0); b.box('goldPolished', 0, 2.7, 0, 3.2, 0.05, 0.12); b.box('glowStrip', 0, 2.68, 0, 3.1, 0.01, 0.08); for (const s of [-1, 1]) b.cyl('blackMetal', s * 1.4, 2.75, 0, 0.003, 4.4, 3)
  R.at(0, 0); for (let x = xs + 0.3; x <= L / 2 - 0.3; x += 0.6) b.box('woodLight', x, 0, -W / 2 + 0.06, 0.58, 3.6, 0.05)
  R.at(mx, -W / 2 + 0.1); art(b, 1.6, 1.2, 1.4)
  R.at(L / 2 - 0.7, W / 2 - 0.7); plant(b, 1.8, 0.5)
  drapes(R, b, W / 2 - 0.12, 7.2, -L / 2 + 0.3, L / 2 - 0.3, 2.6, 1.6)
}

export const loungeNook = (R: RoomFrame, b: Batch) => {
  const { L, W } = R
  R.at(0, 0)
  b.plane('marbleFloor', 0, 0.016, 0, L - 0.2, W - 0.2)
  // textured bronze feature wall with cove light, travertine piers either side
  b.box('bronzeTex', 0, 0, -W / 2 + 0.08, Math.min(5, L - 2), 4.2, 0.06); b.box('glowStrip', 0, 4.2, -W / 2 + 0.14, Math.min(5, L - 2), 0.03, 0.04)
  for (const s of [-1, 1]) b.box('travertine', s * (Math.min(5, L - 2) / 2 + 0.4), 0, -W / 2 + 0.12, 0.8, 4.6, 0.16)
  b.cyl('rug', 0, 0.01, 0.1, 1.9, 0.012, 48)
  curvedSofa(R, b, 0, 0.6, 1.4, Math.PI * 1.12, Math.PI * 1.88)
  R.at(-1.6, 0.6, Math.PI * 0.6); shellChair(b)
  R.at(0.0, 0.55); drumTable(b, 0.38, 0.5); R.at(0.75, 0.7); b.cyl('travertine', 0, 0, 0, 0.2, 0.45, 20, 0.16); b.cyl('travertine', 0, 0.45, 0, 0.26, 0.04, 20)
  pampas(b, Math.min(5, L - 2) / 2 - 0.5, 0, -W / 2 + 0.7, 1.2, 15)
  for (const x of [-L / 2 + 0.8, L / 2 - 0.8]) oliveTree(b, x, W / 2 - 0.8, 2.6, 41 + Math.round(x))
  R.at(0, 0); for (let x = -L / 2 + 1; x <= L / 2 - 1; x += 1.6) b.disc('glowDown', x, 4.38, -W / 2 + 0.6, 0.05)
}

export const societyOffice = (R: RoomFrame, b: Batch) => {
  const { L, W } = R
  R.at(0, 0)
  b.plane('woodFloor', 0, 0.016, 0, L - 0.2, W - 0.2)
  b.box('woodLight', 0, 0, -W / 2 + 0.06, L - 0.6, 3.4, 0.06); b.box('glowStrip', 0, 3.4, -W / 2 + 0.1, L - 0.6, 0.03, 0.04)
  R.at(-L / 2 + 2.0, -W / 2 + 1.2); reception(b, 2.4)
  for (let i = 0; i < 2; i++) { R.at(0.6 + i * 1.8, -0.3)
    b.rbox('woodLight', 0, 0.72, 0, 1.5, 0.04, 0.75, 0.02); b.box('graphite', -0.7, 0, 0, 0.06, 0.72, 0.7); b.box('graphite', 0.7, 0, 0, 0.06, 0.72, 0.7)
    b.box('tvScreen', 0, 0.76, -0.25, 0.55, 0.34, 0.02); R.at(0.6 + i * 1.8, 0.35, Math.PI); b.cyl('blackMetal', 0, 0, 0, 0.28, 0.03, 5); b.rbox('boucle', 0, 0.44, 0.0, 0.5, 0.1, 0.48, 0.05); b.rbox('boucle', 0, 0.5, -0.22, 0.5, 0.5, 0.08, 0.05) }
  R.at(L / 2 - 1.6, W / 2 - 1.0, Math.PI); sofa(b, 2.0, 0.9, 'boucle'); R.at(L / 2 - 1.6, W / 2 - 2.0); coffeeTable(b, 0.9, 0.9, true)
  R.at(L / 2 - 0.4, -W / 2 + 0.8); plant(b, 1.7, 0.5)
  R.at(L / 2 - 3.2, W / 2 - 1.2); sideTable(b); chair(b, 0.6, 0, -Math.PI / 2, 'boucle')
}

/** generic downlight grid plus pendant clusters for a double height room */
export const roomLights = (R: RoomFrame, b: Batch, yDown: number) => {
  const { L, W } = R; R.at(0, 0)
  for (let x = -L / 2 + 0.9; x <= L / 2 - 0.6; x += 1.8) for (const z of [-W / 4, W / 4]) b.disc('glowDown', x, yDown, z, 0.06)
}
export { sofa }
