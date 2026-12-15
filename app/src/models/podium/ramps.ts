import * as THREE from 'three'
import ARR from '../../config/arrival.json'
import type { Poly } from '../../config/site'
import { Batch } from '../interiors/kit'

/** The two vehicle ramps of the CAD ground floor ("RAMP", "UP TO PODIUM"), from the ground floor drive (+0.30)
 *  up to podium 1 (+4.80), swept along the CAD centre lines at the CAD widths. Finish to the client's ramp
 *  reference: warm plaster walls with vertical LED lines and LED chevrons pointing up the ramp, a champagne
 *  soffit with transverse linear lights, polished concrete with white edge lines and arrows, step lights. */

type V2 = [number, number]

interface Sample { p: V2; t: V2; n: V2; s: number }
const sample = (path: V2[], step = 0.5): { S: Sample[]; L: number } => {
  const seg = path.slice(1).map((b, i) => { const a = path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, l, t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as V2 } })
  const L = seg.reduce((s, q) => s + q.l, 0), S: Sample[] = []
  let acc = 0
  seg.forEach((q, k) => {
    const n0 = Math.ceil(q.l / step)
    for (let i = k ? 1 : 0; i <= n0; i++) {
      const u = (i / n0) * q.l, p: V2 = [q.a[0] + q.t[0] * u, q.a[1] + q.t[1] * u]
      let t = q.t
      if (i === n0 && k < seg.length - 1) { const t2 = seg[k + 1].t; const m: V2 = [t[0] + t2[0], t[1] + t2[1]]; const ml = Math.hypot(m[0], m[1]); t = [m[0] / ml, m[1] / ml] }
      // mitre: scale the half width so the walls stay parallel to both segments
      let n: V2 = [-t[1], t[0]]
      if (i === n0 && k < seg.length - 1) { const c = n[0] * -q.t[1] + n[1] * q.t[0]; n = [n[0] / c, n[1] / c] }
      S.push({ p, t, n, s: acc + u })
    }
    acc += q.l
  })
  return { S, L }
}
/** finished floor of the ground drive and podiums 1 to 5 (CAD: P1 FL +4.50, then 2.90 each, P5 FL +16.10; 0.30 slab) */
export const FLOOR_TOP = [0.3, 4.8, 7.7, 10.6, 13.5, 16.4]
export const NFLIGHT = FLOOR_TOP.length - 1
const DECK = 0.35
/** deck level of flight k (floor k to floor k + 1) at distance s along a ramp of length L: eased at both landings */
export const flightY = (k: number, s: number, L: number) => {
  const u = Math.max(0, Math.min(1, s / L)); return FLOOR_TOP[k] + (FLOOR_TOP[k + 1] - FLOOR_TOP[k]) * (u - Math.sin(2 * Math.PI * u) / (2 * Math.PI) * 0.6)
}
/** where the last flight rises out of podium 5's slab (headroom 2.3 m under it): the podium 5 opening starts here */
export const p5Cut = (L: number) => { let s = 0; while (s < L && flightY(NFLIGHT - 1, s, L) < FLOOR_TOP[NFLIGHT] - 0.3 - 2.3) s += 0.25; return s }
/** strip between two offset curves; f gives the (x, y, z) of each side */
const strip = (S: Sample[], L: number, f: (q: Sample, side: number) => [number, number, number]) => {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  S.forEach((q, i) => {
    const a = f(q, 0), b = f(q, 1); pos.push(...a, ...b); uv.push(q.s, 0, q.s, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
    if (i) { const o = (i - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
  })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
  g.computeVertexNormals(); return g
}
const faceUp = (g: THREE.BufferGeometry, up: boolean) => { const n = g.attributes.normal; let sy = 0; for (let i = 0; i < n.count; i++) sy += n.getY(i); if ((sy > 0) !== up) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a) } g.computeVertexNormals() } return g }
const faceIn = (g: THREE.BufferGeometry, inward: V2, at: V2) => { const n = g.attributes.normal, p = g.attributes.position; let d = 0; for (let i = 0; i < n.count; i++) d += n.getX(i) * (at[0] - p.getX(i)) + n.getZ(i) * (at[1] - p.getZ(i)); void inward; if (d < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a) } g.computeVertexNormals() } return g }

export const RAMPS = ARR.ramps.map((r) => ({ ...r, ...sample(r.path as V2[]) }))
/** plan outline of each ramp (for the podium 1 slab openings and to keep cars off the ramps) */
export const rampOutline = (k: number, inset = 0, s0 = -1): Poly => {
  const r = RAMPS[k], h = r.width / 2 - inset, S = r.S.filter((q) => q.s >= s0)
  return [...S.map((q) => [q.p[0] + q.n[0] * h, q.p[1] + q.n[1] * h] as V2), ...S.slice().reverse().map((q) => [q.p[0] - q.n[0] * h, q.p[1] - q.n[1] * h] as V2)]
}

/** Flight k of both ramps (floor k up to floor k + 1), in the coordinates of a level group whose floor sits at yOff.
 *  The flights stack 2.90 m apart on the CAD plan positions, so each flight's underside is the soffit of the one below;
 *  side walls run from deck to deck. Flight 0 starts at the ground drive; the last arrives on podium 5, where the walls
 *  stand on as 1.1 m parapets round the slab opening. */
