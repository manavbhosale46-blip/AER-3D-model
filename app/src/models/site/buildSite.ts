import { buildDriveway } from './driveway'
import { buildPickleball } from './pickleball'
import * as THREE from 'three'
import { inMangroves } from './mangroves'
import { SITE, ROAD18_WIDTH, ROAD12_WIDTH, BOUNDARY_WALL } from '../../config/site'
import type { MaterialLib } from '../../materials/materials'
import { cap, merge, mesh, orientedBox, edges, distToPoly, pointInPoly, rng } from '../../utils/geometry'
import { TreeBatch } from '../landscape/buildLandscape'
import ARR from '../../config/arrival.json'
import type { P2, Poly } from '../../config/site'

/** Road strip outside the plot edge a to b, extended along the line. */
const roadStrip = (a: P2, b: P2, width: number, extend: number) => {
  const dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy); const tx = dx / L, ty = dy / L
  // outward = away from plot centroid (origin)
  let nx = ty, ny = -tx
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
  if (nx * -mx + ny * -my > 0) { nx = -nx; ny = -ny }
  const p0: P2 = [a[0] - tx * extend, a[1] - ty * extend], p1: P2 = [b[0] + tx * extend, b[1] + ty * extend]
  const poly: Poly = [p0, p1, [p1[0] + nx * width, p1[1] + ny * width], [p0[0] + nx * width, p0[1] + ny * width]]
  return { poly, tx, ty, nx, ny, p0, p1, L: L + 2 * extend }
}

export const roadData = () => ({
  r18: roadStrip(SITE.road18[0], SITE.road18[1], ROAD18_WIDTH, 140),
  r12: roadStrip(SITE.road12[0], SITE.road12[1], ROAD12_WIDTH, 110),
})

