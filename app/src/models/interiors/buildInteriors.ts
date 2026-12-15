import { residenceLights } from '../towers/residences'
import * as THREE from 'three'
import D from '../../config/interiors.json'
import { RAM, SAI } from '../../config/towers'
import { PODIUM_FTF, EDECK_FTF, E7_FTF, LOBBY_HEIGHT } from '../../config/levels'
import type { MaterialLib } from '../../materials/materials'
import { SITE } from '../../config/site'
import type { Poly, P2 } from '../../config/site'
import { cap, mesh, pointInPoly, distToPoly, merge, orientedBox } from '../../utils/geometry'
import { TreeBatch } from '../landscape/buildLandscape'
import * as K from './kit'
import { Batch } from './kit'
import { registerRoom, registerArea, rectPoly as camRect } from '../../cameras/roomCams'
import { PICKLEBALL } from '../site/pickleball'
import * as AR from './amenityRooms'
import { buildEdeck } from './edeckCad'
import { buildDropoff, COURT, LOBBIES } from './dropoff'
import { buildFlight, rampOutline, RAMPS, p5Cut, NFLIGHT } from '../podium/ramps'
import PC from '../../config/podiumcad.json'
import ARR from '../../config/arrival.json'

/** Interiors of Ram Tower, placed from the drawings (positions read off the pages through work/page_fits.json):
 *  ground entrance lobby and drop off (p26), parking podium (p27), E deck amenities (p28 labels, p29 and p30 layouts),
 *  lift lobbies (p31 core), west 3BHK (p31 walls) and terrace (p32). Finishes and furniture are illustrative. */

type V2 = [number, number]
interface Rect { c: V2; ax: V2; L: number; W: number }
export interface LightAnchor { x: number; y: number; z: number; i: number }

const SLAB = 0.22
const frameOf = (f: Rect) => {
  const n: V2 = [-f.ax[1], f.ax[0]]
  return { ...f, n, P: (s: number, t: number): V2 => [f.c[0] + f.ax[0] * s + n[0] * t, f.c[1] + f.ax[1] * s + n[1] * t] }
}
type Frame = ReturnType<typeof frameOf>
const rectPoly = (f: Frame, padS = 0, padT = 0): Poly => [f.P(-f.L / 2 - padS, -f.W / 2 - padT), f.P(f.L / 2 + padS, -f.W / 2 - padT), f.P(f.L / 2 + padS, f.W / 2 + padT), f.P(-f.L / 2 - padS, f.W / 2 + padT)]

/** cap with planar metre UVs (ShapeGeometry already uses plan metres as UV) */
const floor = (pts: Poly, y: number) => cap(pts, y)
/** convex hull: a gap free floor sheet for plan outlines that triangulate badly (walls hide the overhang) */
const hull = (pts: Poly): Poly => {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo: P2[] = [], up: P2[] = []
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q) }
  for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q) }
  return lo.slice(0, -1).concat(up.slice(0, -1))
}

export interface InteriorsOut { anchors: LightAnchor[] }

const RAMP0 = rampOutline(0), RAMP1 = rampOutline(1)

/** CAD ground, 1st and typical podium sheets (dwg/podgen*.py): car slots from the 'KPA Vehicle' blocks, walls of the cores
 *  and shops, vehicle paths. Each car is parked nose out, facing the nearest drive aisle. */
