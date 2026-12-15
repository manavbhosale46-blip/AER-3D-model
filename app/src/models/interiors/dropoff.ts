import * as THREE from 'three'
import type { Poly, P2 } from '../../config/site'
import { cap, prism, wallRing, edges, orientedBox } from '../../utils/geometry'
import { Batch, MK, saloon, sofa, coffeeTable, tableLamp, sideTable, plant, armchair, reception, chandelier, art } from './kit'
import A from '../../config/arrival.json'

/** Arrival court and drop off, placed from the CAD GROUND FLOOR PLAN (config/arrival.json, dwg/arrivalgen.py):
 *  the paved court under the podium between the Sai double height entrance lobby (6) and the Ram double height
 *  entrance lobby (7), the DROP OFF LANDSCAPE island in the 7.50 m driveway loop, open on the east to the 9.00 m
 *  CFO driveway from the residential gate. Finishes follow the client's arrival reference render: champagne soffit
 *  with LED lines and twin downlights, black galaxy granite columns with brass reveals and sconces, full height
 *  bronze framed lobby glass, polished nero marble, sculpture (split basalt boulder, gold interior) in tropical
 *  planting, a black saloon at the kerb. Finishes are design intent, not from a specification. */

type V2 = [number, number]
export interface ArrivalOut { lights: { x: number; y: number; z: number; i: number }[]; camera: { pos: [number, number, number]; target: [number, number, number] } }

// ---------------------------------------------------------------- helpers
const arc = (cx: number, cz: number, r: number, a0: number, a1: number, n = 10): V2[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cz + r * Math.sin(a)] as V2 })

const roundRect = (x0: number, z0: number, x1: number, z1: number, r: number): Poly => [
  ...arc(x0 + r, z0 + r, r, Math.PI, 1.5 * Math.PI, 6), ...arc(x1 - r, z0 + r, r, 1.5 * Math.PI, 2 * Math.PI, 6),
  ...arc(x1 - r, z1 - r, r, 0, 0.5 * Math.PI, 6), ...arc(x0 + r, z1 - r, r, 0.5 * Math.PI, Math.PI, 6),
]

/** vertical ribbon along an open polyline */
const ribbon = (pts: V2[], y0: number, h: number) => {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; let u = 0
  pts.forEach((p, i) => {
    if (i) u += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])
    pos.push(p[0], y0, p[1], p[0], y0 + h, p[1]); uv.push(u, 0, u, h)
    if (i) { const b = (i - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3) }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals(); return g
}

const segs = (pts: V2[]) => pts.slice(1).map((b, i) => {
  const a = pts[i]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6
  const tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len
  return { a, b, len, tx, tz, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as V2, ang: -Math.atan2(tz, tx) }
})

/** points every `step` metres along a polyline */
const along = (pts: V2[], step: number) => {
  const out: { p: V2; ang: number }[] = []; let carry = 0
  for (const s of segs(pts)) {
    for (let t = carry; t <= s.len + 1e-6; t += step) out.push({ p: [s.a[0] + s.tx * t, s.a[1] + s.tz * t], ang: s.ang })
    carry = (step - ((s.len - carry) % step)) % step
  }
  return out
}

// deterministic value noise for the boulders
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
const vnoise = (x: number, y: number, z: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi
  const f = (t: number) => t * t * (3 - 2 * t), u = f(xf), v = f(yf), w = f(zf)
  const L = (a: number, b: number, t: number) => a + (b - a) * t
  const c = (i: number, j: number, k: number) => hash(xi + i, yi + j, zi + k)
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w)
}
const fbm = (x: number, y: number, z: number) => vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15

/** rough boulder; with `open` the faces looking along that direction are removed, leaving a split shell */
const boulder = (r: number, seed: number, amp: number, open?: THREE.Vector3, cut = 0.25) => {
  const g = new THREE.IcosahedronGeometry(r, 4)
  const p = g.attributes.position as THREE.BufferAttribute; const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const n = v.clone().normalize()
    const d = 1 + amp * (fbm(n.x * 2.2 + seed, n.y * 2.2 + seed * 0.7, n.z * 2.2 - seed) - 0.5) * 2
    // chiselled planes: quantise a little for faceted, quarried look
    const q = Math.round(d * 14) / 14
    v.copy(n).multiplyScalar(r * (d * 0.6 + q * 0.4)); p.setXYZ(i, v.x, v.y, v.z)
  }
  if (!open) { g.computeVertexNormals(); return g }
  const keep: number[] = []; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2)
    const m = a.clone().add(b).add(c).normalize()
    if (m.dot(open) < cut + 0.12 * (fbm(m.x * 5, m.y * 5, m.z * 5) - 0.5)) for (const q of [a, b, c]) keep.push(q.x, q.y, q.z)
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); o.computeVertexNormals(); g.dispose(); return o
}