export const buildFlight = (b: Batch, k: number, yOff = 0) => {
  b.at(0, 0, 0)
  const lights: { x: number; y: number; z: number; i: number }[] = []
  const last = k === NFLIGHT - 1
  RAMPS.forEach((r) => {
    const { S, L } = r, h = r.width / 2
    const y = (q: Sample) => flightY(k, q.s, L) - yOff
    const ceil = (q: Sample) => last ? y(q) + 9 : flightY(k + 1, q.s, L) - yOff - DECK
    const P = (q: Sample, o: number): [number, number] => [q.p[0] + q.n[0] * o, q.p[1] + q.n[1] * o]
    const ang = (q: Sample) => Math.atan2(q.t[0], q.t[1])
    // deck (polished concrete) and its underside: the lit soffit of the flight below
    b.push('epoxy', faceUp(strip(S, L, (q, sd) => { const p = P(q, sd ? h + 0.1 : -h - 0.1); return [p[0], y(q) + 0.01, p[1]] }), true))
    b.push(k ? 'canopySoffit' : 'stoneDark', faceUp(strip(S, L, (q, sd) => { const p = P(q, sd ? h + 0.1 : -h - 0.1); return [p[0], k ? y(q) - DECK : Math.max(0.02, y(q) - DECK), p[1]] }), false))
    const top = (q: Sample) => last ? Math.max(y(q) + 1.1, FLOOR_TOP[NFLIGHT] - yOff + 1.1) : ceil(q)
    for (const sd of [-1, 1]) {
      const g = strip(S, L, (q, up) => { const p = P(q, sd * (h + 0.1)); return [p[0], up ? top(q) : (k ? y(q) - DECK : 0.02), p[1]] })
      b.push('rampWall', faceIn(g, [0, 0], r.S[Math.floor(S.length / 2)].p))
    }
    if (last) {
      for (const q of S) for (const sd of [-1, 1]) { const p = P(q, sd * (h + 0.1)); b.atAng(p[0], top(q), p[1], ang(q)); b.box('bronze', 0, 0, 0, 0.32, 0.06, 0.52) }
      // parapet across the podium 5 opening where the flight dives under the slab
      const c = S.reduce((m, q) => Math.abs(q.s - p5Cut(L)) < Math.abs(m.s - p5Cut(L)) ? q : m, S[0]); const p = P(c, 0)
      b.atAng(p[0], FLOOR_TOP[NFLIGHT] - yOff, p[1], ang(c)); b.box('rampWall', 0, 0, 0, r.width + 0.4, 1.1, 0.2); b.box('bronze', 0, 1.1, 0, r.width + 0.5, 0.06, 0.32)
    }
    b.at(0, 0, 0)
    for (const q of S) {
      const i = Math.round(q.s / 0.5)
      // white edge lines and the centre line between the up lane (left, India keeps left) and the down lane
      for (const o of [h - 0.35, -h + 0.35]) { const p = P(q, o); b.atAng(p[0], y(q) + 0.012, p[1], ang(q)); b.box('parkLine', 0, 0, 0, 0.12, 0.01, 0.58) }
      if (i % 3 === 0) { const p = P(q, 0); b.atAng(p[0], y(q) + 0.012, p[1], ang(q)); b.box('parkLine', 0, 0, 0, 0.1, 0.01, 0.9) }
      if (!last && i % 6 === 0) { const p = P(q, 0); b.atAng(p[0], ceil(q) - 0.03, p[1], ang(q)); b.box('glowStrip', 0, 0, 0, r.width - 1.4, 0.025, 0.06) }
      if (i % 10 === 5) for (const sd of [-1, 1]) { const p = P(q, sd * (h + 0.04)); b.atAng(p[0], y(q) + 0.35, p[1], ang(q)); b.box('glowStrip', 0, 0, 0, 0.04, 0.08, 0.26) }
      // up lane wall (the -n side is on the left going up): vertical LED lines every 3 m and chevrons between them, pointing up the ramp
      const wt = Math.min(ceil(q), y(q) + 2.6, top(q) - 0.08)
      if (i % 6 === 0) { const p = P(q, -h - 0.04); b.atAng(p[0], y(q), p[1], ang(q)); b.box('glowStrip', 0, 0, 0, 0.04, wt - y(q), 0.035) }
      if (i % 6 === 3 && wt - y(q) > 1.8) {
        const p = P(q, -h - 0.04); b.atAng(p[0], y(q) + 1.35, p[1], ang(q))
        for (const dz of [0, 0.32]) for (const sy of [-1, 1]) { const g = new THREE.BoxGeometry(0.035, 0.035, 0.62); g.rotateX(sy * 0.75); g.translate(0, sy * 0.21, dz - 0.21); b.push('glowStrip', g) }
      }
      // arrows: up in the left lane, down in the right lane
      if (i % 20 === 10 && q.s > 4 && q.s < L - 4) for (const [o, dir] of [[-h / 2, 1], [h / 2, -1]] as const) {
        const p = P(q, o); b.atAng(p[0], y(q) + 0.013, p[1], ang(q) + (dir < 0 ? Math.PI : 0))
        b.box('parkLine', 0, 0, -0.5, 0.18, 0.01, 1.4)
        for (const sx of [-1, 1]) { const g = new THREE.BoxGeometry(0.18, 0.01, 0.75); g.rotateY(sx * 0.62); g.translate(sx * 0.22, 0.005, 0.28); b.push('parkLine', g) }
      }
      if (i % 16 === 8) { const p = P(q, 0); lights.push({ x: p[0], y: Math.min(ceil(q), y(q) + 3) - 0.5, z: p[1], i: 0.8 }) }
    }
    b.at(0, 0, 0)
  })
  return lights
}
/** ground floor flight (kept for callers of the old name) */
export const buildRamps = (b: Batch) => buildFlight(b, 0, 0)