export const buildSite = (M: MaterialLib) => {
  const root = new THREE.Group(); root.name = 'SITE'
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2400, 64).rotateX(-Math.PI / 2), M.ground)
  ground.name = 'SITE_Ground'; ground.receiveShadow = true; ground.position.y = -0.02
  root.add(ground)
  root.add(mesh('SITE_Plot_Driveway_Paving', cap(SITE.plot, 0.02), M.paving, false))
  root.add(mesh('SITE_Amenity_Open_Space', cap(SITE.amenityOpenSpace, 0.03), M.amenityLand, false))

  // Boundary wall with the gate openings of the CAD ground floor: RESIDENTIAL ENTRANCE/EXIT on the 18.30 m road
  // (east end, into the 9.00 m CFO driveway) and on the 12.40 m road, SERVICE ENTRANCE/EXIT at the west end of the 18.30 m road
  const walls: THREE.BufferGeometry[] = [], hedges: THREE.BufferGeometry[] = []
  const [ga, gb] = SITE.road18
  const gates = [...ARR.gates.map((g) => [g.a, g.b] as [P2, P2]), [[ARR.serviceGate.x[0], 50.33], [ARR.serviceGate.x[1], 50.45]] as [P2, P2]]
  edges(SITE.plot).forEach((e) => {
    const onFront = Math.abs((e.a[0] - ga[0]) * (gb[1] - ga[1]) - (e.a[1] - ga[1]) * (gb[0] - ga[0])) < 30 &&
      Math.abs((e.b[0] - ga[0]) * (gb[1] - ga[1]) - (e.b[1] - ga[1]) * (gb[0] - ga[0])) < 30
    // cut the gate spans that lie on this edge
    let segs: [number, number][] = [[0, e.len]]
    const openings = ((ARR as { wallOpenings?: { a: number[]; b: number[] }[] }).wallOpenings ?? []).map((o) => [o.a, o.b] as [P2, P2])
    for (const [p, q] of [...gates, ...openings]) {
      const off = (r: P2) => Math.abs((r[0] - e.a[0]) * e.ty - (r[1] - e.a[1]) * e.tx)
      if (off(p) > 1 || off(q) > 1) continue
      const s0 = Math.min(...[p, q].map((r) => (r[0] - e.a[0]) * e.tx + (r[1] - e.a[1]) * e.ty)) - 0.3, s1 = Math.max(...[p, q].map((r) => (r[0] - e.a[0]) * e.tx + (r[1] - e.a[1]) * e.ty)) + 0.3
      segs = segs.flatMap(([u, v]) => [[u, Math.min(v, s0)], [Math.max(u, s1), v]] as [number, number][]).filter(([u, v]) => v - u > 0.05)
    }
    for (const [s0, s1] of segs) {
      if (s1 - s0 < 0.3) continue
      const t = (s0 + s1) / 2
      // road frontage: low plinth with a clipped hedge (street render p48); elsewhere 1.8 m wall (A10)
      const hgt = onFront ? 0.6 : BOUNDARY_WALL
      walls.push(orientedBox(e.a[0] + e.tx * t, hgt / 2, e.a[1] + e.ty * t, s1 - s0, hgt, 0.3, -Math.atan2(e.ty, e.tx)))
      if (onFront) hedges.push(orientedBox(e.a[0] + e.tx * t - e.nx * 0.9, 0.6, e.a[1] + e.ty * t - e.ny * 0.9, s1 - s0, 1.2, 1.3, -Math.atan2(e.ty, e.tx)))
    }
  })
  // gate portals: black granite piers with brass caps, bronze lintel with an LED line, open bronze slat leaves,
  // granite paving across the threshold, a guard cabin inside the residential gates
  { const G: Record<string, THREE.BufferGeometry[]> = { graniteBlack: [], brass: [], bronze: [], bronzeDark: [], glowStrip: [], glassLobby: [], marbleNero: [], canopySoffit: [] }
    const put = (k: string, g: THREE.BufferGeometry) => G[k].push(g)
    // a gate entry with structure: false is an open wall opening only (no piers, leaves or cabin)
    const portals = gates.map(([p, q], gi) => [p, q, (ARR.gates[gi] as { structure?: boolean } | undefined)?.structure === false] as const)
    portals.forEach(([p, q, noGate], gi) => {
      if (noGate) return
      const setBack = false
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), tx = (q[0] - p[0]) / L, tz = (q[1] - p[1]) / L
      let nx = tz, nz = -tx; const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (nx * -mx + nz * -mz < 0) { nx = -nx; nz = -nz }   // n points into the plot
      const an = -Math.atan2(tz, tx), at = (s: number, d: number): P2 => [p[0] + tx * s + nx * d, p[1] + tz * s + nz * d]
      const resi = gi < 2, h = resi ? 5.2 : 3.6
      for (const s of [-0.6, L + 0.6]) {
        const c = at(s, 0)
        put('graniteBlack', orientedBox(c[0], h / 2, c[1], 1.2, h, 1.2, an))
        put('brass', orientedBox(c[0], h + 0.04, c[1], 1.3, 0.08, 1.3, an))
        for (let y = 0.9; y < h - 0.4; y += 0.8) put('brass', orientedBox(c[0], y, c[1], 1.215, 0.015, 1.215, an))
      }
      const m = at(L / 2, 0)
      if (resi) {
        put('bronze', orientedBox(m[0], h - 0.45, m[1], L + 2.4, 0.7, 0.5, an))
        put('glowStrip', orientedBox(m[0] + nx * 0.26, h - 0.78, m[1] + nz * 0.26, L + 2.2, 0.03, 0.04, an))
        put('glowStrip', orientedBox(m[0] - nx * 0.26, h - 0.78, m[1] - nz * 0.26, L + 2.2, 0.03, 0.04, an))
      }
      // set-back portal: two slat leaves swung open inward along the driveway edges
      if (setBack) for (const s of [0.1, L - 0.1]) {
        const c = at(s, L / 4 + 0.3), al = -Math.atan2(nz, nx)
        put('bronzeDark', orientedBox(c[0], 1.9, c[1], L / 2, 0.08, 0.08, al)); put('bronzeDark', orientedBox(c[0], 0.12, c[1], L / 2, 0.08, 0.08, al))
        for (let k = -L / 4 + 0.1; k < L / 4; k += 0.16) { const r: P2 = [c[0] + nx * k, c[1] + nz * k]; put('bronze', orientedBox(r[0], 1.0, r[1], 0.04, 1.8, 0.06, al)) }
      }
      // open slat leaves parked along the wall inside
      if (!setBack) for (const [s, dir] of [[-0.6, -1], [L + 0.6, 1]] as [number, number][]) {
        const c = at(s + dir * (L / 4 + 0.6), 0.9)
        put('bronzeDark', orientedBox(c[0], 1.1, c[1], L / 2, 0.08, 0.08, an)); put('bronzeDark', orientedBox(c[0], 0.12, c[1], L / 2, 0.08, 0.08, an))
        for (let k = -L / 4 + 0.1; k < L / 4; k += 0.16) { const r = at(s + dir * (L / 4 + 0.6) + k, 0.9); put('bronze', orientedBox(r[0], 1.1, r[1], 0.04, 2.0, 0.06, an)) }
      }
      const thr: Poly = [at(-0.2, -1.5), at(L + 0.2, -1.5), at(L + 0.2, 4), at(-0.2, 4)]
      put('marbleNero', cap(thr, 0.035))
      if (resi) {   // guard cabin inside, beside the gate
        const c = setBack ? at(-3.4, 6.0) : at(-3.2, 3.6)
        put('graniteBlack', orientedBox(c[0], 0.15, c[1], 3.4, 0.3, 2.6, an))
        put('glassLobby', orientedBox(c[0], 1.5, c[1], 3.0, 2.4, 2.2, an))
        for (const [ox, oz] of [[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.1], [1.5, 1.1]]) { const r: P2 = [c[0] + tx * ox + nx * oz, c[1] + tz * ox + nz * oz]; put('bronzeDark', orientedBox(r[0], 1.5, r[1], 0.1, 2.4, 0.1, an)) }
        put('canopySoffit', orientedBox(c[0], 2.85, c[1], 4.0, 0.3, 3.2, an))
        put('glowStrip', orientedBox(c[0] - nx * 1.6, 2.69, c[1] - nz * 1.6, 3.9, 0.03, 0.04, an))
      }
    })
    const gg = new THREE.Group(); gg.name = 'SITE_Gates'
    for (const [k, gs] of Object.entries(G)) if (gs.length) gg.add(mesh(`SITE_Gate_${k}`, merge(gs), (M as unknown as Record<string, THREE.Material>)[k], k !== 'glowStrip', true))
    root.add(gg) }
  root.add(mesh('SITE_Boundary_Wall', merge(walls), M.boundary))
  if (hedges.length) root.add(mesh('SITE_Frontage_Hedge', merge(hedges), M.shrub))

  // Roads, footpaths and markings (widths from PDF labels; alignment along traced plot edges)
  const roads = new THREE.Group(); roads.name = 'SITE_Roads'
  const { r18, r12 } = roadData()
  for (const [name, r, w] of [['ROAD_18_30M_DP', r18, ROAD18_WIDTH], ['ROAD_12_40M_DP', r12, ROAD12_WIDTH]] as const) {
    roads.add(mesh(`${name}_Carriageway`, cap(r.poly, 0.01), M.asphalt, false))
    const fp: Poly = [r.p0, r.p1, [r.p1[0] + r.nx * 2.2, r.p1[1] + r.ny * 2.2], [r.p0[0] + r.nx * 2.2, r.p0[1] + r.ny * 2.2]]
    roads.add(mesh(`${name}_Footpath`, cap(fp, 0.16), M.footpath, false))
    const dash: THREE.BufferGeometry[] = []
    for (let t = 2; t < r.L; t += 6) {
      const x = r.p0[0] + r.tx * t + r.nx * (w / 2 + 1.1), z = r.p0[1] + r.ty * t + r.ny * (w / 2 + 1.1)
      dash.push(orientedBox(x, 0.03, z, 3, 0.02, 0.15, -Math.atan2(r.ty, r.tx)))
    }
    roads.add(mesh(`${name}_Markings`, merge(dash), M.marking, false))
    // street trees and lamps on the far side footpath (illustrative, as in the render)
    const trees = new TreeBatch(); const rr = rng(name.length * 13)
    const lamps: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = []
    for (let t = 6; t < r.L; t += 14) {
      const x = r.p0[0] + r.tx * t + r.nx * (w + 1.5), z = r.p0[1] + r.ty * t + r.ny * (w + 1.5)
      if (rr() < 0.5) trees.palm(x, 0, z, 7 + rr() * 2, rr); else trees.round(x, 0, z, 7 + rr() * 3, rr)
      const lx = r.p0[0] + r.tx * (t + 7) + r.nx * 1.2, lz = r.p0[1] + r.ty * (t + 7) + r.ny * 1.2
      lamps.push(new THREE.CylinderGeometry(0.07, 0.09, 8, 6).translate(lx, 4, lz))
      heads.push(new THREE.BoxGeometry(0.5, 0.15, 0.3).translate(lx, 8, lz))
    }
    roads.add(trees.build(`${name}_StreetTrees`, M))
    roads.add(mesh(`${name}_LampPoles`, merge(lamps), M.bronzeDark))
    roads.add(mesh(`${name}_LampHeads`, merge(heads), M.lamp, false, false))
  }
  root.add(roads)
  root.add(buildPickleball(M))
  root.add(buildDriveway(M))
  return root
}

