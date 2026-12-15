import * as THREE from 'three'
import E from '../../config/edeck.json'
import { EDECK_6_FL, EDECK_FTF, E7_FTF } from '../../config/levels'
import type { MaterialLib } from '../../materials/materials'
import type { MK } from './kit'
import { Batch, sofa, armchair, coffeeTable, sideTable, plant, chair, treadmill, bike, bench, rack, station, spaBed, ttTable, poolTable, cardTable, reception, kidsPlay, bed, wardrobe, bookshelf, art, tvWall, floorLamp, rug, diningSet } from './kit'
import * as AR from './amenityRooms'
import { buildEdeckItems } from './edeckItems'
import { merge, orientedBox } from '../../utils/geometry'
import { registerRoom, registerArea, rectPoly } from '../../cameras/roomCams'

/** 6th and 7th E-deck from the CAD (AD1271-EDECK-261209, PDF CD103 / CD105 R4): two regular floors (6th +20.90,
 *  4.20 m; 7th +25.10, 3.50 m) in both towers and the glazed connector between them, with only the banquet hall
 *  double height (+20.90 to +28.60, a void on the 7th). Walls, glass, floors and ceilings come straight from the CAD
 *  linework (config/edeck.json, scripts in scratch edeck/); every labelled room is furnished for its use:
 *  6th: gym, double height banquet, spa (steam, sauna, massage, lockers), entrance lobbies, society offices,
 *  pre function area; 7th: indoor games, creche, business centre, reader's lounge, guest room. */
type V2 = [number, number]
interface PolyH { outer: V2[]; holes: V2[][] }
interface Fit { name: string; c: V2; L: number; W: number; ang: number }
const J = E as unknown as {
  banquet: V2[]
  floors: Record<string, { walls: V2[][] }>
  derived: Record<string, PolyH[]>
  glassSeg: Record<string, [V2, V2][]>
  fits: Record<string, Fit[]>
  doors?: Record<string, { c: V2; u: V2; w: number; kind: 'glass' | 'wall' }[]>
}
const SLAB = 0.22
export const EDECK_FLOORS = { '6': { fl: EDECK_6_FL, h: EDECK_FTF }, '7': { fl: EDECK_6_FL + EDECK_FTF, h: E7_FTF } }
const ROOF = EDECK_6_FL + EDECK_FTF + E7_FTF

const shape = (p: PolyH) => {
  const s = new THREE.Shape(); p.outer.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)))
  for (const h of p.holes) { const hp = new THREE.Path(); h.forEach(([x, z], i) => (i ? hp.lineTo(x, -z) : hp.moveTo(x, -z))); s.holes.push(hp) }
  return s
}
const capY = (p: PolyH, y: number, down = false) => {
  const g = new THREE.ShapeGeometry(shape(p)); g.rotateX(-Math.PI / 2); g.translate(0, y, 0)
  if (down) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, t) } const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setY(i, -1) }
  return g
}
const extrude = (p: PolyH, y0: number, h: number) => {
  const g = new THREE.ExtrudeGeometry(shape(p), { depth: h, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g
}
const centre = (p: V2[]) => p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]) as V2

export interface EdeckOut { group: THREE.Group; anchors: { x: number; y: number; z: number; i: number }[] }