/** tropical big leaf plant (alocasia / philodendron feel) with optional anthurium flowers */
const tropical = (b: Batch, s: number, seed: number, flowers = true) => {
  let k = seed * 9973 + 7; const r = () => { k = (k * 16807) % 2147483647; return (k - 1) / 2147483646 }
  const n = 9 + Math.floor(r() * 5)
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + r() * 0.6, tilt = 0.55 + r() * 0.55, L = (0.5 + r() * 0.4) * s, W = L * (0.32 + r() * 0.14)
    const stem = (0.25 + r() * 0.35) * s
    const leaf = new THREE.PlaneGeometry(1, 1, 4, 8); const p = leaf.attributes.position
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j) * 2, v = p.getY(j) + 0.5           // u -1..1 across, v 0..1 along
      const w = Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.04)), 0.75) * W * 0.5
      p.setXYZ(j, u * w, v * L, -0.32 * L * v * v + Math.abs(u) * 0.06 * L)
    }
    leaf.computeVertexNormals(); leaf.rotateX(-tilt); leaf.translate(0, stem, 0); leaf.rotateY(ang)
    b.push(i % 3 === 0 ? 'leafLight' : 'leafTropical', leaf)
    const st = new THREE.CylinderGeometry(0.008 * s, 0.014 * s, stem, 5); st.translate(0, stem / 2, 0); st.rotateZ((r() - 0.5) * 0.3); st.rotateY(ang); b.push('leafTropical', st)
  }
  if (flowers) for (let i = 0; i < 3; i++) {
    const a = r() * 6.28, d = 0.12 * s + r() * 0.15 * s, y = (0.45 + r() * 0.35) * s
    const f = new THREE.SphereGeometry(0.075 * s, 10, 6); f.scale(1, 0.22, 1.35); f.rotateX(-0.9); f.rotateY(a); f.translate(Math.cos(a) * d, y, Math.sin(a) * d); b.push('flowerRed', f)
    const sp = new THREE.CylinderGeometry(0.006 * s, 0.012 * s, 0.09 * s, 6); sp.rotateX(-0.5); sp.rotateY(a); sp.translate(Math.cos(a) * d, y + 0.03 * s, Math.sin(a) * d); b.push('goldPolished', sp)
  }
}

/** low clipped ground cover filling a planter, so no soil shows */
const groundCover = (b: Batch, poly: Poly, y: number, seed: number, step = 0.14) => {
  let k = seed * 7919 + 3; const r = () => { k = (k * 16807) % 2147483647; return (k - 1) / 2147483646 }
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1])
  const inside = (x: number, z: number) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c } return c }
  for (let x = Math.min(...xs) + 0.12; x < Math.max(...xs); x += step) for (let z = Math.min(...zs) + 0.12; z < Math.max(...zs); z += step) {
    const px = x + (r() - 0.5) * step, pz = z + (r() - 0.5) * step; if (!inside(px, pz)) continue
    for (let j = 0; j < 5; j++) {
      const L = 0.16 + r() * 0.14, a = r() * 6.28, t = 0.5 + r() * 0.7
      const g = new THREE.PlaneGeometry(0.05 + r() * 0.04, L, 1, 2); g.translate(0, L / 2, 0); g.rotateX(-t); g.rotateY(a); g.translate(px, y, pz)
      b.push(r() < 0.93 ? 'leafTropical' : 'leafLight', g)
    }
  }
}

// ---------------------------------------------------------------- the arrival court
interface Front { name: string; a: V2; b: V2; poly: Poly; L: number; t: V2; n: V2; P: (s: number, d: number) => V2 }
const front = (name: string, glass: number[][], poly: number[][], toward: V2): Front => {
  const a = glass[0] as V2, b2 = glass[1] as V2, L = Math.hypot(b2[0] - a[0], b2[1] - a[1])
  const t: V2 = [(b2[0] - a[0]) / L, (b2[1] - a[1]) / L]; let n: V2 = [t[1], -t[0]]
  if ((toward[0] - a[0]) * n[0] + (toward[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]]
  return { name, a, b: b2, poly: poly as Poly, L, t, n, P: (s, d) => [a[0] + t[0] * s + n[0] * d, a[1] + t[1] * s + n[1] * d] }
}
const centroid = (p: Poly): V2 => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]
const inPoly = (poly: Poly, x: number, z: number) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c } return c }
const ang = (v: V2) => -Math.atan2(v[1], v[0])

export const COURT = A.court as Poly, ISLAND = A.island as Poly
export const LOBBIES = [A.lobbyRam.poly, A.lobbySai.poly] as Poly[]
const CC = centroid(COURT)
export const FRONTS = [front('RAM', A.lobbyRam.glass, A.lobbyRam.poly, CC), front('SAI', A.lobbySai.glass, A.lobbySai.poly, CC)]

