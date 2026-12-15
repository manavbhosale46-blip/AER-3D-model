import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import type { Poly } from '../../config/site'
import { merge, mesh, offsetPoly } from '../../utils/geometry'
import { buildLogo } from './logo'

/** Podium façade to the client's "Aranya" street render: warm timber vertical louvres over the parking floors,
 *  dark graphite floor bands at every podium slab, two flowing cream ribbons with warm LED edges that wrap the
 *  rounded corners. On the street (south, 18.30 m road) face the two ribbons open into a lens / eye that frames
 *  the 3D H. Rishabraj | Aranya logo, as sketched by the client. */

type V2 = [number, number]
/** closed outline pushed outward by d with its corners rounded (Chaikin), resampled every `step` m */
const roundedRing = (outline: Poly, d: number, step: number): { p: V2[]; n: V2[]; s: number[]; L: number } => {
  let pts = offsetPoly(outline, -d).map((q) => [q[0], q[1]] as V2)
  // fillet every corner with a fixed cut (1.6 m, at most half of either edge): a quadratic curve through the corner
  {
    const o: V2[] = [], R = 1.6
    for (let i = 0; i < pts.length; i++) {
      const p = pts[(i - 1 + pts.length) % pts.length], v = pts[i], n = pts[(i + 1) % pts.length]
      const l1 = Math.hypot(p[0] - v[0], p[1] - v[1]), l2 = Math.hypot(n[0] - v[0], n[1] - v[1])
      const d1 = Math.min(R, l1 / 2), d2 = Math.min(R, l2 / 2)
      const a: V2 = [v[0] + ((p[0] - v[0]) / l1) * d1, v[1] + ((p[1] - v[1]) / l1) * d1], c: V2 = [v[0] + ((n[0] - v[0]) / l2) * d2, v[1] + ((n[1] - v[1]) / l2) * d2]
      for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * v[0] + t * t * c[0], u * u * a[1] + 2 * u * t * v[1] + t * t * c[1]]) }
    }
    pts = o
  }
  // resample
  const cum = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])) }
  const L = cum[cum.length - 1], N = Math.round(L / step), p: V2[] = [], s: number[] = []
  let j = 0
  for (let i = 0; i < N; i++) {
    const t = (i / N) * L; while (cum[j + 1] < t) j++
    const a = pts[j], b = pts[(j + 1) % pts.length], u = (t - cum[j]) / (cum[j + 1] - cum[j] || 1)
    p.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); s.push(t)
  }
  // outward normals (sign from the area)
  let area = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; area += a[0] * b[1] - b[0] * a[1] }
  const sg = area > 0 ? 1 : -1
  const n: V2[] = p.map((_, i) => { const a = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length]; const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; return [sg * tz / l, -sg * tx / l] })
  return { p, n, s, L }
}