type Band = 'GF' | '1ST' | 'POD'
/** podium outline: the perimeter wall's inner face is about 0.65 m inside it */
const WALL_IN = SITE.podium as Poly
interface CadSlot { p: number[]; ax: number[]; L?: number; W?: number }
const slotsOf = (band: Band, y: number): K.CarSlot[] => {
  const paths = PC[band].paths as number[][][]
  return (PC[band].cars as CadSlot[]).map((c): K.CarSlot | null => {
    let best = 1e9, dx0 = 0, dz0 = 0
    for (const sg of paths) for (let i = 1; i < sg.length; i++) {
      const a = sg[i - 1], e = sg[i], dx = e[0] - a[0], dz = e[1] - a[1], L2 = dx * dx + dz * dz || 1
      const u = Math.max(0, Math.min(1, ((c.p[0] - a[0]) * dx + (c.p[1] - a[1]) * dz) / L2))
      const qx = a[0] + u * dx - c.p[0], qz = a[1] + u * dz - c.p[1], d = Math.hypot(qx, qz)
      if (d < best) { best = d; dx0 = qx; dz0 = qz }
    }
    const sg = c.ax[0] * dx0 + c.ax[1] * dz0 >= 0 ? 1 : -1
    const fx = c.ax[0] * sg, fz = c.ax[1] * sg
    // the saloon is drawn 4.7 m long (CAD block 4.5 m); keep the whole car 0.3 m inside the podium's inner wall face
    // big CAD bays (5.50 m) get executive saloons and luxury SUVs, the 4.51 m bays compact hatchbacks
    const big = (c.L ?? 5.5) > 5, h = Math.abs(Math.round(c.p[0] * 7.3 + c.p[1] * 3.1)) % 5
    const kind: K.CarKind = big ? (h < 2 ? 'suv' : 'saloon') : 'hatch'
    const S = 1, hl = K.CAR_SPECS[kind].L / 2, hw = K.CAR_SPECS[kind].W / 2
    const fits = (x: number, z: number) => [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw]].every(([a, w]) => {
      const q: P2 = [x + fx * a + fz * w, z + fz * a - fx * w]; return pointInPoly(q, WALL_IN) && distToPoly(q, WALL_IN) > 0.22 })
    let x = c.p[0], z = c.p[1]
    let ok = fits(x, z)
    if (!ok) for (const d of [0.15, 0.3, 0.45, 0.6, 0.8, -0.15, -0.3, -0.45, -0.6, -0.8]) if (fits(c.p[0] + fx * d, c.p[1] + fz * d)) { x = c.p[0] + fx * d; z = c.p[1] + fz * d; ok = true; break }
    return ok ? { x, y, z, fx, fz, s: S, kind, L: c.L ?? 5.5, W: c.W ?? 2.5 } : null
  }).filter((c): c is K.CarSlot => c !== null)
}
/** bay lines (2.5 x 5.0 m), a wheel stop and an LED tube over each bay */
const bays = (b: Batch, cars: (K.CarSlot & { L?: number; W?: number })[], ceil: number) => cars.forEach((c) => {
  b.at(c.x, c.y, c.z, c.fx, c.fz)
  const L = c.L ?? 5.0, W = c.W ?? 2.5   // bay lines at the CAD bay size (5.50 x 2.51 or 4.51 x 2.33)
  b.box('parkLine', -W / 2, 0.004, 0, 0.1, 0.01, L); b.box('parkLine', W / 2, 0.004, 0, 0.1, 0.01, L)
  b.box('stoneDark', 0, 0, -L / 2 + 0.55, 1.5, 0.12, 0.18)
  b.box('glowTube', 0, ceil - c.y - 0.12, 0, 0.08, 0.05, 1.5)
})
/** CAD walls (cores, lift shafts, shop partitions) extruded floor to soffit */
const cadWalls = (b: Batch, band: Band, y0: number, y1: number, skip: Poly[] = []) => {
  b.at(0, 0, 0)
  // the CAD wall layer repeats many lines (blocks drawn twice): keep each wall once, drop slivers, and leave out the
  // walls inside spaces that are modelled on their own (entrance lobbies, arrival court, ramps)
  const seen = new Set<string>()
  const ws = (PC[band].walls as number[][]).filter(([ax, az, bx, bz]) => {
    if (Math.hypot(bx - ax, bz - az) < 0.08) return false
    const k1 = [ax, az, bx, bz].map((v) => v.toFixed(1)).join(), k2 = [bx, bz, ax, az].map((v) => v.toFixed(1)).join()
    if (seen.has(k1) || seen.has(k2)) return false
    seen.add(k1)
    const m: P2 = [(ax + bx) / 2, (az + bz) / 2]
    return !skip.some((q) => pointInPoly(m, q) && distToPoly(m, q) > 0.25)
  })
  const gs = ws.map(([ax, az, bx, bz]) => orientedBox((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) + 0.04, y1 - y0, 0.1, -Math.atan2(bz - az, bx - ax)))
  if (gs.length) b.push('wallPanel', merge(gs))
}
/** epoxy floor sheet over a podium with the ramp (and lobby) openings left open */
const sheet = (outer: Poly, holes: Poly[], y: number) => {
  const sh = new THREE.Shape(); outer.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)))
  for (const h of holes) { const hp = new THREE.Path(); h.forEach(([x, z], i) => (i ? hp.lineTo(x, -z) : hp.moveTo(x, -z))); hp.closePath(); sh.holes.push(hp) }
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g
}