export const buildDropoff = (b: Batch, y0: number, hLobby: number): ArrivalOut => {
  const yS = 7.15                       // court soffit: double height, under the podium 2 slab at +7.40 (CAD first floor plan: no podium 1 slab here)
  const walk = 3.2                      // covered walk in front of each lobby, to the kerb
  const lights: ArrivalOut['lights'] = []
  b.at(0, 0, 0)

  // 1. floor: polished nero marble over the court, granite kerb ring
  b.push('marbleNero', cap(COURT, y0 + 0.012))
  // gentle ramp from the CFO driveway (+0.02) up to the court on the podium plinth (+0.30) along the open edge
  for (const s of segs(A.opening as V2[])) {
    const nx = s.tz, nz = -s.tx, w = 2.6, e = 0.3
    const P = [[s.a[0] - s.tx * e, y0 + 0.012, s.a[1] - s.tz * e], [s.b[0] + s.tx * e, y0 + 0.012, s.b[1] + s.tz * e], [s.b[0] + s.tx * e + nx * w, 0.025, s.b[1] + s.tz * e + nz * w], [s.a[0] - s.tx * e + nx * w, 0.025, s.a[1] - s.tz * e + nz * w]]
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...P[0], ...P[2], ...P[1], ...P[0], ...P[3], ...P[2]], 3)); g.computeVertexNormals()
    if (g.attributes.normal.getY(0) < 0) { const q = g.attributes.position; for (let i = 0; i < q.count; i += 3) { const t = [q.getX(i + 1), q.getY(i + 1), q.getZ(i + 1)]; q.setXYZ(i + 1, q.getX(i + 2), q.getY(i + 2), q.getZ(i + 2)); q.setXYZ(i + 2, t[0], t[1], t[2]) } g.computeVertexNormals() }
    g.setAttribute('uv', new THREE.Float32BufferAttribute([...P[0], ...P[2], ...P[1], ...P[0], ...P[3], ...P[2]].filter((_, i) => i % 3 !== 1), 2))
    b.push('marbleNero', g)
  }

  // 2. soffit: champagne linear panels over the court, fascia and LED along the open east edge
  b.push('canopySoffit', prism(COURT, yS, 0.25))
  for (const s of segs(A.opening as V2[])) {
    const nx = s.tz, nz = -s.tx        // outward (away from the court)
    b.push('canopySoffit', orientedBox(s.mid[0] + nx * 0.05, yS + 0.1 - 0.3, s.mid[1] + nz * 0.05, s.len + 0.2, 0.75, 0.1, s.ang))
    b.push('glowStrip', orientedBox(s.mid[0] - nx * 0.25, yS - 0.01, s.mid[1] - nz * 0.25, s.len, 0.025, 0.06, s.ang))
    b.push('bronze', orientedBox(s.mid[0] + nx * 0.12, yS - 0.18, s.mid[1] + nz * 0.12, s.len + 0.2, 0.06, 0.05, s.ang))
    b.push('glowStrip', orientedBox(s.mid[0] + nx * 0.14, yS - 0.58, s.mid[1] + nz * 0.14, s.len, 0.02, 0.03, s.ang))
  }
  // LED racetrack tracing the island, 2 m outside its kerb, and the twin downlight grid
  { const c = centroid(ISLAND)
    const ring = ISLAND.map(([x, z]) => { const dx = x - c[0], dz = z - c[1], l = Math.hypot(dx, dz) || 1; return [x + (dx / l) * 2.2, z + (dz / l) * 2.2] as V2 })
    for (const s of segs([...ring, ring[0]])) b.push('glowStrip', orientedBox(s.mid[0], yS - 0.01, s.mid[1], s.len + 0.06, 0.025, 0.07, s.ang)) }
  for (let x = -2; x < 28; x += 2.4) for (let z = -40; z < 18; z += 2.4) {
    if (!inPoly(COURT, x, z)) continue
    if (FRONTS.some((f) => { const d = (x - f.a[0]) * f.n[0] + (z - f.a[1]) * f.n[1]; return d < walk + 0.6 })) continue
    for (const d of [-0.11, 0.11]) { b.disc('brass', x + d, yS - 0.002, z, 0.075); b.disc('glowDown', x + d, yS - 0.004, z, 0.05) }
  }

  // 3. the island (DROP OFF LANDSCAPE): lit granite kerb, planting, the sculpture on its plinth
  b.push('graniteBlack', prism(ISLAND, y0, 0.45)); b.push('soil', cap(ISLAND, y0 + 0.455)); groundCover(b, ISLAND, y0 + 0.455, 9, 0.2)
  for (const s of segs([...ISLAND, ISLAND[0]] as V2[])) b.push('glowStrip', orientedBox(s.mid[0] + s.tz * 0.012, y0 + 0.41, s.mid[1] - s.tx * 0.012, s.len, 0.02, 0.02, s.ang))
  const ic = centroid(ISLAND)
  // long axis of the island
  const ax: V2 = (() => { const p = ISLAND[2], q = ISLAND[6]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l] })()
  const sc: V2 = [ic[0] + ax[0] * -3.2, ic[1] + ax[1] * -3.2]     // toward the Ram end, seen on arrival from the east
  b.at(sc[0], 0, sc[1]); b.atAng(sc[0], 0, sc[1], ang(ax) + Math.PI / 2)
  b.rbox('graniteBlack', 0, y0 + 0.45, 0, 2.0, 0.6, 1.5, 0.03)
  for (const [w, d, dx, dz] of [[2.0, 0.02, 0, 0.75], [2.0, 0.02, 0, -0.75], [0.02, 1.5, 1.0, 0], [0.02, 1.5, -1.0, 0]] as number[][]) b.box('glowStrip', dx * 1.01, y0 + 0.47, dz * 1.01, w + 0.02, 0.02, d + 0.02)
  b.at(0, 0, 0)
  const top = y0 + 1.05
  const facing = new THREE.Vector3(0.95, 0.12, 0.1).normalize()       // the split opens east, to the cars coming in
  { const g = boulder(0.62, 1.3, 0.2); g.scale(1.25, 0.62, 1.05); g.translate(sc[0], top + 0.3, sc[1]); b.push('basalt', g) }
  { const g = boulder(0.86, 4.1, 0.24, facing, 0.32); g.scale(1.15, 0.95, 1.25); g.rotateX(-0.1); g.translate(sc[0] + 0.05, top + 1.02, sc[1] + 0.05); b.push('basalt', g) }
  { const g = new THREE.SphereGeometry(0.36, 96, 64); const p = g.attributes.position as THREE.BufferAttribute; const v = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const n = v.clone().normalize(); const th = Math.atan2(n.z, n.x), ph = Math.acos(n.y)
      const ridge = 0.16 * Math.sin(3 * th + 4 * ph) + 0.08 * Math.sin(7 * th - 2 * ph + 1.3)
      v.multiplyScalar(1 + ridge * Math.max(0, n.dot(facing) + 0.2)); p.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals(); g.scale(1.0, 0.9, 1.15); g.translate(sc[0] + 0.18, top + 1.0, sc[1] + 0.06); b.push('goldSmooth', g) }
  { const R = 0.86 * 0.93, c = R * 0.3, g0 = new THREE.SphereGeometry(R, 96, 64).toNonIndexed()
    const p = g0.attributes.position as THREE.BufferAttribute, keep: number[] = []; const a = new THREE.Vector3()
    for (let i = 0; i < p.count; i += 3) {
      const tri = [0, 1, 2].map((k) => a.fromBufferAttribute(p, i + k).clone())
      if (tri.every((v) => v.dot(facing) > c - 0.02)) for (const v of tri) {
        const n = v.clone().normalize(); v.multiplyScalar(1 + 0.05 * Math.sin(n.x * 9 + n.y * 7) * Math.cos(n.z * 8))
        const d = v.dot(facing) - c; v.addScaledVector(facing, -2 * d * 0.85); keep.push(v.x, v.y, v.z)
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); g.computeVertexNormals()
    g.scale(1.15, 0.95, 1.25); g.rotateX(-0.1); g.translate(sc[0] + 0.05, top + 1.02, sc[1] + 0.05); b.push('goldLining', g); g0.dispose() }
  lights.push({ x: sc[0] + 2.2, y: yS - 0.5, z: sc[1], i: 1.4 })
  // tropical planting along the island, denser round the sculpture
  { let k = 0
    for (let s = -9; s <= 9; s += 0.9) for (const w of [-1.6, -0.6, 0.6, 1.6]) {
      const p: V2 = [ic[0] + ax[0] * s - ax[1] * w + Math.sin(k * 7.1) * 0.25, ic[1] + ax[1] * s + ax[0] * w + Math.cos(k * 5.3) * 0.25]; k++
      if (!inPoly(ISLAND, p[0], p[1]) || Math.hypot(p[0] - sc[0], p[1] - sc[1]) < 1.9) continue
      const near = Math.hypot(p[0] - sc[0], p[1] - sc[1]) < 3.4
      const d = ISLAND.reduce((m, q, i) => { const r2 = ISLAND[(i + 1) % ISLAND.length]; const L = Math.hypot(r2[0] - q[0], r2[1] - q[1]); const u = Math.max(0, Math.min(1, ((p[0] - q[0]) * (r2[0] - q[0]) + (p[1] - q[1]) * (r2[1] - q[1])) / (L * L))); return Math.min(m, Math.hypot(p[0] - q[0] - u * (r2[0] - q[0]), p[1] - q[1] - u * (r2[1] - q[1]))) }, 9)
      if (d < 0.35) continue
      b.at(p[0], y0 + 0.455, p[1]); tropical(b, near ? 0.45 + (k % 3) * 0.08 : 0.6 + (k % 4) * 0.14 + Math.min(0.5, d * 0.25), 30 + k, k % 3 === 0)
    }
    b.at(0, 0, 0) }

  // 4. each lobby front: covered walk, kerb, granite columns, full height bronze framed glass, doors
  for (const f of FRONTS) {
    const walkP: Poly = [f.P(0, 0), f.P(f.L, 0), f.P(f.L, walk), f.P(0, walk)]
    b.at(0, 0, 0)
    b.push('marbleFloor', prism(walkP, y0, 0.16))
    { const k = f.P(f.L / 2, walk + 0.01); b.push('glowStrip', orientedBox(k[0], y0 + 0.12, k[1], f.L, 0.02, 0.02, ang(f.t))) }
    b.push('graniteBlack', orientedBox(f.P(f.L / 2, walk - 0.1)[0], y0 + 0.08, f.P(f.L / 2, walk - 0.1)[1], f.L, 0.17, 0.22, ang(f.t)))
    // glass to the soffit, bronze mullions every 1.25 m, transom and head with an LED line
    // the entrance doors stand open (sliding leaves parked behind the fixed glass): a 2.6 m clear opening to walk through
    const D0 = f.L / 2 - 1.3, D1 = f.L / 2 + 1.3
    b.push('glassLobby', ribbon([f.a, f.P(D0, 0)], y0 + 0.16, yS - y0 - 0.16))
    b.push('glassLobby', ribbon([f.P(D1, 0), f.b], y0 + 0.16, yS - y0 - 0.16))
    { const hd = 2.85 + 0.16; const q = f.P(f.L / 2, 0); b.push('glassLobby', orientedBox(q[0], y0 + hd + (yS - y0 - hd) / 2, q[1], 2.6, yS - y0 - hd, 0.02, ang(f.t))) }
    for (const sd of [-1, 1]) {
      const c = f.P(f.L / 2 + sd * (1.3 + 0.62), -0.12)
      b.push('glassLobby', orientedBox(c[0], y0 + 0.16 + 1.4, c[1], 1.24, 2.8, 0.02, ang(f.t)))
      for (const e of [-0.62, 0.62]) { const q = [c[0] + f.t[0] * e, c[1] + f.t[1] * e]; b.push('bronze', orientedBox(q[0], y0 + 0.16 + 1.4, q[1], 0.05, 2.86, 0.04, ang(f.t))) }
      for (const yy of [y0 + 0.17, y0 + 0.16 + 2.78]) b.push('bronze', orientedBox(c[0], yy, c[1], 1.3, 0.08, 0.04, ang(f.t)))
      const h = f.P(f.L / 2 + sd * (1.3 + 0.12), -0.2); b.cyl('brass', h[0], y0 + 0.9, h[1], 0.018, 1.4, 10)
    }
    for (let s = 0; s <= f.L + 1e-3; s += f.L / Math.round(f.L / 1.25)) { if (s > D0 - 0.1 && s < D1 + 0.1) continue; const p = f.P(s, 0); b.push('bronzeDark', orientedBox(p[0], (y0 + yS) / 2 + 0.08, p[1], 0.07, yS - y0 - 0.16, 0.16, ang(f.t))) }
    for (const yy of [3.05, yS - 0.06]) { const p = f.P(f.L / 2, 0); b.push('bronze', orientedBox(p[0], yy, p[1], f.L, 0.08, 0.14, ang(f.t))) }
    for (const [s0, s1] of [[0, D0], [D1, f.L]]) { const p = f.P((s0 + s1) / 2, 0); b.push('bronze', orientedBox(p[0], y0 + 0.2, p[1], s1 - s0, 0.08, 0.14, ang(f.t))) }
    { const p = f.P(f.L / 2, 0.15); b.push('glowStrip', orientedBox(p[0], yS - 0.03, p[1], f.L, 0.025, 0.05, ang(f.t))) }
    // doors at the middle: bronze portal, brass pulls
    { const p = f.P(f.L / 2, 0.02); b.at(p[0], y0 + 0.16, p[1], f.n[0], f.n[1])
      b.box('bronze', -1.35, 0, 0, 0.12, 2.9, 0.18); b.box('bronze', 1.35, 0, 0, 0.12, 2.9, 0.18); b.box('bronze', 0, 2.85, 0, 2.8, 0.14, 0.2)
      b.box('brass', 0, -0.005, 0, 2.6, 0.012, 0.16)   // floor track of the open sliding doors
      b.at(0, 0, 0) }
    // columns at the kerb, black galaxy granite with brass reveals and twin sconces facing the walk
    const nc = 4
    for (let i = 0; i < nc; i++) {
      const p = f.P((f.L * (i + 0.5)) / nc, walk + 0.55)
      b.atAng(p[0], 0, p[1], ang(f.t))
      b.rbox('graniteBlack', 0, y0, 0, 1.08, yS - y0, 0.82, 0.3)
      b.rslab('brass', 0, y0, 0, 1.12, 0.05, 0.86, 0.31)
      for (let y = y0 + 0.75; y < yS - 0.3; y += 0.62) b.rslab('brass', 0, y, 0, 1.095, 0.012, 0.835, 0.305)
      b.at(0, 0, 0)
      const q = f.P((f.L * (i + 0.5)) / nc, walk + 0.55 - 0.45)
      for (const yy of [2.32, 1.92]) { const tg = new THREE.TorusGeometry(0.15, 0.014, 10, 40); tg.scale(1, 1.35, 1); tg.rotateY(ang(f.t)); tg.translate(q[0] - f.n[0] * 0.04, y0 + yy, q[1] - f.n[1] * 0.04); b.push('brass', tg) }
      b.cyl('glowSconce', q[0] - f.n[0] * 0.04, y0 + 1.7, q[1] - f.n[1] * 0.04, 0.022, 0.84, 10)
      lights.push({ x: q[0] - f.n[0] * 0.6, y: y0 + 2.1, z: q[1] - f.n[1] * 0.6, i: 0.6 })
    }
    // twin downlights over the walk
    for (let s = 1.2; s < f.L; s += 2.4) { const p = f.P(s, 1.6); for (const d of [-0.11, 0.11]) { b.disc('brass', p[0] + f.t[0] * d, yS - 0.002, p[1] + f.t[1] * d, 0.075); b.disc('glowDown', p[0] + f.t[0] * d, yS - 0.004, p[1] + f.t[1] * d, 0.05) } }
    for (let s = 4; s < f.L; s += 7) { const p = f.P(s, 1.8); lights.push({ x: p[0], y: yS - 0.6, z: p[1], i: 1.2 }) }

    // 5. the lobby behind the glass, to the client's lobby reference: champagne bronze fluted feature wall behind a
    //    curved polished bronze reception desk, white marble walls, cove lit tray ceiling, patterned marble floor with
    //    dark pill inlays, curved boucle sofas, round dark marble tables on bronze drums, olive velvet lounge chairs
    lobbyInterior(b, f, y0, hLobby, yS, lights)
  }

  // 6. the saloon at the Ram lobby kerb, heading for the exit, tail to the arrival camera
  { const f = FRONTS[0]; const p = f.P(f.L * 0.22, walk + 1.75); b.at(p[0], y0 + 0.012, p[1], -f.t[0], -f.t[1]); saloon(b); b.at(0, 0, 0) }

  // camera: in the driveway loop south of the island, looking along the Ram lobby front
  const f = FRONTS[0]
  const pos = f.P(f.L * 0.6, 7.4), tgt = f.P(f.L * 0.05, 4.2)
  return { lights, camera: { pos: [pos[0], 1.55, pos[1]], target: [tgt[0], 1.9, tgt[1]] } }
}

