import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import type { Poly, P2 } from '../../config/site'
import { cap, edges, merge, mesh, pointInPoly } from '../../utils/geometry'
import { Batch, MK } from '../interiors/kit'
import * as K from '../interiors/kit'
import RES from '../../config/residences.json'

/** Residential typical floors rebuilt from the CAD carpet areas (work: resi/gen2.py, export.py, layout.py, tojson.py):
 *  rooms by watershed of the CAD carpet polygons seeded with the CAD room names, walls = CAD wall notches, doors where
 *  rooms touch, windows where the CAD has glass, the main door toward the lift core. World metres, plan y = world z. */

type PP = { outer: P2[]; holes: P2[][] }
type Room = { t: string; p: P2[]; a: number; c: P2; pi: P2[] | null }
type Door = { c: P2; ax: P2; L: number; w: number; k: string; into: P2; t: string[] }
type Win = { a: P2; b: P2; t: string; rc: P2 }
type Main = { c: P2; ax: P2; w: number; into: P2 } | null
type Flat = { walls: PP[]; band: PP[]; rooms: Room[]; doors: Door[]; wins: Win[]; main: Main }
type Item = { k: string; x: number; z: number; fx: number; fz: number; w: number; d: number; n?: number; rug?: number[]; noSides?: boolean }
type Tower = { keepWalls: number[]; flats: Flat[]; items: Item[]; lights: [number, number, number][]; lobby: PP[] }
const DATA = RES as unknown as Record<string, Tower>

export const residenceData = (id: string): Tower | undefined => DATA[id.toLowerCase()]

const SLAB = 0.22
const DOOR_H = 2.4

/** extruded polygon with holes, world [x, z] */
const prismPP = (p: PP, y0: number, h: number) => {
  const s = new THREE.Shape(); p.outer.forEach(([x, y], i) => (i ? s.lineTo(x, -y) : s.moveTo(x, -y)))
  for (const hole of p.holes) { const pa = new THREE.Path(); hole.forEach(([x, y], i) => (i ? pa.lineTo(x, -y) : pa.moveTo(x, -y))); s.holes.push(pa) }
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 1 })
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0)
  return g
}
const floorOf = (p: P2[], y: number) => cap(p as Poly, y)

const FLOOR: Record<string, MK> = {
  living: 'marbleFloor', passage: 'marbleFloor', bedroom: 'woodFloor', dress: 'woodFloor', kitchen: 'travertine',
  toilet: 'marbleNero', powder: 'marbleNero', balcony: 'deck', dry: 'travertine',
}

/** room edges with the door spans cut out, each with its inward normal */
const roomRuns = (r: Room, cuts: { c: P2; half: number }[]) => {
  const out: { a: P2; tx: number; ty: number; nx: number; ny: number; len: number }[] = []
  for (const e of edges(r.p as Poly)) {
    if (e.len < 0.12) continue
    const spans: [number, number][] = []
    for (const c of cuts) {
      const vx = c.c[0] - e.a[0], vy = c.c[1] - e.a[1]
      const s = vx * e.tx + vy * e.ty, off = Math.abs(vx * e.ty - vy * e.tx)
      if (off < 0.3 && s > -c.half && s < e.len + c.half) spans.push([s - c.half, s + c.half])
    }
    spans.sort((p, q) => p[0] - q[0])
    let t = 0.0
    for (const [s0, s1] of [...spans, [e.len, e.len] as [number, number]]) {
      if (s0 - t > 0.1) out.push({ a: [e.a[0] + e.tx * t, e.a[1] + e.ty * t], tx: e.tx, ty: e.ty, nx: -e.nx, ny: -e.ny, len: s0 - t })
      t = Math.max(t, s1)
    }
  }
  return out
}

