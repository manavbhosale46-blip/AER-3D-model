import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import { SITE } from '../../config/site'
import type { P2 } from '../../config/site'
import ARR from '../../config/arrival.json'
import { merge, mesh, pointInPoly, distToPoly, orientedBox } from '../../utils/geometry'

/** 9.00 m wide CFO driveway (CAD ground floor, four "9.00M WIDE CFO DRIVEWAY" labels at (30.8, 30.6), (30.9, -0.9),
 *  (23.8, -29.2), (8.3, -43.4)): from the residential entrance on the 18.30 m DP road north along the podium's east
 *  face, past the open drop-off court, then south-west along the podium's diagonal faces to the residential
 *  entrance on the 12.40 m DP road. The centreline is the podium edge offset 4.50 m; corners filleted. Asphalt,
 *  granite kerbs, a footpath on the open side, edge and centre lines, direction arrows, speed tables at both gates,
 *  street lights. */
const W = 9.0
const CL: P2[] = [[31.0, 51.6], [31.0, -19.78], [17.26, -37.81], [-1.58, -49.58], [-4.92, -60.4]]

const fillet = (pts: P2[], R: number, n = 10): P2[] => {
  const out: P2[] = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i - 1], v = pts[i], q = pts[i + 1]
    const l1 = Math.hypot(p[0] - v[0], p[1] - v[1]), l2 = Math.hypot(q[0] - v[0], q[1] - v[1])
    const d = Math.min(R, l1 / 2, l2 / 2)
    const a: P2 = [v[0] + ((p[0] - v[0]) / l1) * d, v[1] + ((p[1] - v[1]) / l1) * d], c: P2 = [v[0] + ((q[0] - v[0]) / l2) * d, v[1] + ((q[1] - v[1]) / l2) * d]
    for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * v[0] + t * t * c[0], u * u * a[1] + 2 * u * t * v[1] + t * t * c[1]]) }
  }
  out.push(pts[pts.length - 1])
  // resample every 0.5 m
  const cum = [0]; for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]))
  const L = cum[cum.length - 1], N = Math.ceil(L / 0.5), res: P2[] = []; let j = 0
  for (let i = 0; i <= N; i++) { const t = (i / N) * L; while (j < cum.length - 2 && cum[j + 1] < t) j++; const u = (t - cum[j]) / (cum[j + 1] - cum[j] || 1); res.push([out[j][0] + (out[j + 1][0] - out[j][0]) * u, out[j][1] + (out[j + 1][1] - out[j][1]) * u]) }
  return res
}

export const DRIVE_CL = fillet(CL, 7)