/** Illustrative surrounding massing (translucent), NOT verified architecture. Placed on a jittered
 *  grid outside the plot and road reserves, echoing the grey context blocks in PDF p36 to p46. */
export const buildContext = (M: MaterialLib) => {
  const root = new THREE.Group(); root.name = 'CONTEXT_ILLUSTRATIVE'
  root.userData = { kind: 'context', verified: false }
  const r = rng(42); const { r18, r12 } = roadData()
  const inRoad = (p: P2, rd: ReturnType<typeof roadStrip>, w: number) => {
    const px = p[0] - rd.p0[0], py = p[1] - rd.p0[1]
    const along = px * rd.tx + py * rd.ty, across = px * rd.nx + py * rd.ny
    return along > -20 && along < rd.L + 20 && across > -14 && across < w + 14
  }
  const gs: THREE.BufferGeometry[] = []
  for (let x = -260; x <= 260; x += 34)
    for (let y = -260; y <= 260; y += 34) {
      const p: P2 = [x + (r() - 0.5) * 14, y + (r() - 0.5) * 14]
      const d = Math.hypot(p[0], p[1])
      if (d > 270 || pointInPoly(p, SITE.plot) || distToPoly(p, SITE.plot) < 45 || pointInPoly(p, SITE.amenityOpenSpace) || distToPoly(p, SITE.amenityOpenSpace) < 30) continue
      if (inRoad(p, r18, ROAD18_WIDTH) || inRoad(p, r12, ROAD12_WIDTH)) continue
      if (r() < 0.4) continue
      if (inMangroves(p[0], p[1])) continue
      const w = 12 + r() * 16, dd = 10 + r() * 16, h = 10 + r() * (d < 120 ? 55 : 30)
      gs.push(new THREE.BoxGeometry(w, h, dd).rotateY(r() * Math.PI).translate(p[0], h / 2, p[1]))
    }
  root.add(mesh('CONTEXT_Massing_Blocks', merge(gs), M.context, false, true))
  return root
}