export const buildInteriors = (ram: THREE.Group, podium: THREE.Group, M: MaterialLib, sai?: THREE.Group): InteriorsOut => {
  const anchors: LightAnchor[] = []
  const lvl = (root: THREE.Group, id: string) => root.children.find((c) => c.userData.id === id) as THREE.Group
  const light = (g: THREE.Group, x: number, y: number, z: number, i = 1) => anchors.push({ x, y: g.userData.fl + y, z, i })
  const clearGlass = (g: THREE.Group) => g.children.forEach((c) => { if (/_Glazing$/.test(c.name)) (c as THREE.Mesh).material = M.glassClear })

  const core = D.core as Poly
  const coreWalls = (b: Batch, y0: number, h: number) => {
    // core walls from the plan (lift shafts, stairs) on floors where the kit does not build plan walls
    const gs: THREE.BufferGeometry[] = []
    for (const w of RAM.plan.walls) {
      const c = w.outer.reduce((a, q) => [a[0] + q[0] / w.outer.length, a[1] + q[1] / w.outer.length], [0, 0]) as P2
      if (!(pointInPoly(c, core) || distToPoly(c, core) < 0.5)) continue
      const s = new THREE.Shape(); w.outer.forEach(([x, y], i) => (i ? s.lineTo(x, -y) : s.moveTo(x, -y)))
      const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); gs.push(g)
    }
    b.at(0, 0, 0); for (const g of gs) b.push('wallPanel', g)
  }
  const liftLobby = (b: Batch, y0: number, h: number, withCabin = false, cores: Poly[] = [core]) => {
    b.at(0, 0, 0)
    for (const c of cores) b.push('marbleFloor', floor(c, y0 + 0.045))
    D.liftDoors.forEach((d, di) => {
      if (di === 0) return                                    // car 1 is the working lift (components/Lift.tsx)
      const [x, z] = d.p as V2; const f = d.face === 'S' ? 1 : -1
      b.at(x, y0, z + f * 0.02, 0, f)
      b.box('liftPanel', -0.68, 0, 0, 0.24, 2.6, 0.08); b.box('liftPanel', 0.68, 0, 0, 0.24, 2.6, 0.08); b.box('liftPanel', 0, 2.3, 0, 1.6, 0.3, 0.08)
      b.box('blackMetal', 0, 0, 0.03, 1.1, 2.25, 0.04)       // doors
      b.box('liftPanel', -0.275, 0.01, 0.055, 0.53, 2.22, 0.02); b.box('liftPanel', 0.275, 0.01, 0.055, 0.53, 2.22, 0.02)
      b.box('glowStrip', 0.62, 1.2, 0.06, 0.06, 0.12, 0.01) // call button
    })
    // ceiling lights along the lobby arms
    b.at(0, 0, 0)
    const bb = core.reduce((a, p) => ({ x0: Math.min(a.x0, p[0]), x1: Math.max(a.x1, p[0]), y0: Math.min(a.y0, p[1]), y1: Math.max(a.y1, p[1]) }), { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 })
    for (let x = bb.x0 + 1; x < bb.x1; x += 2.2) for (let z = bb.y0 + 1; z < bb.y1; z += 2.2) if (cores.some((c) => pointInPoly([x, z], c))) b.disc('glowDown', x, y0 + h - 0.06, z, 0.07)
    void withCabin
  }

  // ===================================================== ground: arrival court, drop off, Ram and Sai entrance lobbies (CAD ground floor)
  {
    const g = lvl(podium, 'POD_G'); const y0 = 0.3, H = LOBBY_HEIGHT + 0.3
    const b = new Batch()
    liftLobby(b, y0, PODIUM_FTF - 0.3, true)
    const dpo = buildDropoff(b, y0, H)
    const rampLights = buildFlight(b, 0, 0)
    // ground cars and bays at the CAD ground floor slots (46), the shops and cores from the CAD walls
    const gCars = slotsOf('GF', y0).filter((c) => ![COURT, ...LOBBIES, RAMP0, RAMP1].some((q) => pointInPoly([c.x, c.z], q) || distToPoly([c.x, c.z], q) < 0.3))
    bays(b, gCars, PODIUM_FTF)
    cadWalls(b, 'GF', y0, PODIUM_FTF, [COURT, ...LOBBIES, RAMP0, RAMP1])
    g.add(K.carFleet('GROUND_Cars', gCars, M))
    const lobbyGrp = b.build('GROUND_ARRIVAL_COURT_AND_LOBBIES', M)
    lobbyGrp.children.forEach((o) => { if (/marbleNero|graniteBlack|soil|canopySoffit|marbleFloor|shrub/.test(o.name)) o.receiveShadow = true })
    g.add(lobbyGrp)
    for (const l of [...dpo.lights, ...rampLights]) light(g, l.x, l.y, l.z, l.i)
  }

  // ===================================================== parking podiums 1 to 5 (CAD 1ST FLOOR PLAN: 82 cars, PODIUM FLOOR PLAN: 145 cars each)
  for (let k = 1; k <= NFLIGHT; k++) {
    const lid = `POD_P${k}`, band: Band = k === 1 ? '1ST' : 'POD'
    const g = lvl(podium, lid); const y0 = 0.3, H = g.userData.height as number
    const b = new Batch(); b.at(0, 0, 0)
    const VOID = ARR.p1Void as Poly
    const cars = slotsOf(band, y0).filter((c) => k !== 1 || !(pointInPoly([c.x, c.z], VOID) || distToPoly([c.x, c.z], VOID) < 1.2))
    bays(b, cars, H)
    cadWalls(b, band, y0, H, [rampOutline(0, 0.3), rampOutline(1, 0.3), ...(k === 1 ? [VOID] : [])])
    const holes: Poly[] = k === NFLIGHT ? RAMPS.map((r, i) => rampOutline(i, 0.02, p5Cut(r.L))) : [rampOutline(0, 0.02), rampOutline(1, 0.02)]
    const A1 = ARR as unknown as { p1SlabParts: Poly[]; p1CoreParts: Poly[] }
    if (k === 1) {   // double height drop off court and lobbies (CAD first floor plan): floor = podium minus the void
      for (const pt of A1.p1SlabParts) b.push('epoxy', sheet(pt, holes.filter((h) => h.every((q) => pointInPoly(q, pt))), y0 + 0.004))
      // full-height infill wall on every void edge inside the podium (the driveway edge has the facade): the first floor
      // parking is closed off from the double-height court and lobbies; the court side is clad in marble with bronze
      // reveals and a warm cove line, matching the lobby walls below
      for (let i = 0; i < VOID.length; i++) {
        const a = VOID[i], e = VOID[(i + 1) % VOID.length], len = Math.hypot(e[0] - a[0], e[1] - a[1]); if (len < 0.4) continue
        const mx = (a[0] + e[0]) / 2, mz = (a[1] + e[1]) / 2
        if (distToPoly([mx, mz], SITE.podium as Poly) < 1.0) continue
        const tx = (e[0] - a[0]) / len, tz = (e[1] - a[1]) / len, ang = Math.atan2(tx, tz) + Math.PI / 2
        const toVoid = pointInPoly([mx - tz * 0.5, mz + tx * 0.5], VOID) ? 1 : -1   // local +z side faces the court
        b.atAng(mx, 0, mz, ang)
        const hw = H + 0.02, zc = toVoid * 0.1
        b.box('wallInt', 0, -0.35, -toVoid * 0.02, len + 0.2, hw + 0.35, 0.2)                     // block wall, slab edge to soffit
        b.box('marble', 0, -0.35, zc + toVoid * 0.03, len + 0.2, hw + 0.35, 0.03)             // court face
        for (const y of [y0 + 0.9, H - 0.6]) b.box('bronze', 0, y, zc + toVoid * 0.05, len + 0.2, 0.03, 0.015)
        b.box('glowStrip', 0, -0.33, zc + toVoid * 0.06, len, 0.03, 0.03)
      }
    } else b.push('epoxy', sheet(SITE.podium as Poly, holes, y0 + 0.004))
    const fl = k < NFLIGHT ? buildFlight(b, k, g.userData.fl) : []   // flight k leaves podium k; none above podium 5
    liftLobby(b, y0, H - 0.3, false, k === 1 ? A1.p1CoreParts : [core])
    g.add(b.build(`PARKING_P${k}`, M))
    g.add(K.carFleet(`PARKING_P${k}_Cars`, cars, M))
    const pad = cars.reduce((a, c) => ({ x0: Math.min(a.x0, c.x), x1: Math.max(a.x1, c.x), z0: Math.min(a.z0, c.z), z1: Math.max(a.z1, c.z) }), { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 })
    for (let x = pad.x0 + 4; x < pad.x1; x += 14) for (let z = pad.z0 + 4; z < pad.z1; z += 14) light(g, x, H - 0.6, z, 0.8)
    for (const l of fl) light(g, l.x, l.y, l.z, l.i)
  }

  // ===================================================== E deck (6th and 7th floors, CAD AD1271-EDECK-261209): walls, glass,
  // rooms and the double height banquet built from the CAD; the working lift's lobby doors on both floors
  { const ed = buildEdeck(M); podium.add(ed.group); anchors.push(...ed.anchors)
    for (const id of ['RAM_E6', 'RAM_E7']) { const g = lvl(ram, id); if (!g) continue; const b = new Batch(); liftLobby(b, SLAB, g.userData.height - SLAB - 0.02); g.add(b.build(`${id}_LIFT_LOBBY`, M)) } }

  const put = (b: Batch, f: Frame, s: number, t: number, ds: number, dt: number, y = SLAB) => {
    const p = f.P(s, t); const dx = f.ax[0] * ds + f.n[0] * dt, dz = f.ax[1] * ds + f.n[1] * dt
    b.at(p[0], y, p[1], dx, dz); return b
  }
  // furnished flats on every typical floor (models/towers/residences.ts): ceiling light anchors per room
  for (const tw of [ram, sai]) { if (!tw) continue
    const L = residenceLights(tw.userData.tower ?? (tw === ram ? 'RAM' : 'SAI'))
    tw.children.forEach((g) => { const u = g.userData; if (u.use !== 'residential' && u.use !== 'refuge') return; for (const l of L) light(g as THREE.Group, l.x, u.height - 0.5, l.z, l.i) })
  }
  // top floor lift lobby
  {
    const g = lvl(ram, 'RAM_R36'); const b = new Batch()
    liftLobby(b, SLAB, 3.5 - SLAB - 0.02); g.add(b.build('RAM_R36_LIFT_LOBBY', M))
    light(g, (D.liftTop as V2)[0], 2.6, (D.liftTop as V2)[1] + 2, 0.8)
  }

  // ===================================================== terrace (p32): pool, decks, amphitheatre, palms
  {
    const g = lvl(ram, 'RAM_TER'); const b = new Batch(); const T = D.terrace as unknown as Record<string, unknown>
    const yT = SLAB + 0.25
    const pool = frameOf(T.pool as Rect)
    const rim = 0.85
    b.at(0, 0, 0)
    b.push('poolTile', floor(rectPoly(pool), yT + 0.01))
    b.push('water', floor(rectPoly(pool), yT + rim - 0.12))
    const sides: [number, number, number, number][] = [[0, -pool.W / 2, pool.L, 0], [0, pool.W / 2, pool.L, 0], [-pool.L / 2, 0, 0, pool.W], [pool.L / 2, 0, 0, pool.W]]
    for (const [s, t, ls, lt] of sides) {
      const p = pool.P(s, t); const L = ls || lt; const ang = ls ? Math.atan2(pool.ax[0], pool.ax[1]) : Math.atan2(pool.n[0], pool.n[1])
      b.atAng(p[0], yT, p[1], ang + Math.PI / 2); b.box('poolTile', 0, 0, 0, L + 0.3, rim - 0.06, 0.25); b.box('marble', 0, rim - 0.06, 0, L + 0.5, 0.06, 0.45)
    }
    for (let i = 0; i < 4; i++) { const p = pool.P(-pool.L / 2 + 0.4 + i * 0.35, 0); b.atAng(p[0], yT, p[1], Math.atan2(pool.ax[0], pool.ax[1])); b.box('poolTile', 0, 0, 0, pool.W - 0.3, rim - 0.2 - i * 0.18, 0.35) }
    for (const r of T.decks as Rect[]) { const d = frameOf(r); const p = d.P(0, 0); b.at(p[0], yT, p[1], d.ax[0], d.ax[1]); b.box('woodLight', 0, 0, 0, d.W, 0.12, d.L) }   // one timber box: no coplanar top sheet (z-fight)
    // loungers and umbrellas on the first two decks
    for (const [k, r] of (T.decks as Rect[]).slice(0, 2).entries()) { const d = frameOf(r); for (const t of [-0.6, 0.6]) { const p = d.P(0, t); b.at(p[0], yT + 0.12, p[1], d.ax[0], d.ax[1]); K.lounger(b) } const p = d.P(-d.L / 2 + 0.4, 0); b.at(p[0], yT + 0.12, p[1]); if (k === 0) K.umbrella(b) }
    // amphitheatre: tiers stepping up toward the parapet
    const A = T.amphi as { a: V2; b: V2; inward: V2 }
    const ax = [A.b[0] - A.a[0], A.b[1] - A.a[1]]; const L = Math.hypot(ax[0], ax[1])
    for (let i = 0; i < 4; i++) {
      const off = 1.0 + i * 0.9
      const cx = (A.a[0] + A.b[0]) / 2 + A.inward[0] * off, cz = (A.a[1] + A.b[1]) / 2 + A.inward[1] * off
      b.at(cx, yT, cz, A.inward[0], A.inward[1]); b.box(i % 2 ? 'marble' : 'woodLight', 0, 0, 0, L * (0.82 - i * 0.12), 0.45 * (4 - i), 0.9)
    }
    // pergola over the lobby side deck
    { const d = frameOf((T.decks as Rect[])[3]); const p = d.P(0, 0); b.at(p[0], yT, p[1], d.ax[0], d.ax[1]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('bronze', sx * (d.W / 2 - 0.15), 0, sz * (d.L / 2 - 0.15), 0.15, 2.8, 0.15); for (let z = -d.L / 2; z <= d.L / 2; z += 0.35) b.box('bronze', 0, 2.8, z, d.W, 0.12, 0.06) }
    g.add(b.build('RAM_TERRACE_AMENITIES', M))
    const tb = new TreeBatch(); let s = 11; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
    for (const p of T.palms as V2[]) tb.palm(p[0], yT, p[1], 4.5 + r() * 2, r)
    const tg = tb.build('RAM_TERRACE_Palms', M); g.add(tg)
    light(g, pool.c[0], 3, pool.c[1], 0.6)
  }
  // ===================================================== named areas for the walk-mode amenity banner: ground floor and terraces
  {
    type A2 = [number, number][]
    const G = 'Ground floor'
    registerArea('g:lobbyRam', 'Ram Tower · Entrance Lobby', ARR.lobbyRam.poly as A2, -1, 10, G)
    registerArea('g:lobbySai', 'Sai Tower · Entrance Lobby', ARR.lobbySai.poly as A2, -1, 10, G)
    registerArea('g:court', 'Arrival Court · Drop Off', COURT as A2, -1, 6, G)
    registerArea('g:island', 'Landscape Island', ARR.island as A2, -1, 6, G)
    registerArea('g:landRam', 'Landscape Garden', ARR.landRam as A2, -1, 6, G)
    registerArea('g:landSai', 'Landscape Garden', ARR.landSai as A2, -1, 6, G)
    registerArea('g:ramCore', 'Ram Tower · Lift Lobby', SITE.ramCore as A2, -1, 5, G)
    registerArea('g:saiCore', 'Sai Tower · Lift Lobby', SITE.saiCore as A2, -1, 5, G)
    { const [cx, cz] = PICKLEBALL.c; registerArea('g:pickle', 'Pickleball Court', camRect({ c: [cx, cz], g: Math.PI + (PICKLEBALL.rot * Math.PI) / 180, L: PICKLEBALL.W + 1.4, W: PICKLEBALL.L + 1.4, y: 0 }), -1, 5, G) }
    ARR.gates.forEach((gt, i) => {
      if ((gt as { structure?: boolean }).structure === false) return
      const a = gt.a as V2, bq = gt.b as V2, d = [bq[0] - a[0], bq[1] - a[1]], l = Math.hypot(d[0], d[1]), n = [-d[1] / l, d[0] / l]
      const q: A2 = [[a[0] + n[0] * 5, a[1] + n[1] * 5], [bq[0] + n[0] * 5, bq[1] + n[1] * 5], [bq[0] - n[0] * 5, bq[1] - n[1] * 5], [a[0] - n[0] * 5, a[1] - n[1] * 5]]
      registerArea(`g:gate${i}`, `Main Entrance Gate · ${/18\.30/.test(gt.name) ? '18.30 m DP Road' : '12.40 m DP Road'}`, q, -1, 6, G)
    })
    // Ram terrace: pool, sun decks, pergola deck, amphitheatre, gardens; Sai terrace garden
    const ramTer = ram.children.find((c) => c.userData.id === 'RAM_TER'), saiTer = sai?.children.find((c) => c.userData.id === 'SAI_TER')
    if (ramTer) {
      const y = ramTer.position.y, T = D.terrace as unknown as Record<string, unknown>, RT = 'Ram Tower terrace'
      registerArea('t:ram', 'Terrace Garden', SITE.ramInterior as A2, y - 1, y + 6, RT)
      registerArea('t:pool', 'Terrace Pool', rectPoly(frameOf(T.pool as Rect), 0.6, 0.6) as A2, y - 1, y + 6, RT)
      ;(T.decks as Rect[]).forEach((r, i) => registerArea(`t:deck${i}`, i === 3 ? 'Pergola Lounge' : 'Sun Deck', rectPoly(frameOf(r), 0.3, 0.3) as A2, y - 1, y + 6, RT))
      const Am = T.amphi as { a: V2; b: V2; inward: V2 }, iw = Am.inward
      registerArea('t:amphi', 'Terrace Amphitheatre', [Am.a, Am.b, [Am.b[0] + iw[0] * 4.8, Am.b[1] + iw[1] * 4.8], [Am.a[0] + iw[0] * 4.8, Am.a[1] + iw[1] * 4.8]] as A2, y - 1, y + 6, RT)
    }
    if (saiTer) registerArea('t:sai', 'Terrace Garden', SITE.saiInterior as A2, saiTer.position.y - 1, saiTer.position.y + 6, 'Sai Tower terrace')
  }
  return { anchors }
}