export const buildDriveway = (M: MaterialLib) => {
  const g = new THREE.Group(); g.name = 'SITE_CFO_Driveway_9M'
  const P = DRIVE_CL, N = P.length
  // frames: tangent t, left normal n (toward the podium on this alignment is +n or -n: decide by a sample)
  const T: P2[] = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] })
  let Nn: P2[] = T.map(([tx, tz]) => [-tz, tx])
  { const k = Math.floor(N / 4); const q: P2 = [P[k][0] + Nn[k][0] * 3, P[k][1] + Nn[k][1] * 3]; if (!(pointInPoly(q, SITE.podium) || distToPoly(q, SITE.podium) < distToPoly([P[k][0] - Nn[k][0] * 3, P[k][1] - Nn[k][1] * 3], SITE.podium))) Nn = Nn.map(([x, z]) => [-x, -z]) }
  // Nn now points toward the podium (inner side)
  const at = (i: number, off: number): P2 => [P[i][0] + Nn[i][0] * off, P[i][1] + Nn[i][1] * off]
  const strip = (o0: number, o1: number, y: number, keep: (i: number) => boolean = () => true) => {
    const pos: number[] = []
    for (let i = 0; i < N - 1; i++) {
      if (!keep(i)) continue
      const a0 = at(i, o0), a1 = at(i, o1), b0 = at(i + 1, o0), b1 = at(i + 1, o1)
      pos.push(a0[0], y, a0[1], b0[0], y, b0[1], b1[0], y, b1[1], a0[0], y, a0[1], b1[0], y, b1[1], a1[0], y, a1[1])
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.computeVertexNormals()
    // make every face point up
    const nn = geo.attributes.normal; if (nn.count && nn.getY(0) < 0) { for (let i = 0; i < pos.length; i += 9) { for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t } } geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals() }
    return geo
  }
  const inPlot = (q: P2) => pointInPoly(q, SITE.plot) && distToPoly(q, SITE.plot) > 0.25
  // drop-off court opening: the inner kerb stops where cars turn into the court
  const OPEN = ARR.opening as [number, number][]
  const nearOpen = (q: P2) => OPEN.slice(1).some((b, k) => { const a = OPEN[k], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz; const u = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / L2)); return Math.hypot(q[0] - a[0] - u * dx, q[1] - a[1] - u * dz) < 1.6 })

  g.add(mesh('DRIVE_Asphalt', strip(-W / 2, W / 2, 0.035), M.asphalt, false))
  // markings: solid edge lines, dashed centre line, arrows each way (keep left), stop lines at the gates
  const mk: THREE.BufferGeometry[] = []
  mk.push(strip(-W / 2 + 0.25, -W / 2 + 0.37, 0.042), strip(W / 2 - 0.37, W / 2 - 0.25, 0.042))
  mk.push(strip(-0.06, 0.06, 0.042, (i) => Math.floor(i / 6) % 2 === 0))
  const arrow = (i: number, side: number, dir: number, s = 1, off = side * W / 4, turn = 0, y = 0.043) => {
    const p = at(i, off), t = T[i], ang = -Math.atan2(t[1] * dir, t[0] * dir) + turn
    const sh = new THREE.Shape(); sh.moveTo(1.6 * s, 0); sh.lineTo(0.4 * s, 0.55 * s); sh.lineTo(0.4 * s, 0.18 * s); sh.lineTo(-1.6 * s, 0.18 * s); sh.lineTo(-1.6 * s, -0.18 * s); sh.lineTo(0.4 * s, -0.18 * s); sh.lineTo(0.4 * s, -0.55 * s); sh.closePath()
    const ag = new THREE.ShapeGeometry(sh); ag.rotateX(-Math.PI / 2); ag.rotateY(ang); ag.translate(p[0], y, p[1]); return ag
  }
  // keep left: inbound (away from the 18.30 m gate) on the podium side, outbound on the boundary-wall side
  mk.push(arrow(20, 1, 1)); for (let i = 90; i < N - 30; i += 60) { mk.push(arrow(i, -1, -1), arrow(i + 10, 1, 1)) }
  g.add(mesh('DRIVE_Markings', merge(mk.map((q) => q.index ? q.toNonIndexed() : q)), M.marking, false))
  // speed tables 12 m inside each gate: yellow and black chevrons
  const hump: THREE.BufferGeometry[] = [], humpB: THREE.BufferGeometry[] = []
  for (const i of [54, N - 25]) {
    const t = T[i], ang = -Math.atan2(t[1], t[0])
    for (let k = -8; k <= 8; k++) { const p = at(i, k * 0.5); (k % 2 ? hump : humpB).push(orientedBox(p[0], 0.07, p[1], 1.2, 0.07, 0.5, ang)) }
  }
  g.add(mesh('DRIVE_Speed_Table_Yellow', merge(hump), M.markingYellow, false))
  g.add(mesh('DRIVE_Speed_Table_Black', merge(humpB), M.blackMetal, false))
  // granite kerbs: outer edge throughout, inner edge except along the court opening
  const kerb: THREE.BufferGeometry[] = []
  for (let i = 0; i < N - 1; i++) {
    const t = T[i], ang = -Math.atan2(t[1], t[0]), seg = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) + 0.02
    for (const s of [-1, 1]) {
      const m = at(i, s * (W / 2 + 0.1)), m2 = at(i + 1, s * (W / 2 + 0.1)), c: P2 = [(m[0] + m2[0]) / 2, (m[1] + m2[1]) / 2]
      if (s > 0 && (nearOpen(c) || pointInPoly(c, SITE.podium))) continue
      if (s < 0 && !inPlot(c)) continue
      kerb.push(orientedBox(c[0], 0.1, c[1], seg, 0.15, 0.2, ang))
    }
  }
  g.add(mesh('DRIVE_Kerbs', merge(kerb), M.graniteBlack, false))
  // footpath on the open (outer) side where the plot allows, with street lights every 15 m
  g.add(mesh('DRIVE_Footpath', strip(-W / 2 - 1.9, -W / 2 - 0.2, 0.17, (i) => inPlot(at(i, -W / 2 - 1.9)) && inPlot(at(i + 1, -W / 2 - 1.9))), M.footpath, false))
  const poles: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = []
  for (let i = 14; i < N - 14; i += 30) {
    const p = at(i, -W / 2 - 1.2); if (!inPlot(p)) continue
    poles.push(new THREE.CylinderGeometry(0.06, 0.08, 6.5, 8).translate(p[0], 3.25, p[1]))
    const h = at(i, -W / 2 + 0.1); heads.push(orientedBox((p[0] + h[0]) / 2, 6.45, (p[1] + h[1]) / 2, 0.12, 0.1, 1.5, -Math.atan2(Nn[i][1], Nn[i][0]) + Math.PI / 2))
    heads.push(orientedBox(h[0], 6.38, h[1], 0.55, 0.08, 0.25, -Math.atan2(T[i][1], T[i][0])))
  }
  g.add(mesh('DRIVE_Light_Poles', merge(poles), M.blackMetal))
  g.add(mesh('DRIVE_Light_Heads', merge(heads), M.lamp, false, false))
  g.userData = { source: 'CAD ground floor: 9.00M WIDE CFO DRIVEWAY (x4), RESIDENTIAL ENTRANCE/EXIT (x2); landscape GROUND FLOOR sheet (driveway and footpath)' }
  return g
}
