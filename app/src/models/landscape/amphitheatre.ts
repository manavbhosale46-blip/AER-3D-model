import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import type { P2, Poly } from '../../config/site'
import { Batch, sofa, plant } from '../interiors/kit'
import { pointInPoly, distToPoly } from '../../utils/geometry'
import { registerRoom } from '../../cameras/roomCams'

/** Amphitheatre and party deck on the east deck lawn between the towers (client mark-up), in `zone`
 *  (site.json deckAmphiZone: the south lawn plus the jogging track round it). Laid out along the zone's long axis:
 *  four stepped stone and timber seating tiers in an arc round a timber stage with a slatted backdrop, then a raised
 *  timber party deck with a pergola, bar, lounge round a fire pit and festoon lights. */
export const buildAmphitheatre = (M: MaterialLib, y: number, zone: Poly) => {
  const b = new Batch()
  // frame: centroid and principal axis of the zone
  let cx = 0, cz = 0; for (const p of zone) { cx += p[0]; cz += p[1] } cx /= zone.length; cz /= zone.length
  let sxx = 0, szz = 0, sxz = 0; for (const p of zone) { const dx = p[0] - cx, dz = p[1] - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), u: P2 = [Math.cos(th), Math.sin(th)]
  if (u[0] + u[1] < 0) { u[0] = -u[0]; u[1] = -u[1] }   // +x towards the south-east parapet, seats on the connector side
  const g = Math.atan2(-u[1], u[0])   // local +x = u
  const cs = Math.cos(g), sn = Math.sin(g)
  const W = (x: number, z: number): P2 => [cx + x * cs + z * sn, cz - x * sn + z * cs]
  const inside = (x: number, z: number, m: number) => { const q = W(x, z); return pointInPoly(q, zone) && distToPoly(q, zone) > m }
  const proj = zone.map((p) => (p[0] - cx) * u[0] + (p[1] - cz) * u[1])
  const s0 = Math.min(...proj), s1 = Math.max(...proj)
  // half width of the zone across the axis at s (inset m)
  const half = (s: number, m: number) => { let h = 0; while (h < 12 && inside(s, h + 0.1, m) && inside(s, -h - 0.1, m)) h += 0.1; return h }
  const put = (x: number, z: number, rot = 0) => b.atAng(...([W(x, z)[0], y, W(x, z)[1]] as [number, number, number]), g + rot)

  // which end faces the connector (banquet): seats on that side, party deck towards the parapet
  const ST = s0 + 9.2
  // stage: timber disc with LED rim, slatted curved backdrop on the party-deck side, speaker towers
  put(ST, 0)
  b.cyl('woodDark', 0, 0, 0, 2.9, 0.45, 48); b.cyl('glowStrip', 0, 0.4, 0, 2.93, 0.03, 48)
  b.cyl('stoneBeige', 0, 0, 0, 3.05, 0.08, 48)
  for (let a = -0.95; a <= 0.95; a += 0.055) {
    const R = 3.25; b.box('woodLight', Math.cos(a) * R, 0, Math.sin(a) * R, 0.07, 2.4 + 0.8 * Math.cos(a * 1.6), 0.16, -a)
  }
  { const t = new THREE.TorusGeometry(3.25, 0.05, 6, 64, 1.9); t.rotateX(Math.PI / 2); t.rotateY(0.95); t.translate(0, 0.05, 0); b.push('bronze', t) }
  for (const s of [-1, 1]) { b.rbox('graphite', 1.9, 0.45, s * 2.0, 0.55, 1.5, 0.55, 0.04); b.box('blackMetal', 1.66, 0.75, s * 2.0, 0.02, 0.9, 0.42) }

  // seating tiers: arcs facing the stage, clipped to the zone, two aisles
  const tiers = 4
  for (let k = 0; k < tiers; k++) {
    const r0 = 3.6 + 0.95 * k, r1 = r0 + 0.95, h = 0.4 + 0.36 * k, rm = (r0 + r1) / 2
    const dA = 0.9 / rm
    for (let a = Math.PI - 1.35; a <= Math.PI + 1.35; a += dA) {
      const ax = Math.cos(a), az = Math.sin(a)
      if (!inside(ST + ax * (r1 + 0.1), az * (r1 + 0.1), 0.35) || !inside(ST + ax * r0, az * r0, 0.35)) continue
      if ([Math.PI - 0.5, Math.PI + 0.5].some((c) => Math.abs((a - c) * rm) < 0.65)) {
        // aisle step
        put(ST + ax * rm, az * rm, -a); b.box('stoneBeige', 0, 0, 0, 0.95, h - 0.2, 0.8); continue
      }
      put(ST + ax * rm, az * rm, -a)
      b.box('stoneBeige', 0, 0, 0, 0.95, h - 0.05, rm * dA * 1.03)
      b.box('woodLight', 0.12, h - 0.05, 0, 0.55, 0.05, rm * dA * 1.03)
      b.box('glowStrip', -0.47, h - 0.12, 0, 0.02, 0.03, rm * dA)
      if (k === tiers - 1) { b.box('woodLight', 0.49, 0, 0, 0.03, h - 0.05, rm * dA * 1.03); b.box('planter', 0.75, 0, 0, 0.5, h + 0.25, rm * dA * 1.03); b.sphere('leafLight', 0.75, h + 0.45, 0, rm * dA * 0.62, 0.9, 0.7, 1, 0) }
    }
  }

  // party deck: raised timber platform from the stage back to the far end of the zone
  const d0 = ST + 4.0, d1 = s1 - 0.8, L = d1 - d0, mid = (d0 + d1) / 2
  let hw = 6; for (let s = d0; s <= d1; s += 0.5) hw = Math.min(hw, half(s, 0.5))
  const Wd = Math.max(4, 2 * hw)
  put(mid, 0)
  b.rbox('woodLight', 0, 0, 0, L, 0.28, Wd, 0.03)
  for (const s of [-1, 1]) b.box('glowStrip', 0, 0.02, s * (Wd / 2 - 0.02), L - 0.1, 0.03, 0.02)
  b.box('stoneBeige', -L / 2 + 0.3, 0, 0, 0.6, 0.18, Math.min(2.4, Wd - 1))   // step up from the stage side
  // pergola over the far half: timber posts, beams, slats
  const P0 = 0, P1 = L / 2 - 0.4, py = 0.28
  for (const x of [P0, (P0 + P1) / 2, P1]) for (const s of [-1, 1]) b.box('woodDark', x, py, s * (Wd / 2 - 0.3), 0.16, 2.9, 0.16)
  for (const s of [-1, 1]) b.box('woodDark', (P0 + P1) / 2, py + 2.9, s * (Wd / 2 - 0.3), P1 - P0 + 0.6, 0.24, 0.12)
  for (let x = P0 - 0.2; x <= P1 + 0.2; x += 0.3) b.box('woodLight', x, py + 3.14, 0, 0.06, 0.14, Wd - 0.2)
  // bar under the pergola
  put(mid + P1 - 0.9, 0)
  b.rbox('stoneDark', 0, py, 0, 0.7, 1.05, Math.min(3.6, Wd - 1.6), 0.03); b.box('woodDark', -0.05, py + 1.05, 0, 0.85, 0.05, Math.min(3.7, Wd - 1.5))
  b.box('glowStrip', -0.36, py + 0.95, 0, 0.02, 0.03, Math.min(3.5, Wd - 1.7))
  b.box('woodDark', 0.75, py, 0, 0.4, 2.0, Math.min(3.4, Wd - 1.8)); for (let k = 0; k < 3; k++) b.box('woodLight', 0.62, py + 0.7 + k * 0.45, 0, 0.3, 0.03, Math.min(3.3, Wd - 1.9))
  for (let z = -1.2; z <= 1.21; z += 0.8) { b.cyl('blackMetal', -0.75, py, z, 0.03, 0.75, 8); b.cyl('leather', -0.75, py + 0.75, z, 0.2, 0.06, 16) }
  // lounge round a fire pit on the open half
  const fx = mid - L / 4
  put(fx, 0)
  b.cyl('stoneDark', 0, py, 0, 0.6, 0.38, 24); b.cyl('basalt', 0, py + 0.38, 0, 0.45, 0.04, 20); b.disc('glowSconce', 0, py + 0.43, 0, 0.3, false)
  for (const [x, z, r] of [[0, -1.7, 0], [0, 1.7, Math.PI], [-1.8, 0, Math.PI / 2]] as [number, number, number][]) {
    const q = W(fx + x * 1, z); b.atAng(q[0], y + py, q[1], g + r); sofa(b, x ? 1.9 : 2.4, 0.9, 'fabricLight')
  }
  // festoon lights: poles at the deck corners and stage side, sagging strands of bulbs
  const poles: [number, number][] = [[d0 + 0.25, -Wd / 2 + 0.25], [d0 + 0.25, Wd / 2 - 0.25], [mid, -Wd / 2 + 0.25], [mid, Wd / 2 - 0.25]]
  for (const [x, z] of poles) { put(x, z); b.cyl('blackMetal', 0, py, 0, 0.05, 3.4, 8) }
  const strand = (a: [number, number], c: [number, number]) => {
    const n = Math.max(6, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 0.5))
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t, sag = 0.45 * 4 * t * (1 - t)
      put(x, z); b.sphere('glowShade', 0, py + 3.3 - sag, 0, 0.055, 1, 1.2, 1, 0)
    }
  }
  strand(poles[0], poles[3]); strand(poles[1], poles[2]); strand(poles[0], poles[1]); strand(poles[2], poles[3])
  // planters at the deck corners
  for (const [x, z] of [[d1 - 0.5, -Wd / 2 + 0.5], [d1 - 0.5, Wd / 2 - 0.5], [d0 + 0.6, -Wd / 2 + 1.0], [d0 + 0.6, Wd / 2 - 1.0]] as [number, number][]) { const q = W(x, z); b.atAng(q[0], y + py, q[1], g); plant(b, 1.6, 0.45) }

  registerRoom('amphitheatre', { c: W(ST - 4, 0), g, L: 12, W: 10, y })
  registerRoom('party deck', { c: W(mid, 0), g, L, W: Wd, y: y + py })
  const grp = b.build('DECK_Amphitheatre_Party_Deck', M)
  grp.userData = { stage: W(ST, 0), seats: W(ST - 6, 0), deck: W(mid, 0), u }
  return grp
}