export const buildEdeck = (M: MaterialLib): EdeckOut => {
  const root = new THREE.Group(); root.name = 'EDECK_CAD'
  const anchors: EdeckOut['anchors'] = []
  const b = new Batch()
  const put = (k: MK, g: THREE.BufferGeometry) => { b.at(0, 0, 0); b.push(k, g) }

  for (const band of ['6', '7'] as const) {
    const { fl, h } = EDECK_FLOORS[band]
    const y0 = fl + SLAB
    // floors (travertine) and ceilings
    for (const p of J.derived[`floor${band}`]) { if (band === '6') put('slab', extrude(p, fl, SLAB)); put('travertine', capY(p, y0 + 0.012)) }
    for (const p of J.derived[`ceil${band}`]) put('plaster', capY(p, fl + h - 0.03, true))
    // CAD walls, full storey height
    for (const w of J.floors[band].walls) { if (w.length < 3) continue; put('wallInt', extrude({ outer: w, holes: [] }, y0, h - SLAB - 0.02)) }
    // CAD glass: clear full height panes with slim bronze mullions every 1.5 m and a head / sill profile
    for (const [a, c] of J.glassSeg[band]) {
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]), ang = -Math.atan2(c[1] - a[1], c[0] - a[0]), mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2
      const gh = h - SLAB - 0.04
      b.at(0, 0, 0)
      b.push('glassClear', orientedBox(mx, y0 + gh / 2, mz, len, gh, 0.03, ang))
      b.push('bronze', orientedBox(mx, y0 + 0.04, mz, len, 0.08, 0.08, ang)); b.push('bronze', orientedBox(mx, y0 + gh - 0.04, mz, len, 0.08, 0.08, ang))
      const n = Math.max(1, Math.round(len / 1.5))
      for (let i = 0; i <= n; i++) { const t = i / n; b.push('bronze', orientedBox(a[0] + (c[0] - a[0]) * t, y0 + gh / 2, a[1] + (c[1] - a[1]) * t, 0.05, gh, 0.1, ang)) }
    }
    // doors held open (walkable): frameless glass double doors swung out 80 degrees, timber doors swung back into the room
    for (const d of J.doors?.[band] ?? []) {
      const [ux, uz] = d.u, ang = -Math.atan2(uz, ux), gh = (d.kind === 'glass' ? h - SLAB - 0.04 : 2.4)
      // swing side: away from the banquet centre for glass (out to the lawn), into it for timber
      const bc = J.banquet.reduce((a, q) => [a[0] + q[0] / J.banquet.length, a[1] + q[1] / J.banquet.length], [0, 0])
      let nx = -uz, nz = ux; const away = (d.c[0] - bc[0]) * nx + (d.c[1] - bc[1]) * nz > 0
      if ((d.kind === 'glass') !== away) { nx = -nx; nz = -nz }
      b.at(0, 0, 0)
      b.push('bronze', orientedBox(d.c[0], y0 + gh - 0.05, d.c[1], d.w + 0.1, 0.1, 0.12, ang))   // head
      for (const s of [-1, 1]) {
        const hx = d.c[0] + ux * s * d.w / 2, hz = d.c[1] + uz * s * d.w / 2
        b.push('bronze', orientedBox(hx, y0 + gh / 2, hz, 0.06, gh, 0.12, ang))   // jamb
        const leaf = d.kind === 'glass' ? d.w / 2 - 0.03 : d.w - 0.05
        if (d.kind === 'wall' && s > 0) continue
        // open leaf: hinged at the jamb, swung 80 degrees out along n, leaning slightly back towards the opening
        const a80 = (80 * Math.PI) / 180, dx = -ux * s * Math.cos(a80) + nx * Math.sin(a80), dz = -uz * s * Math.cos(a80) + nz * Math.sin(a80)
        const cx = hx + dx * leaf / 2, cz = hz + dz * leaf / 2, la = -Math.atan2(dz, dx), lh = gh - 0.12
        if (d.kind === 'glass') {
          b.push('glassClear', orientedBox(cx, y0 + 0.02 + lh / 2, cz, leaf, lh, 0.02, la))
          b.push('bronze', orientedBox(cx, y0 + 0.05, cz, leaf, 0.1, 0.04, la)); b.push('bronze', orientedBox(cx, y0 + lh - 0.03, cz, leaf, 0.06, 0.04, la))
          b.push('chrome', orientedBox(hx + dx * (leaf - 0.12), y0 + 1.05, hz + dz * (leaf - 0.12), 0.03, 1.2, 0.08, la))
        } else {
          b.push('woodDark', orientedBox(cx, y0 + 0.01 + lh / 2, cz, leaf, lh, 0.05, la))
          b.push('chrome', orientedBox(hx + dx * (leaf - 0.1), y0 + 1.0, hz + dz * (leaf - 0.1), 0.12, 0.03, 0.09, la))
        }
      }
    }
  }
  // the banquet: one double height volume, ceiling under the connector roof
  for (const p of J.derived.bqCeil) put('plaster', capY(p, ROOF - 0.03, true))
  // connector slab (7th floor, not over the banquet) and roof with stone fascia, planting and a railing
  for (const p of J.derived.slab7) { put('slab', extrude(p, EDECK_FLOORS['7'].fl, SLAB)); put('stoneBeige', ring(p.outer, EDECK_FLOORS['7'].fl - 0.25, 0.5, 0.06)) }
  for (const p of J.derived.roof) {
    put('slab', extrude(p, ROOF, 0.3)); put('stoneBeige', ring(p.outer, ROOF - 0.4, 0.9, 0.08))
    put('lawn', capY({ outer: inset(p.outer, 0.9), holes: [] }, ROOF + 0.32))
    put('glassRail', ring(p.outer, ROOF + 0.3, 1.1, -0.15))
  }

  // ---------------------------------------------------------------- rooms
  const NAMES: Record<string, string> = { 'DOUBLE HEIGHT BANQUET': 'Banquet Hall', 'PRE FUNCTION AREA': 'Pre-function Area', "READER'S LOUNGE": "Reader's Lounge", GYM: 'Gymnasium', CRECHE: 'Crèche' }
  const areaName = (k0: string) => { const k = k0.replace(/\d.*$/, '').trim(); return NAMES[k] ?? k.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()) }
  const H = (band: string) => EDECK_FLOORS[band as '6' | '7'].h
  for (const band of ['6', '7']) {
    const { fl } = EDECK_FLOORS[band as '6' | '7']; const y0 = fl + SLAB
    const seen: Record<string, number> = {}
    for (const f of J.fits[band] ?? []) {
      const key = f.name.split(/\s\d|\s\d'/)[0].replace(/\s+\d.*$/, '').trim()
      const i = (seen[key] = (seen[key] ?? -1) + 1)
      const g = (-f.ang * Math.PI) / 180
      const bq = key.includes('BANQUET'), ch = bq ? ROOF - y0 : H(band) - SLAB
      const R = AR.roomFrame(b, f.c[0], y0, f.c[1], g, f.L, f.W, ch)
      registerRoom(`e${band}:${key}:${i}`, { c: f.c, g, L: f.L, W: f.W, y: y0 })
      { const rc = { c: f.c as [number, number], g, L: f.L, W: f.W, y: y0 }
        registerArea(`e${band}:${key}:${i}`, areaName(key), rectPoly(rc), y0 - 0.6, y0 + ch, `${band === '6' ? '6th' : '7th'} floor amenity deck`) }
      furnish(R, b, key, i, ch)
      anchors.push({ x: f.c[0], y: y0 + ch - 0.8, z: f.c[1], i: bq ? 1.6 : 0.9 })
    }
  }
  // loose furniture and equipment from presentation sheets 16 and 17
  b.at(0, 0, 0)
  root.add(b.build('EDECK_CAD', M))
  { const bi = new Batch(); buildEdeckItems(bi, (f) => EDECK_FLOORS[f].fl + SLAB + 0.016); bi.at(0, 0, 0); root.add(bi.build('EDECK_ITEMS', M)) }
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && /glass|Glass/.test((m.material as THREE.Material).name)) { m.castShadow = false } })
  return { group: root, anchors }
}