/** Shell shared by every typical floor of a tower: walls, lintels, room floors, lobby floor. Always visible. */
export const residenceShell = (id: string, h: number, M: MaterialLib) => {
  const T = residenceData(id); if (!T) return []
  const p = id, out: THREE.Mesh[] = []
  const top = h - 0.02, wallH = top - SLAB
  const intW: THREE.BufferGeometry[] = [], extW: THREE.BufferGeometry[] = []
  for (const f of T.flats) {
    for (const w of f.walls) intW.push(prismPP(w, SLAB, wallH))
    for (const w of f.band) extW.push(prismPP(w, SLAB, wallH))
  }
  // lintels over doors and openings, infill where the CAD gap is wider than the door
  const b = new Batch()
  for (const f of T.flats) {
    for (const d of f.doors) {
      const nx = -d.ax[1], nz = d.ax[0]
      b.at(d.c[0], SLAB, d.c[1], nx, nz)
      const open = d.k === 'open', head = open ? 2.7 : DOOR_H, span = open ? d.L : d.L + 0.04
      if (top - SLAB - head > 0.02) b.box('wallInt', 0, head, 0, span, top - SLAB - head, 0.2)
      if (!open && d.L - d.w > 0.12) { const fw = (d.L - d.w) / 2; for (const sx of [-1, 1]) b.box('wallInt', sx * (d.w / 2 + fw / 2), 0, 0, fw + 0.02, head, 0.18) }
    }
    if (f.main) { const m = f.main; b.at(m.c[0], SLAB, m.c[1], -m.ax[1], m.ax[0]); b.box('wallExt', 0, 2.6, 0, m.w + 0.1, top - SLAB - 2.6, 0.24) }
  }
  // floors per room, with a marble inlay border in the living rooms and a wood border in the bedrooms
  const fl = new Map<MK, THREE.BufferGeometry[]>()
  const add = (k: MK, g: THREE.BufferGeometry) => { if (!fl.has(k)) fl.set(k, []); fl.get(k)!.push(g) }
  for (const f of T.flats) for (const r of f.rooms) {
    const k = FLOOR[r.t] ?? 'marbleFloor'
    if (r.pi && r.t !== 'bedroom') { add('marbleInlay', floorOf(r.p, SLAB + 0.008)); add(k, floorOf(r.pi, SLAB + 0.012)) }
    else if (r.pi) { add('woodDark', floorOf(r.p, SLAB + 0.008)); add(k, floorOf(r.pi, SLAB + 0.012)) }
    else add(k, floorOf(r.p, SLAB + (r.t === 'balcony' ? 0.0 : 0.01)))
  }
  for (const l of T.lobby) add('marbleFloor', floorOf(l.outer, SLAB + 0.006))
  if (intW.length) out.push(mesh(`${p}_Flat_Walls`, merge(intW), M.wallInt, true, true))
  if (extW.length) out.push(mesh(`${p}_Flat_Walls_Perimeter`, merge(extW), M.wallInt, true, true))
  for (const [k, gs] of fl) out.push(mesh(`${p}_Flat_Floor_${String(k)}`, merge(gs), M[k] as THREE.Material, false, true))
  const lg = b.build(`${p}_Flat_Lintels`, M)
  for (const c of [...lg.children] as THREE.Mesh[]) { c.name = `${p}_Flat_Lintels_${c.name.split('_').pop()}`; c.castShadow = false; c.receiveShadow = true; out.push(c) }
  return out
}

/** Doors, joinery, finishes, lighting fixtures and furniture: one group per tower, cloned per floor and shown only
 *  near the camera (Scene.tsx). */
