import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import { mesh, cap } from '../../utils/geometry'

/** Mangrove belt west and north west of the site, as the dense dark vegetation on the site analysis map (PDF p5)
 *  and the views the brief asks for from the west flats. Illustrative extent and form (register A26):
 *  a canopy height field with tidal creeks, not a survey. */

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const fbm = (x: number, y: number, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f); f *= 2.03; a *= 0.5 } return s }

/** east edge of the mangroves (x, metres) as a function of z: about 120 m west of the plot, wavy */
export const mangroveEdge = (z: number) => -125 - 30 * Math.sin(z / 85) - 18 * fbm(z / 60, 3.1)
/** full east boundary, including the belt that wraps north of the site */
export const edgeX = (z: number) => (z < -260 ? Math.max(mangroveEdge(z), -40 + 0.2 * (z + 260)) : mangroveEdge(z))
export const inMangroves = (x: number, z: number) => x < edgeX(z) + 12

export const buildMangroves = (M: MaterialLib) => {
  const root = new THREE.Group(); root.name = 'CONTEXT_MANGROVES'
  root.userData = { kind: 'context', verified: false, note: 'Illustrative mangrove belt (PDF p5 site analysis), A26' }
  const X0 = -1500, X1 = 60, Z0 = -1500, Z1 = 700, NX = 300, NZ = 300
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, NX, NZ); g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2)
  const p = g.attributes.position, col = new Float32Array(p.count * 3)
  const deep = new THREE.Color('#2c4420'), mid = new THREE.Color('#41612b'), lite = new THREE.Color('#5f7a35'), mud = new THREE.Color('#6d6450')
  const keep: boolean[] = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const edge = edgeX(z)
    const inside = x < edge
    // tidal creeks: meandering channels
    const c1 = Math.abs(Math.sin(z / 140 + fbm(x / 200, z / 200) * 3) * 120 + (x + 520)) / 9
    const c2 = Math.abs(Math.sin(x / 170 + 1.3 + fbm(x / 180, z / 220, 3) * 3) * 140 + (z - 150)) / 7
    const creek = Math.min(c1, c2, 1.2)
    const dEdge = Math.max(0, Math.min(1, (edge - x) / 25))
    let h = 3 + 6 * fbm(x / 18, z / 18) + 2.5 * fbm(x / 70, z / 70)
    h *= Math.min(1, creek) * (inside ? Math.max(0.15, dEdge) : 0)
    p.setY(i, inside ? Math.max(h - 0.6, -0.1) : -0.5)
    keep.push(inside)
    const t = fbm(x / 9, z / 9, 3), c = new THREE.Color()
    if (creek < 0.8) c.copy(mud).lerp(mid, Math.max(0, (creek - 0.35) * 2))
    else c.copy(deep).lerp(t > 0.55 ? lite : mid, Math.abs(t - 0.5) * 2.2)
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  // drop the quads that lie fully outside the belt
  const idx = g.index!, kept: number[] = []
  for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2); if (keep[a] || keep[b] || keep[c]) kept.push(a, b, c) }
  g.setIndex(kept); g.computeVertexNormals()
  root.add(mesh('MANGROVE_Canopy', g, M.mangrove, false, true))
  // creek water and mudflats under the canopy
  const ring: [number, number][] = [[X0, Z0]]
  for (let z = Z0; z <= Z1; z += 10) ring.push([edgeX(z) - 4, z])
  ring.push([X0, Z1])
  const w = cap(ring, 0.15)
  root.add(mesh('MANGROVE_Creek_Water', w, M.creek, false, true))
  return root
}