/** a band round a polygon: y0, height h, offset d outward (negative inward) */
const ring = (pts: V2[], y0: number, h: number, d: number) => {
  const gs: THREE.BufferGeometry[] = []
  const sg = signed(pts) > 0 ? 1 : -1
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], c = pts[(i + 1) % pts.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 0.05) continue
    const tx = (c[0] - a[0]) / len, tz = (c[1] - a[1]) / len, nx = tz * sg, nz = -tx * sg
    gs.push(orientedBox((a[0] + c[0]) / 2 + nx * d, y0 + h / 2, (a[1] + c[1]) / 2 + nz * d, len + 0.1, h, 0.12, -Math.atan2(tz, tx)))
  }
  return merge(gs)
}
const signed = (p: V2[]) => p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q[0] * n[1] - n[0] * q[1] }, 0) / 2
const inset = (pts: V2[], d: number): V2[] => { const c = centre(pts); return pts.map(([x, z]) => { const dx = x - c[0], dz = z - c[1], l = Math.hypot(dx, dz) || 1; return [x - (dx / l) * d, z - (dz / l) * d] as V2 }) }
// ------------------------------------------------------------------ furnishing by CAD room name
const furnish = (R: AR.RoomFrame, b: Batch, key: string, i: number, ch: number) => {
  const { L, W } = R
  const cove = (h = ch - 0.03) => { R.at(0, 0); b.box('glowStrip', 0, h - 0.06, -W / 2 + 0.25, L - 0.6, 0.03, 0.03); b.box('glowStrip', 0, h - 0.06, W / 2 - 0.25, L - 0.6, 0.03, 0.03); AR.roomLights(R, b, h - 0.005) }
  if (key === 'GYM') {
    R.at(0, 0); b.plane('gymRubber', 0, 0.014, 0, L - 0.4, W - 0.4)
    cove(); return
  }
  if (key.includes('BANQUET')) {
    // double height: tray ceiling with crystal clusters, two rows of round tables, stage with a pleated gold drape,
    // buffet at the BBQ end (open double door between)
    AR.trayCeiling(R, b, 1.0, 0.6)
    R.at(0, 0); b.plane('carpet', 0, 0.016, 0, L - 0.3, W - 0.3)
    for (let k = 0; k < 3; k++) AR.crystals(R, b, -L / 2 + L * (k + 0.5) / 3, 0, L / 7, W / 4, ch - 0.65, 120, 0.6, 2.4, 30 + k)
    return
  }
  if (key === 'STEAM') {
    R.at(0, 0); AR.mbox(b, 'mosaic', 0, 0, -W / 2 + 0.3, L - 0.2, 0.45, 0.5); AR.mbox(b, 'mosaic', -L / 2 + 0.3, 0, 0, 0.5, 0.45, W - 0.2)
    b.box('glowStrip', 0, 0.02, -W / 2 + 0.56, L - 0.3, 0.02, 0.02); AR.mbox(b, 'onyx', 0, 1.2, -W / 2 + 0.05, L - 0.4, 0.5, 0.04)
    for (let k = 0; k < 40; k++) b.disc('glowDown', -L / 2 + 0.3 + ((k * 37) % 100) / 100 * (L - 0.6), ch - 0.04, -W / 2 + 0.3 + ((k * 53) % 100) / 100 * (W - 0.6), 0.015)
    return
  }
  if (key === 'SAUNA') {
    R.at(0, 0); b.box('woodLight', 0, 0, -W / 2 + 0.3, L - 0.2, 0.45, 0.55); b.box('woodLight', 0, 0, -W / 2 + 0.85, L - 0.2, 0.9, 0.5)
    for (let z = -W / 2 + 0.05; z < W / 2; z += 0.12) b.box('woodLight', 0, ch - 0.15, z, L - 0.1, 0.03, 0.09)
    b.box('stoneDark', L / 2 - 0.45, 0, W / 2 - 0.45, 0.5, 0.7, 0.5); for (let k = 0; k < 8; k++) b.sphere('basalt', L / 2 - 0.45 + ((k % 3) - 1) * 0.12, 0.76, W / 2 - 0.45 + (Math.floor(k / 3) - 1) * 0.12, 0.07, 1, 0.8, 1, 0)
    b.box('glowStrip', 0, 0.02, -W / 2 + 0.58, L - 0.3, 0.02, 0.02); return
  }
  if (key.startsWith('MASSAGE')) { R.at(0, 0, Math.PI / 2); spaBed(b); R.at(-L / 2 + 0.4, W / 2 - 0.4); plant(b, 1.2, 0.35); R.at(0, 0); b.box('woodDark', 0, 0.9, -W / 2 + 0.04, L - 0.4, 1.4, 0.04); cove(); return }
  if (key.includes('SPA') || key.startsWith('LOCKER')) {
    R.at(0, 0); for (let x = -L / 2 + 0.25; x <= L / 2 - 0.25; x += 0.45) b.box('woodDark', x, 0.1, -W / 2 + 0.3, 0.43, 2.0, 0.5)
    b.box('glowStrip', 0, 2.12, -W / 2 + 0.56, L - 0.3, 0.02, 0.02); R.at(0, W / 4); bench(b); cove(); return
  }
  if (key === 'SOCIETY OFFICE') { R.at(0, 0); b.plane('woodFloor', 0, 0.016, 0, L - 0.3, W - 0.3); cove(); return }
  if (key === 'ENTRANCE LOBBY') {
    R.at(0, 0); b.plane('marbleFloor', 0, 0.016, 0, L - 0.3, W - 0.3)
    R.at(0, 0); for (const x of [-L / 4, L / 4]) AR.crystals(R, b, x, 0, 0.5, 0.5, ch - 0.05, 30, 0.4, 1.0, 9)
    cove(); return
  }
  if (key === 'PRE FUNCTION AREA') {
    // pre function foyer to the banquet (sheet 16): marble with a brass inlay border, crystal clusters, cove light
    R.at(0, 0); b.plane('marbleFloor', 0, 0.016, 0, L - 0.3, W - 0.3); b.plane('marbleInlay', 0, 0.018, 0, L - 1.4, W - 1.4); b.plane('marbleFloor', 0, 0.02, 0, L - 1.6, W - 1.6)
    for (const x of [-L / 4, L / 4]) AR.crystals(R, b, x, 0, 0.6, 0.6, ch - 0.05, 40, 0.5, 1.2, 11)
    cove(); return
  }
  if (key === 'INDOOR GAMES') { R.at(0, 0); b.plane('woodFloor', 0, 0.016, 0, L - 0.3, W - 0.3); cove(); return }
  if (key === 'CRECHE') {
    R.at(0, 0); b.plane('rugKids', 0, 0.016, 0, L - 0.4, W - 0.4)
    cove(); return
  }
  if (key === 'BUSINESS CENTER') { R.at(0, 0); b.plane('carpet', 0, 0.016, 0, L - 0.3, W - 0.3); cove(); return }
  if (key.startsWith("READER")) { R.at(0, 0); b.plane('woodFloor', 0, 0.016, 0, L - 0.3, W - 0.3); cove(); return }
  if (key === 'GUEST ROOM') { R.at(0, 0); b.plane('woodFloor', 0, 0.016, 0, L - 0.3, W - 0.3); cove(); return }
}