// ---------------------------------------------------------------- entrance lobby interior
/** archway (s range along the glass) in each lobby's back wall through to the lift lobby of its core */
const LIFT_DOOR: Record<string, [number, number]> = { RAM: [11.4, 13.7], SAI: [9.2, 11.6] }
const lobbyInterior = (b: Batch, f: Front, y0: number, H: number, yS: number, lights: ArrivalOut['lights']) => {
  const poly = f.poly, D = Math.hypot(poly[3][0] - poly[0][0], poly[3][1] - poly[0][1]), L = f.L
  const yC = H - 0.85, yT = H - 0.3                              // ceiling band and raised tray
  const face = Math.atan2(f.n[0], f.n[1])                        // local +Z toward the glass
  const loc = (s: number, d: number, y = 0) => { const p = f.P(s, d); b.atAng(p[0], y, p[1], face) }
  const toW = (pts: V2[]) => pts.map(([s, d]) => f.P(s, d)) as Poly
  b.at(0, 0, 0)
  // floor: pale marble with rows of dark pill inlays, staggered
  b.push('marbleFloor', cap(poly, y0 + 0.013))
  for (let d = -0.8, row = 0; d > -D + 0.5; d -= 0.5, row++) for (let s = 0.7 + (row % 2) * 0.6; s < L - 0.7; s += 1.2) {
    const pts = toW(roundRect(s - 0.45, d - 0.11, s + 0.45, d + 0.11, 0.105))
    if (pts.every((p) => inPoly(poly, p[0], p[1]))) b.push('marbleInlay', cap(pts, y0 + 0.016))
  }
  // walls: white marble sides and back, glass line above the soffit clad
  const wallSeg = (a: V2, c2: V2, ya: number, yb: number, k: MK = 'marble', th = 0.14) => { const l = Math.hypot(c2[0] - a[0], c2[1] - a[1]); if (l < 0.02) return
    b.push(k, orientedBox((a[0] + c2[0]) / 2, ya + (yb - ya) / 2, (a[1] + c2[1]) / 2, l, yb - ya, th, -Math.atan2(c2[1] - a[1], c2[0] - a[0]))) }
  // the back wall opens into the lift lobby of the core (archway at s = door[0]..door[1])
  const door = LIFT_DOOR[f.name] as [number, number], yDoor = y0 + 3.0
  const sOf = (q: number[]) => (q[0] - f.a[0]) * f.t[0] + (q[1] - f.a[1]) * f.t[1]
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i] as V2, c2 = poly[(i + 1) % poly.length] as V2
    if (i !== 2) { wallSeg(a, c2, y0, yT); continue }
    const sa = sOf(a), sc = sOf(c2), at = (s: number): V2 => { const u = (s - sa) / (sc - sa); return [a[0] + (c2[0] - a[0]) * u, a[1] + (c2[1] - a[1]) * u] }
    const lo = Math.min(sa, sc), hi = Math.max(sa, sc)
    // Ram: an open archway into the core lift lobby. Sai: the CAD lift shaft lies right behind the wall, so its lift
    // opens straight off the lobby (landing doors in the portal)
    const open = f.name === 'RAM'
    if (open) { wallSeg(at(lo), at(door[0]), y0, yT); wallSeg(at(door[1]), at(hi), y0, yT); wallSeg(at(door[0]), at(door[1]), yDoor, yT) }
    else {
      wallSeg(a, c2, y0, yT)
      const m = at((door[0] + door[1]) / 2); b.atAng(m[0], y0, m[1], face)
      b.box('liftPanel', -0.3, 0.01, 0.1, 0.6, 2.3, 0.04); b.box('liftPanel', 0.3, 0.01, 0.1, 0.6, 2.3, 0.04)
      b.box('blackMetal', 0, 0.01, 0.12, 0.012, 2.3, 0.02); b.box('glowStrip', 0.85, 1.15, 0.12, 0.05, 0.12, 0.01)
      b.at(0, 0, 0)
    }
    // bronze portal with an LED head, the way to the lifts
    { const m = at((door[0] + door[1]) / 2), w = door[1] - door[0]; b.atAng(m[0], y0, m[1], face)
      for (const sx of [-1, 1]) b.box('deskBronze', sx * (w / 2 + 0.09), 0, 0, 0.18, 3.0, 0.34)
      b.box('deskBronze', 0, 3.0, 0, w + 0.36, 0.22, 0.34); b.box('glowStrip', 0, 2.96, 0.18, w, 0.03, 0.03); b.box('marbleInlay', 0, 0.003, 0, w, 0.012, 0.34)
      b.at(0, 0, 0) }
  }
  { const a = poly[0] as V2, c2 = poly[1] as V2, l = Math.hypot(c2[0] - a[0], c2[1] - a[1])
    b.push('marble', orientedBox((a[0] + c2[0]) / 2 - f.n[0] * 0.1, (yS + yT) / 2, (a[1] + c2[1]) / 2 - f.n[1] * 0.1, l, yT - yS, 0.12, -Math.atan2(c2[1] - a[1], c2[0] - a[0]))) }
  // the feature wall sits on the longer stretch of back wall beside the lift archway
  const segA = door[0], segB = L - door[1], FC = segA >= segB ? segA / 2 : door[1] + segB / 2, WL = Math.min(12.8, Math.max(segA, segB) - 2.6)
  // marble pilasters framing the feature wall
  for (const s of [FC - WL / 2, FC + WL / 2]) { loc(s, -D + 0.32); b.box('marble', 0, y0, 0, 1.3, yC - y0, 0.5); b.box('marbleInlay', 0.66, y0, 0, 0.03, yC - y0, 0.52) }
  // feature wall: folded champagne bronze panels in three tiers with polished bronze rods between them
  { const wL = WL, n = Math.round(wL / 1.16), pw = wL / n, tiers = 3, th = (yC - 0.2 - y0) / tiers
    for (let i = 0; i < n; i++) {
      const s = FC - wL / 2 + pw * (i + 0.5)
      for (let k = 0; k < tiers; k++) {
        const yy = y0 + 0.1 + th * k
        loc(s, -D + 0.12, yy)
        for (const sx of [-1, 1]) { const g = new THREE.BoxGeometry(pw / 2 + 0.02, th - 0.04, 0.035); g.rotateY(sx * 0.32); g.translate(sx * pw / 4, th / 2, 0.06 + (k % 2 ? 0.02 : 0)); b.push('champagneMetal', g) }
      }
      loc(s - pw / 2, -D + 0.12); b.cyl('deskBronze', 0, y0, 0.12, 0.035, yC - 0.2 - y0, 12)
    }
    loc(FC, -D + 0.1); b.box('glowStrip', 0, yC - 0.12, 0.05, wL, 0.025, 0.04); b.box('glowStrip', 0, y0 + 0.02, 0.12, wL, 0.02, 0.04)
    for (let i = 0; i <= 4; i++) { const p = f.P(FC - wL / 2 + (wL * i) / 4, -D + 1.1); lights.push({ x: p[0], y: yC - 0.4, z: p[1], i: 0.55 }) } }
  // curved polished bronze reception desk with grooves and a dark stone top
  { const cap2 = (w: number, d: number) => { const r = d / 2; const sh = new THREE.Shape(); sh.absarc(-w / 2 + r, 0, r, Math.PI / 2, 1.5 * Math.PI, false); sh.absarc(w / 2 - r, 0, r, 1.5 * Math.PI, Math.PI / 2 + 2 * Math.PI, false); return sh }
    const slab = (w: number, d: number, y: number, h: number, k: MK) => { const g = new THREE.ExtrudeGeometry(cap2(w, d), { depth: h, bevelEnabled: false, curveSegments: 24 }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); b.push(k, g) }
    loc(FC, -D + 2.4)
    slab(Math.min(5.6, WL - 1), 1.0, y0, 1.1, 'deskBronze')
    for (const yy of [0.32, 0.56, 0.8]) slab(5.63, 1.03, y0 + yy, 0.025, 'bronzeDark')
    slab(5.7, 1.08, y0 + 1.1, 0.04, 'marbleInlay')
    b.box('blackMetal', 0.4, y0 + 1.14, -0.25, 0.55, 0.36, 0.03)
    // brass mushroom lamp and a brass vase with white flowers on the counter
    b.cyl('deskBronze', 2.2, y0 + 1.14, 0, 0.012, 0.3, 8); { const g = new THREE.SphereGeometry(0.17, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.translate(2.2, y0 + 1.44, 0); b.push('deskBronze', g) }
    b.sphere('deskBronze', -2.0, y0 + 1.32, 0, 0.2, 1, 0.9, 1, 3)
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.12 + (i % 3) * 0.06; b.sphere(i % 4 ? 'leafLight' : 'linen', -2.0 + Math.cos(a) * r, y0 + 1.62 + (i % 5) * 0.06, Math.sin(a) * r, 0.07 + (i % 2) * 0.03, 1, 0.8, 1, 1) }
    b.at(0, 0, 0)
    lights.push({ x: f.P(FC, -D + 3.4)[0], y: y0 + 3.0, z: f.P(FC, -D + 3.4)[1], i: 1.0 }) }
  // tray ceiling: band at yC with a rounded opening to the raised tray, LED cove, downlights
  { const tr = roundRect(1.9, -D + 1.9, L - 1.9, -1.9, 1.6)
    const outer = new THREE.Shape(); toW([[0, 0], [L, 0], [L, -D], [0, -D]]).forEach(([x, z], i) => (i ? outer.lineTo(x, z) : outer.moveTo(x, z)))
    const hole = new THREE.Path(); toW(tr).forEach(([x, z], i) => (i ? hole.lineTo(x, z) : hole.moveTo(x, z))); hole.closePath(); outer.holes.push(hole)
    const band = new THREE.ShapeGeometry(outer); band.rotateX(Math.PI / 2); band.translate(0, yC, 0); band.computeVertexNormals()
    if (band.attributes.normal.getY(0) > 0) { const ix = band.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t) } band.computeVertexNormals() }
    b.push('ceilingWarm', band)
    const trW = toW([...tr, tr[0]])
    b.push('ceilingWarm', ribbon(trW, yC, yT - yC))
    b.push('glowStrip', ribbon(toW([...roundRect(2.0, -D + 2.0, L - 2.0, -2.0, 1.5), roundRect(2.0, -D + 2.0, L - 2.0, -2.0, 1.5)[0]]), yT - 0.16, 0.05))
    const top = cap(toW(tr), yT); { const ix = top.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, t) } const nn = top.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setY(i, -1) }
    b.push('ceilingWarm', top)
    for (let s = 3.2; s < L - 3; s += 2.6) for (const d of [-3.0, -D + 3.0]) { const p = f.P(s, d); b.disc('brass', p[0], yT - 0.003, p[1], 0.08); b.disc('glowDown', p[0], yT - 0.006, p[1], 0.055) }
    for (let s = 0.9; s < L; s += 2.2) for (const d of [-0.9, -D + 0.9]) { const p = f.P(s, d); b.disc('glowDown', p[0], yC - 0.004, p[1], 0.05) }
    b.at(0, 0, 0) }
  // two lounges: curved boucle sofa round a dark marble table on a bronze drum, two olive velvet chairs, rug
  const sector = (r0: number, r1: number, a0: number, a1: number) => { const sh = new THREE.Shape(), N = 28
    for (let i = 0; i <= N; i++) { const a = a0 + ((a1 - a0) * i) / N; const x = Math.sin(a) * r1, z = Math.cos(a) * r1; i ? sh.lineTo(x, -z) : sh.moveTo(x, -z) }
    for (let i = N; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / N; sh.lineTo(Math.sin(a) * r0, -Math.cos(a) * r0) }
    return sh }
  const ext = (sh: THREE.Shape, y: number, h: number, k: MK, bev = 0.05) => { const g = new THREE.ExtrudeGeometry(sh, { depth: h - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 28 }); g.rotateX(-Math.PI / 2); g.translate(0, y + bev, 0); b.push(k, g) }
  for (const [s, side] of [[L * 0.24, 1], [L * 0.76, -1]] as [number, number][]) {
    loc(s, -4.6, y0)
    b.plane('rug', 0, 0.006, 0, 4.8, 4.0)
    ext(sector(1.05, 1.8, -1.0, 1.0), 0, 0.44, 'boucle', 0.08)
    ext(sector(1.55, 1.85, -1.02, 1.02), 0.4, 0.4, 'boucle', 0.1)
    for (const a of [-0.55, 0.0, 0.55]) { const g = new THREE.BoxGeometry(0.5, 0.42, 0.14); g.rotateX(-0.15); g.rotateY(a + Math.PI); g.translate(Math.sin(a) * 1.42, 0.66, Math.cos(a) * 1.42); b.push(a ? 'velvetGreen' : 'boucle', g) }
    b.cyl('deskBronze', 0, 0, 0, 0.36, 0.38, 40); b.cyl('marbleInlay', 0, 0.38, 0, 0.62, 0.045, 48)
    b.cyl('deskBronze', 0.15, 0.425, 0.05, 0.07, 0.16, 20); for (let i = 0; i < 9; i++) b.sphere('linen', 0.15 + Math.cos(i * 2.4) * 0.08, 0.62 + (i % 3) * 0.03, 0.05 + Math.sin(i * 2.4) * 0.08, 0.06, 1, 0.85, 1, 1)
    b.box('linen', -0.22, 0.425, -0.12, 0.32, 0.06, 0.24)
    for (const dx of [-0.95, 0.95]) {
      const cx = dx * side + 0.2, cz = -1.75
      b.cyl('velvetGreen', cx, 0.05, cz, 0.46, 0.38, 32, 0.44); b.cyl('deskBronze', cx, 0, cz, 0.4, 0.06, 32)
      const bk = new THREE.TorusGeometry(0.42, 0.13, 12, 28, Math.PI * 1.1); bk.rotateX(Math.PI / 2); bk.rotateY(-Math.PI * 0.05); bk.scale(1, 2.0, 1); bk.translate(cx, 0.62, cz); b.push('velvetGreen', bk)
    }
  }
  // hammered bronze planters with olive trees either side of the feature wall
  for (const s of [FC - WL / 2 - 1.2, FC + WL / 2 + 1.2].filter((q) => q > 0.8 && q < L - 0.8 && (q < door[0] - 0.8 || q > door[1] + 0.8))) {
    loc(s, -D + 1.0, y0)
    b.cyl('deskBronze', 0, 0, 0, 0.36, 0.95, 28, 0.5)
    b.cyl('soil', 0, 0.9, 0, 0.47, 0.04, 20)
    b.cyl('woodDark', 0, 0.9, 0, 0.05, 1.5, 8, 0.03)
    for (let i = 0; i < 160; i++) { const a = i * 2.39996, r = 0.12 + 0.6 * Math.sqrt((i % 40) / 40), yy = 1.9 + (i % 7) * 0.17 + Math.sin(i) * 0.1; const g = new THREE.SphereGeometry(0.075, 5, 3); g.scale(1, 0.25, 2.2); g.rotateY(a * 3.1); g.translate(Math.cos(a) * r, yy, Math.sin(a) * r); b.push(i % 3 ? 'leafLight' : 'leafTropical', g) }
    for (const a of [0.4, 2.5, 4.4]) { const g = new THREE.CylinderGeometry(0.012, 0.025, 0.8, 5); g.rotateZ(0.6); g.rotateY(a); g.translate(Math.cos(a) * 0.2, 2.1, Math.sin(a) * 0.2); b.push('woodDark', g) }
  }
  b.at(0, 0, 0)
  { const p = f.P(L / 2, -D / 2); lights.push({ x: p[0], y: yC - 0.5, z: p[1], i: 1.3 }, { x: f.P(L * 0.24, -4.6)[0], y: 3.4, z: f.P(L * 0.24, -4.6)[1], i: 0.9 }, { x: f.P(L * 0.76, -4.6)[0], y: 3.4, z: f.P(L * 0.76, -4.6)[1], i: 0.9 }) }
}