export const residenceDetail = (id: string, h: number, M: MaterialLib) => {
  const T = residenceData(id); if (!T) return null
  const b = new Batch(), top = h - 0.02, Y = SLAB + 0.012, CH = top - SLAB   // ceiling height above the floor
  const rnd = K.rnd(id.length * 7.3)
  for (const f of T.flats) {
    // ---------------------------------------------------------------- doors: walnut leaves opened into the room, bronze frames
    for (const d of f.doors) {
      if (d.k === 'open') continue
      let nx = -d.ax[1], nz = d.ax[0]
      if ((d.into[0] - d.c[0]) * nx + (d.into[1] - d.c[1]) * nz < 0) { nx = -nx; nz = -nz }
      const wet = d.t.some((t) => t === 'toilet' || t === 'powder')
      b.at(d.c[0], SLAB, d.c[1], nx, nz)
      for (const sx of [-1, 1]) b.box('bronze', sx * (d.w / 2 + 0.025), 0, 0, 0.05, DOOR_H, 0.22)
      b.box('bronze', 0, DOOR_H - 0.05, 0, d.w + 0.1, 0.05, 0.22)
      // hinge on the local -X jamb, leaf swung 90 degrees into the room along +Z
      const hx = -d.w / 2 + 0.03, lw = d.w - 0.04
      b.box(wet ? 'woodLight' : 'woodDark', hx + 0.025, 0.01, 0.12 + lw / 2, 0.045, DOOR_H - 0.07, lw)
      b.box('bronze', hx + 0.06, 0.95, 0.12 + lw - 0.08, 0.02, 0.24, 0.02); b.box('bronze', hx - 0.01, 0.95, 0.12 + lw - 0.08, 0.02, 0.24, 0.02)
    }
    // ---------------------------------------------------------------- main door: tall walnut pivot door with bronze inlays
    if (f.main) {
      const m = f.main
      let nx = -m.ax[1], nz = m.ax[0]
      if ((m.into[0] - m.c[0]) * nx + (m.into[1] - m.c[1]) * nz < 0) { nx = -nx; nz = -nz }
      b.at(m.c[0], SLAB, m.c[1], nx, nz)
      for (const sx of [-1, 1]) b.box('bronze', sx * (m.w / 2 + 0.04), 0, 0, 0.08, 2.6, 0.3)
      b.box('bronze', 0, 2.55, 0, m.w + 0.16, 0.08, 0.3)
      const lw = m.w - 0.06, hx = -m.w / 2 + 0.05
      b.box('woodDark', hx + 0.035, 0.01, 0.16 + lw / 2, 0.065, 2.5, lw)
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.box('bronze', hx + 0.035 + sx * 0.035, 0.35 + i * 0.5, 0.16 + 0.1, 0.006, 0.02, lw - 0.2)
      b.box('bronze', hx + 0.08, 0.6, 0.16 + lw - 0.12, 0.03, 1.2, 0.03)
      // brass name plate and a wall sconce pair on the lobby side
      b.box('brass', m.w / 2 + 0.3, 1.45, -0.135, 0.22, 0.12, 0.01)
      for (const sx of [-1, 1]) { b.box('bronze', sx * (m.w / 2 + 0.55), 1.9, -0.14, 0.08, 0.32, 0.03); b.box('glowSconce', sx * (m.w / 2 + 0.55), 1.92, -0.16, 0.06, 0.28, 0.01) }
    }
    // ---------------------------------------------------------------- per room finishes
    for (const r of f.rooms) {
      const cuts = f.doors.map((d) => ({ c: d.c, half: (d.k === 'open' ? d.L : d.w) / 2 + 0.1 })).concat(f.main ? [{ c: f.main.c, half: f.main.w / 2 + 0.15 }] : [])
      const runs = roomRuns(r, cuts)
      const wet = r.t === 'toilet' || r.t === 'powder', dryRoom = !wet && r.t !== 'balcony'
      for (const e of runs) {
        const ang = Math.atan2(e.nx, e.ny)
        const mid = (o: number, s: number): P2 => [e.a[0] + e.tx * s + e.nx * o, e.a[1] + e.ty * s + e.ny * o]
        const c = mid(0, e.len / 2)
        if (dryRoom) { b.atAng(c[0], Y, c[1], ang); b.box('woodDark', 0, 0, 0.008, e.len, 0.1, 0.016) }           // skirting
        if (wet) {                                                                                                   // book-matched marble to 2.4 m
          b.atAng(c[0], SLAB, c[1], ang); b.box('marble', 0, 0, 0.012, e.len, 2.4, 0.02)
          b.box('bronze', 0, 2.4, 0.016, e.len, 0.02, 0.025)
        }
      }
      // false ceiling: perimeter bulkhead with a warm cove in the living rooms, bedrooms and passages
      if (r.t === 'living' || r.t === 'bedroom' || r.t === 'passage') {
        for (const e of edges(r.p as Poly)) {
          if (e.len < 0.3) continue
          const ix = -e.nx, iz = -e.ny, w = r.t === 'passage' ? 0.0 : 0.45
          const cx = (e.a[0] + e.b[0]) / 2 + ix * w / 2, cz = (e.a[1] + e.b[1]) / 2 + iz * w / 2
          b.atAng(cx, SLAB, cz, Math.atan2(ix, iz))
          if (w > 0) { b.box('ceiling', 0, CH - 0.28, 0, e.len, 0.28, w); b.box('glowStrip', 0, CH - 0.3, w / 2 + 0.04, e.len - w, 0.015, 0.05) }
          b.box('bronze', 0, CH - 0.02, w / 2 + 0.002, e.len, 0.02, 0.01)
        }
      }
      // downlights on a grid inside the room
      if (r.t !== 'balcony') {
        const xs = r.p.map((q) => q[0]), zs = r.p.map((q) => q[1])
        const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
        const st = r.t === 'living' ? 1.4 : 1.2
        b.at(0, SLAB, 0)
        for (let x = x0 + st / 2; x < x1; x += st) for (let z = z0 + st / 2; z < z1; z += st) {
          if (!pointInPoly([x, z], r.p as Poly)) continue
          const inner = (r.pi && pointInPoly([x, z], r.pi as Poly)) || !r.pi
          if (r.t === 'living' || r.t === 'bedroom') { if (inner) continue }      // the cove carries those rooms
          b.disc('glowDown', x, CH - 0.31 * (r.t === 'living' || r.t === 'bedroom' ? 1 : 0) - 0.006, z, 0.05)
        }
        if (r.t === 'living' || r.t === 'bedroom') for (let x = x0 + 0.65; x < x1; x += 1.6) for (let z = z0 + 0.65; z < z1; z += 1.6) {
          if (pointInPoly([x, z], r.p as Poly) && !(r.pi && pointInPoly([x, z], r.pi as Poly))) b.disc('glowDown', x, CH - 0.286, z, 0.045)
        }
      }
    }
    // ---------------------------------------------------------------- drapes and sheers at the windows of living rooms and bedrooms
    for (const w of f.wins) {
      if (w.t !== 'living' && w.t !== 'bedroom') continue
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 0.8) continue
      let nx = -dz / L, nz = dx / L
      const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2
      if ((w.rc[0] - mx) * nx + (w.rc[1] - mz) * nz < 0) { nx = -nx; nz = -nz }
      b.at(mx + nx * 0.1, SLAB, mz + nz * 0.1, nx, nz)
      b.box('bronze', 0, CH - 0.12, 0, L - 0.1, 0.03, 0.03)
      for (const sx of [-1, 1]) {
        const pw = Math.min(0.7, L * 0.18), x = sx * (L / 2 - pw / 2 - 0.08), n = Math.round(pw / 0.11)
        for (let i = 0; i < n; i++) b.rbox(w.t === 'living' ? 'linen' : 'fabricDark', x - pw / 2 + (i + 0.5) * pw / n, 0.02, (i % 2) * 0.03, pw / n * 0.85, CH - 0.16, 0.05, 0.02)
      }
      const sw = L - 2 * Math.min(0.7, L * 0.18) - 0.3
      if (sw > 0.6 && w.t === 'living') for (let i = 0, n = Math.round(sw / 0.16); i < n; i++) b.box('sheer', -sw / 2 + (i + 0.5) * (sw / n), 0.03, 0.04 + (i % 2) * 0.02, sw / n * 0.75, CH - 0.18, 0.02)
    }
  }
  // ---------------------------------------------------------------- furniture from the layout
  const inRoom = (x: number, z: number) => { for (const f of T.flats) for (const r of f.rooms) if (pointInPoly([x, z], r.p as Poly)) return r; return null }
  for (const it of T.items) {
    const { x, z, fx, fz, w, d } = it
    b.at(x, Y, z, fx, fz)
    const back = -d / 2
    switch (it.k) {
      case 'bed': {
        const L = 2.1
        b.at(x, Y, z, fx, fz)
        if (it.noSides) {
          b.rbox('woodDark', 0, 0.1, 0, w + 0.1, 0.25, L + 0.05, 0.03); b.rbox('linen', 0, 0.35, 0.02, w, 0.22, L - 0.05, 0.06)
          b.rbox('linen', 0, 0.54, -0.05, w - 0.02, 0.06, L - 0.5, 0.03); b.rbox('fabricAccent', 0, 0.55, L / 2 - 0.45, w + 0.04, 0.04, 0.55, 0.02)
          for (const sx of [-1, 1]) b.rbox('linen', sx * w / 4, 0.57, -L / 2 + 0.3, w / 2 - 0.12, 0.16, 0.42, 0.07)
          b.rbox('velvetGreen', 0, 0.1, -L / 2 - 0.05, w + 0.2, 1.25, 0.12, 0.04)
        } else {
          K.bed(b, w, L)
          // upholstered wall panel behind the bed and pendant lights over the bedside tables
          b.box('wallPanel', 0, 0, -L / 2 - 0.13, w + 1.6, CH - 0.32, 0.04)
          for (const sx of [-1, 1]) { b.cyl('bronze', sx * (w / 2 + 0.42), 1.05, -L / 2 + 0.22, 0.004, CH - 0.32 - 1.05, 4); b.sphere('glowShade', sx * (w / 2 + 0.42), 1.0, -L / 2 + 0.22, 0.11, 1, 1.2, 1, 2) }
        }
        b.rbox('velvetGreen', 0, 0, L / 2 + 0.35, Math.min(1.3, w - 0.2), 0.45, 0.42, 0.05)                       // bench at the foot
        break
      }
      case 'tvConsole':
        b.box('woodDark', 0, 0.1, 0, w, 0.42, d); b.box('marble', 0, 0.52, 0, w + 0.02, 0.025, d + 0.02)
        b.box('bronze', 0, 0, 0, w - 0.2, 0.1, d - 0.1); b.box('tvScreen', 0, 1.0, -d / 2 + 0.03, 1.25, 0.72, 0.03)
        b.cyl('ceramic', w / 2 - 0.2, 0.545, 0, 0.07, 0.26, 12, 0.04)
        break
      case 'wardrobe':
        K.wardrobe(b, w, 2.6)
        b.box('glowStrip', 0, 2.6, 0.29, w, 0.012, 0.02)
        break
      case 'desk':
        b.rbox('woodDark', 0, 0.73, back + 0.3, w, 0.04, 0.55, 0.01)
        for (const sx of [-1, 1]) b.box('bronze', sx * (w / 2 - 0.05), 0, back + 0.3, 0.04, 0.73, 0.5)
        K.tableLamp(b, w / 2 - 0.2, 0.77, back + 0.15)
        b.box('artCanvas', 0, 1.2, back + 0.01, Math.min(w, 1.0), 0.7, 0.02)
        K.chair(b, 0, back + 0.85, Math.PI, 'leather')
        break
      case 'loungeChair':
        K.armchair(b, 'boucle'); b.at(x, Y, z, fx, fz); b.atAng(x, Y, z, Math.atan2(fx, fz))
        b.cyl('marble', 0.62, 0.5, 0.1, 0.2, 0.03, 18); b.cyl('bronze', 0.62, 0, 0.1, 0.02, 0.5, 8)
        K.floorLamp(b)
        break
      case 'sofa':
        K.sofa(b, w, 1.0, 'boucle')
        b.box('woodDark', 0, 0, back - 0.02, w, 0.06, 0.02)
        for (const sx of [-1, 1]) { b.at(x + (fz) * sx * (w / 2 + 0.32), Y, z - fx * sx * (w / 2 + 0.32), fx, fz); K.sideTable(b); K.tableLamp(b, 0, 0.58, 0) }
        b.at(x, Y, z, fx, fz)
        b.box('artCanvas', 0, 1.25, back - 0.03, Math.min(w * 0.75, 2.2), 1.0, 0.02); b.box('bronze', 0, 1.22, back - 0.04, Math.min(w * 0.75, 2.2) + 0.06, 1.06, 0.015)
        break
      case 'tvWall':
        // book-matched onyx feature wall with a fluted walnut surround, floating console and backlight
        b.box('onyx', 0, 0, back + 0.02, w + 0.4, CH - 0.32, 0.03)
        for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) b.box('woodDark', sx * (w / 2 + 0.28 + i * 0.09), 0, back + 0.03, 0.05, CH - 0.32, 0.05)
        b.box('woodDark', 0, 0.22, back + 0.24, w, 0.36, 0.42); b.box('glowStrip', 0, 0.2, back + 0.24, w - 0.1, 0.012, 0.38)
        b.box('tvScreen', 0, 1.0, back + 0.06, Math.min(1.9, w - 0.3), 1.07, 0.04)
        b.cyl('ceramic', -w / 2 + 0.3, 0.58, back + 0.25, 0.08, 0.34, 12, 0.05); b.sphere('goldPolished', w / 2 - 0.35, 0.68, back + 0.25, 0.1)
        break
      case 'coffeeTable':
        if (it.rug) b.plane('rug', 0, 0.004, 0, it.rug[0], it.rug[1])
        K.coffeeTable(b, w, d)
        break
      case 'armchair': K.armchair(b, 'velvetGreen'); break
      case 'floorLamp': K.floorLamp(b); break
      case 'dining': {
        const n = it.n ?? 6
        b.plane('rug', 0, 0.004, 0, w + 1.5, d + 1.9)
        K.diningSet(b, n, w)
        if (n >= 6) for (const sx of [-1, 1]) K.chair(b, sx * (w / 2 + 0.38), 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 'velvetGreen')
        K.chandelier(b, CH - 0.31 + 0.0, 0.55)
        for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; b.sphere('crystal', Math.cos(a) * 0.5, CH - 0.31 - 0.95 - (i % 3) * 0.06, Math.sin(a) * 0.5 * 0.6, 0.03) }
        break
      }
      case 'crockery':
        b.box('woodDark', 0, 0.12, 0, w, 0.72, d); b.box('marble', 0, 0.84, 0, w + 0.02, 0.03, d + 0.02)
        for (let i = 0; i < Math.round(w / 0.45); i++) b.box('bronze', -w / 2 + 0.225 + i * 0.45, 0.4, d / 2 + 0.005, 0.015, 0.2, 0.01)
        b.box('mirror', 0, 1.15, back + 0.01, w * 0.8, 1.0, 0.015); b.box('bronze', 0, 1.13, back + 0.005, w * 0.8 + 0.06, 1.04, 0.01)
        b.cyl('ceramic', -w / 2 + 0.3, 0.87, 0, 0.09, 0.4, 14, 0.05); b.sphere('goldPolished', w / 2 - 0.3, 0.95, 0, 0.09)
        break
      case 'console':
        b.box('marble', 0, 0.8, 0, w, 0.04, d); for (const sx of [-1, 1]) b.box('brass', sx * (w / 2 - 0.08), 0, 0, 0.03, 0.8, d - 0.08)
        b.rbox('mirror', 0, 1.05, back + 0.01, Math.min(1.0, w - 0.2), 1.3, 0.02, 0.01); b.box('brass', 0, 1.03, back + 0.005, Math.min(1.0, w - 0.2) + 0.06, 1.34, 0.01)
        K.tableLamp(b, -w / 2 + 0.2, 0.84, 0); b.cyl('ceramic', w / 2 - 0.25, 0.84, 0, 0.1, 0.26, 14, 0.07)
        break
      case 'plant': K.plant(b, 1.5 + rnd() * 0.5, 0.45); break
      case 'bookshelf': K.bookshelf(b, w, 2.3); break
      case 'kitchenRun': K.kitchenRun(b, w); b.box('glowStrip', 0, 0.06, 0.28, w, 0.01, 0.02); break
      case 'fridge':
        b.box('chrome', 0, 0, 0, w, 2.05, d - 0.02); b.box('blackMetal', 0, 0.02, d / 2 - 0.005, 0.005, 2.0, 0.01)
        for (const sx of [-1, 1]) b.box('chrome', sx * 0.06, 0.9, d / 2 + 0.02, 0.02, 0.6, 0.02)
        break
      case 'vanity':
        b.box('woodDark', 0, 0.35, 0.02, w, 0.45, d - 0.04); b.box('marble', 0, 0.8, 0, w + 0.02, 0.04, d)
        b.cyl('ceramic', 0, 0.84, 0.02, 0.2, 0.12, 24, 0.22); b.box('brass', 0, 0.84, back + 0.06, 0.03, 0.28, 0.03); b.box('brass', 0, 1.1, back + 0.12, 0.025, 0.025, 0.14)
        b.rbox('mirror', 0, 1.15, back + 0.03, Math.max(0.5, w - 0.2), 0.95, 0.02, 0.01); b.box('glowStrip', 0, 1.12, back + 0.02, Math.max(0.5, w - 0.2) + 0.04, 1.01, 0.005)
        b.box('glowStrip', 0, 0.33, 0.0, w - 0.05, 0.01, d - 0.1)
        break
      case 'wc':
        b.box('marble', 0, 0, back + 0.1, 0.6, 1.1, 0.2)
        b.rbox('ceramic', 0, 0.3, back + 0.45, 0.38, 0.32, 0.52, 0.12); b.rbox('whiteGloss', 0, 0.62, back + 0.45, 0.38, 0.03, 0.5, 0.1)
        b.box('chrome', 0, 0.9, back + 0.205, 0.22, 0.14, 0.01)
        break
      case 'outdoorSet':
        for (const sx of [-1, 1]) { b.at(x + fz * sx * 0.45, Y, z - fx * sx * 0.45, fx, fz); b.rbox('woodLight', 0, 0.18, 0, 0.66, 0.08, 0.66, 0.02); b.rbox('linen', 0, 0.26, 0.04, 0.6, 0.12, 0.56, 0.05); b.rbox('linen', 0, 0.26, -0.27, 0.6, 0.5, 0.12, 0.05); for (const a of [-1, 1]) for (const c of [-1, 1]) b.box('woodLight', a * 0.28, 0, c * 0.28, 0.04, 0.18, 0.04) }
        b.at(x, Y, z, fx, fz); b.cyl('travertine', 0, 0, 0.45, 0.25, 0.42, 20)
        break
      case 'planterBox':
        b.box('stoneDark', 0, 0, 0, w, 0.5, d); b.box('soil', 0, 0.5, 0, w - 0.06, 0.01, d - 0.06)
        for (let i = 0; i < Math.max(1, Math.round(w / 0.35)); i++) b.sphere('plantLeaf', -w / 2 + 0.17 + i * 0.35, 0.72, 0, 0.22, 1, 0.9, 0.8, 1)
        break
      case 'washer':
        b.box('whiteGloss', -w / 2 + 0.33, 0, 0, 0.6, 0.85, 0.58); b.disc('chrome', -w / 2 + 0.33, 0.45, 0.295, 0.17, false)
        b.box('travertine', 0, 0.86, 0, w, 0.03, d)
        break
      case 'art': b.at(x, Y, z, fx, fz); K.art(b, w, 0.8, 1.55); break
      default: break
    }
    void inRoom
  }
  return b.build(`${id}_Flat_Detail`, M, true)
}

/** light anchors of one floor (plan x, height above floor level, z, intensity) */
export const residenceLights = (id: string) => (residenceData(id)?.lights ?? []).map(([x, z, i]) => ({ x, z, i }))
