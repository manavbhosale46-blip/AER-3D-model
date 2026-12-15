import * as THREE from 'three'
import LOGO from '../../config/logo.json'
import { merge } from '../../utils/geometry'

/** 3D project sign traced from the client's logo artwork (config/logo.json, contours of the PNG in pixels, y up):
 *  blue tile icon, white "H. RISHABRAJ" sans, hairline divider, white serif "H. RISHABRAJ / ARANYA" (the client's
 *  white-lettering version). Built letters stand 0.12 m proud on hidden pins over a thin graphite rim plate (the
 *  outline grown 0.1 m) so they read against the timber louvres; letters and icon are internally lit at night.
 *  Centred on its own bounding box, scaled to `width` metres, faces local +z. */
type L = { w: number; h: number; shapes: { c: string; o: number[][]; h: number[][][] }[]; halo?: { o: number[][]; h: number[][][] }[]; divider: number[] | null }
const D = LOGO as L

export const buildLogo = (width: number, M: { blue: THREE.Material; white: THREE.Material }, halo?: THREE.Material) => {
  const grp = new THREE.Group(); grp.name = 'PODIUM_Logo_HRishabraj_Aranya'; grp.userData = { kind: 'sign' }
  // content bounds in pixels
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const s of D.shapes) for (const [x, y] of s.o) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const k = width / (x1 - x0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  const v = (p: number[]) => new THREE.Vector2((p[0] - cx) * k, (p[1] - cy) * k)
  const depth = 0.12, stand = 0.1
  const build = (s: L['shapes'][number], grow: number, d: number, z: number) => {
    // grow: scale about the shape's own centre (for the halo)
    let sx = 0, sy = 0; for (const p of s.o) { sx += p[0]; sy += p[1] }
    const c = [sx / s.o.length, sy / s.o.length], g = (p: number[]) => v([c[0] + (p[0] - c[0]) * grow, c[1] + (p[1] - c[1]) * grow])
    const sh = new THREE.Shape(s.o.map(g)); for (const h of s.h) sh.holes.push(new THREE.Path(h.map(g)))
    const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 1 }); geo.translate(0, 0, z); return geo
  }
  const blue: THREE.BufferGeometry[] = [], white: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = []
  for (const s of D.shapes) {
    (s.c === 'blue' ? blue : white).push(build(s, 1, depth, stand))
  }
  // halo: the artwork outline grown by 7 px (about 0.1 m), cream by day, warm LED at evening and night
  if (halo) for (const s of D.halo ?? []) glow.push(build({ c: 'halo', ...s }, 1, 0.02, 0.0))
  if (D.divider) {
    const [a, b, c, d] = D.divider, g = new THREE.BoxGeometry(Math.max(0.03, (c - a) * k), (d - b) * k, depth * 0.5)
    g.translate(((a + c) / 2 - cx) * k, ((b + d) / 2 - cy) * k, stand + depth * 0.25); white.push(g)
  }
  const add = (geos: THREE.BufferGeometry[], m: THREE.Material, n: string, shadow = true) => {
    if (!geos.length) return
    const me = new THREE.Mesh(merge(geos), m); me.name = `PODIUM_Logo_${n}`; me.castShadow = shadow; me.receiveShadow = shadow; grp.add(me)
  }
  add(blue, M.blue, 'Icon'); add(white, M.white, 'Letters')
  if (halo) add(glow, halo, 'Shadow_Rim', false)
  grp.userData.height = (y1 - y0) * k
  return grp
}