/** a band swept round a closed ring: profile given per sample as (bottom y, top y, depth out from the ring) */
const sweep = (ring: { p: V2[]; n: V2[] }, prof: (i: number) => [number, number, number]) => {
  const pos: number[] = [], idx: number[] = []
  const N = ring.p.length
  for (let i = 0; i < N; i++) {
    const [x, z] = ring.p[i], [nx, nz] = ring.n[i], [y0, y1, d] = prof(i)
    // inner bottom, outer bottom, outer top, inner top
    pos.push(x, y0, z, x + nx * d, y0, z + nz * d, x + nx * d, y1, z + nz * d, x, y1, z)
  }
  for (let i = 0; i < N; i++) {
    const a = i * 4, b = ((i + 1) % N) * 4
    const quad = (p: number, q: number) => idx.push(a + p, b + p, b + q, a + p, b + q, a + q)
    quad(1, 2); quad(2, 3); quad(0, 1)   // outer face, top, bottom
  }
  // winding: the outer face of the first segment must face along the ring normal
  { const v = (k: number) => new THREE.Vector3(pos[3 * k], pos[3 * k + 1], pos[3 * k + 2])
    const A = v(idx[0]), B = v(idx[1]), C = v(idx[2]), nrm = B.clone().sub(A).cross(C.clone().sub(A))
    if (nrm.x * ring.n[0][0] + nrm.z * ring.n[0][1] < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
  const ng = g.toNonIndexed(); ng.computeVertexNormals(); return ng
}

export const buildPodiumFacade = (M: MaterialLib, outline: Poly, slabs: number[], y0: number, y1: number) => {
  const fac = new THREE.Group(); fac.name = 'PODIUM_FACADE_Aranya'; fac.userData = { kind: 'facade' }
  // 1. timber louvres: 110 x 200 mm battens every 0.26 m, 0.55 m off the parking wall, slab band to slab band
  const lv = roundedRing(outline, 0.55, 0.26)
  const bat: THREE.BufferGeometry[] = []
  for (let i = 0; i < lv.p.length; i++) {
    const [x, z] = lv.p[i], [nx, nz] = lv.n[i]
    for (let k = 0; k < slabs.length - 1; k++) {
      const a = slabs[k] + 0.25, b = slabs[k + 1] - 0.25
      const g = new THREE.BoxGeometry(0.11, b - a, 0.2); g.rotateY(Math.atan2(nx, nz)); g.translate(x, (a + b) / 2, z); bat.push(g)
    }
  }
  fac.add(mesh('PODIUM_Timber_Louvres', merge(bat), M.louvreWood, true, false))
  // 2. graphite floor bands at every slab, stepping out past the louvres
  const band = roundedRing(outline, 0.0, 0.5)
  fac.add(mesh('PODIUM_Floor_Bands', merge(slabs.map((y) => sweep(band, () => [y - 0.25, y + 0.25, 0.85]))), M.graphite, true, true))
  // 3. two cream ribbons that rise and fall round the podium, warm LED along both edges
  const rb = roundedRing(outline, 0.95, 0.4)
  const H = y1 - y0, TAU = Math.PI * 2
  // the lens: ring samples on the street face (outward normal +z, front of the 18.30 m road)
  const south = rb.p.map((q, i) => (rb.n[i][1] > 0.9 && q[1] > 44 ? i : -1)).filter((i) => i >= 0)
  let cx = 0, cy = 0; for (const i of south) { cx += Math.cos((TAU * rb.s[i]) / rb.L); cy += Math.sin((TAU * rb.s[i]) / rb.L) }
  const sm = ((Math.atan2(cy, cx) / TAU + 1) % 1) * rb.L
  const wrap = (d: number) => ((((d + rb.L / 2) % rb.L) + rb.L) % rb.L) - rb.L / 2
  const half = Math.max(...south.map((i) => Math.abs(wrap(rb.s[i] - sm)))) - 0.4
  const ymid = y0 + 0.5 * H, A = 0.37 * H, FALL = 12
  const lensT = (i: number) => wrap(rb.s[i] - sm) / half
  const lens = (i: number, sgn: number, wave: number) => {
    const t = lensT(i), a = Math.abs(t)
    if (a <= 1) return ymid + sgn * A * Math.cos((Math.PI / 2) * t)
    const u = Math.min(1, ((a - 1) * half) / FALL), w = 1 - u * u * (3 - 2 * u)   // ease back into the wave
    return ymid * w + wave * (1 - w)
  }
  const rib = (c0: number, amp: number, per: number, ph: number, h: number, d: number, sgn: number) => (i: number): [number, number, number] => {
    const yc = lens(i, sgn, y0 + H * (c0 + amp * Math.sin((TAU * rb.s[i]) / per + ph))); return [yc - h / 2, yc + h / 2, d]
  }
  const r1 = rib(0.55, 0.2, 96, 0.4, 2.0, 0.5, 1), r2 = rib(0.3, 0.13, 70, 2.3, 1.4, 0.42, -1)
  // the logo in the eye, mounted on stand-off pins in front of the louvres and floor bands
  {
    const ia = south.reduce((m, i) => (wrap(rb.s[i] - sm) < wrap(rb.s[m] - sm) ? i : m), south[0])
    const ib = south.reduce((m, i) => (wrap(rb.s[i] - sm) > wrap(rb.s[m] - sm) ? i : m), south[0])
    const pa = rb.p[ia], pb = rb.p[ib], len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1])
    // plane of the straight street face: from the raw outline edge whose normal is closest to +z
    let e: V2 = [1, 0], best = -1
    for (let k = 0; k < outline.length; k++) {
      const a = outline[k], c = outline[(k + 1) % outline.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 10) continue
      const ux = (c[0] - a[0]) / l, uz = (c[1] - a[1]) / l, sc = Math.abs(ux) * l; if (sc > best) { best = sc; e = ux > 0 ? [ux, uz] : [-ux, -uz] }
    }
    const nrm: V2 = [-e[1], e[0]], ang = Math.atan2(nrm[0], nrm[1])   // local +z = outward (street), local +x = viewer's right
    const mx = (pa[0] + pb[0]) / 2 - nrm[0] * 0.04, mz = (pa[1] + pb[1]) / 2 - nrm[1] * 0.04   // just inside the ribbons
    const logo = buildLogo(Math.min(0.55 * len, 2 * A * 2.4), { blue: M.logoBlue, white: M.logoWhite }, M.graphite)   // fixed straight onto the louvres, no backing panel
    logo.rotation.y = ang; logo.position.set(mx, ymid - 0.15, mz)
    fac.add(logo)
  }
  fac.add(mesh('PODIUM_Cream_Ribbons', merge([sweep(rb, r1), sweep(rb, r2)]), M.creamGRC, true, true))
  const edge = (f: (i: number) => [number, number, number], top: boolean) => sweep(rb, (i) => { const [a, b, d] = f(i); const y = top ? b : a; return [y - 0.03, y + 0.03, d + 0.03] })
  fac.add(mesh('PODIUM_Ribbon_LED', merge([edge(r1, true), edge(r1, false), edge(r2, true), edge(r2, false)]), M.led, false, false))
  return fac
}
