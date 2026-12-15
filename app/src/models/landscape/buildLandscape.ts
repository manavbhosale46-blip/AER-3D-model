import * as THREE from 'three'
import { SITE } from '../../config/site'
import { EDECK_6_FL } from '../../config/levels'
import type { MaterialLib } from '../../materials/materials'
import { cap, merge, mesh, pointInPoly, distToPoly, polyBounds, rng, wallRing } from '../../utils/geometry'
import type { P2, Poly } from '../../config/site'
import INT from '../../config/interiors.json'
import { Batch, lounger, umbrella } from '../interiors/kit'
import { buildClubhouse } from './clubhouse'
import { buildDeckFeatures } from './deckFeatures'
import { buildPlanDeck, deckPlanTreeOk, deckPlanTrees } from './deckPlan'
import { PICKLEBALL } from '../site/pickleball'

/** Low poly trees, merged per material for export friendly geometry. */
export class TreeBatch {
  trunks: THREE.BufferGeometry[] = []
  crowns: THREE.BufferGeometry[] = []
  fronds: THREE.BufferGeometry[] = []
  /** instance list, used by the browser to swap in image based trees (models/landscape/impostors.ts) */
  instances: { type: 'palm' | 'round'; x: number; y: number; z: number; h: number; rot: number }[] = []
  palm(x: number, y: number, z: number, h: number, r: () => number) {
    this.instances.push({ type: 'palm', x, y, z, h: h * 1.25, rot: r() * Math.PI })
    const t = new THREE.CylinderGeometry(0.12, 0.2, h, 6); t.translate(x, y + h / 2, z); this.trunks.push(t)
    const n = 7
    for (let i = 0; i < n; i++) {
      const f = new THREE.PlaneGeometry(0.7, 3.2, 1, 3)
      const pos = f.attributes.position as THREE.BufferAttribute
      for (let k = 0; k < pos.count; k++) { const v = pos.getY(k) + 1.6; pos.setZ(k, -0.12 * v * v) }
      f.translate(0, 1.6, 0); f.rotateX(-1.05 - r() * 0.3); f.rotateY((i / n) * Math.PI * 2 + r()); f.translate(x, y + h, z)
      this.fronds.push(f)
    }
  }
  round(x: number, y: number, z: number, h: number, r: () => number) {
    this.instances.push({ type: 'round', x, y, z, h: h * 1.15, rot: r() * Math.PI })
    const t = new THREE.CylinderGeometry(0.12, 0.18, h * 0.45, 6); t.translate(x, y + h * 0.225, z); this.trunks.push(t)
    const c = new THREE.IcosahedronGeometry(h * 0.32, 1)
    c.scale(1 + r() * 0.2, 0.85, 1 + r() * 0.2); c.translate(x, y + h * 0.62, z); this.crowns.push(c)
  }
  shrub(x: number, y: number, z: number, s: number) {
    const c = new THREE.IcosahedronGeometry(s, 0); c.scale(1, 0.6, 1); c.translate(x, y + s * 0.45, z); this.crowns.push(c)
  }
  build(name: string, M: MaterialLib) {
    const g = new THREE.Group(); g.name = name
    g.userData.trees = this.instances
    if (this.trunks.length) g.add(mesh(`${name}_Trunks`, merge(this.trunks), M.trunk))
    if (this.crowns.length) g.add(mesh(`${name}_Canopies`, merge(this.crowns), M.foliage))
    if (this.fronds.length) g.add(mesh(`${name}_PalmFronds`, merge(this.fronds), M.palm))
    return g
  }
}

const scatter = (zone: Poly, spacing: number, seed: number, ok: (p: P2) => boolean) => {
  const r = rng(seed); const b = polyBounds(zone); const out: P2[] = []
  for (let x = b.minX; x < b.maxX; x += spacing)
    for (let y = b.minY; y < b.maxY; y += spacing) {
      const p: P2 = [x + (r() - 0.5) * spacing * 0.8, y + (r() - 0.5) * spacing * 0.8]
      if (pointInPoly(p, zone) && ok(p)) out.push(p)
    }
  return out
}

/** Podium deck landscape: lawn, perimeter planter, jogging track (documented 250 m, location
 *  assumed on the deck perimeter, A9), trees kept clear of the tower plates. */
export const buildDeckLandscape = (M: MaterialLib) => {
  const root = new THREE.Group(); root.name = 'LANDSCAPE_PODIUM_DECK'
  root.userData = { kind: 'landscape' }
  const y = EDECK_6_FL
  root.add(mesh('DECK_Planter_Edge', wallRing(SITE.deckLawn, y, 0.6), M.planter, false))
  // 6th floor deck to the presentation sheet 16 (6TH FLOOR EDECK LAYOUT PLAN): lawns, jogging track, pools, decks
  root.add(buildPlanDeck(M, y))
  const trees = new TreeBatch(); const r = rng(7)
  const towers = [SITE.ramEnvelope, SITE.saiEnvelope, SITE.ramPlate, SITE.saiPlate, (SITE as unknown as { deckBanquet: Poly }).deckBanquet] as Poly[]
  const clear = (p: P2) => deckPlanTreeOk(p) && towers.every((t) => !pointInPoly(p, t) && distToPoly(p, t) > 2.4)
  for (const p of deckPlanTrees() as P2[]) {
    if (!clear(p)) continue
    if (r() < 0.45) trees.palm(p[0], y + 0.06, p[1], 5 + r() * 3, r)
    else trees.round(p[0], y + 0.06, p[1], 4.5 + r() * 2.5, r)
  }
  // planter shrubs along the parapet
  const ring = SITE.deckLawn
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let t = 0.6; t < L; t += 1.6) trees.shrub(a[0] + ((b[0] - a[0]) * t) / L, y + 0.4, a[1] + ((b[1] - a[1]) * t) / L, 0.7 + r() * 0.4)
  }
  root.add(trees.build('DECK_Trees', M))
  return root
}

/** Ground landscape: RG strip (PDF p47 lower light green zone) and street trees. */
export const buildGroundLandscape = (M: MaterialLib) => {
  const root = new THREE.Group(); root.name = 'LANDSCAPE_GROUND'
  root.add(mesh('GROUND_RG_Lawn', cap(SITE.rgSouthWest, 0.06), M.lawn, false))
  const trees = new TreeBatch(); const r = rng(3)
  // trees kept off the pickleball court and its lights
  const PB = PICKLEBALL
  for (const p of scatter(SITE.rgSouthWest, 6, 5, (q) => Math.abs(q[0] - PB.c[0]) > PB.W / 2 + 3.5 || Math.abs(q[1] - PB.c[1]) > PB.L / 2 + 3.5)) trees.round(p[0], 0.06, p[1], 6 + r() * 3, r)
  // amenity open space parcel: illustrative lawn and trees only (no design supplied, A11)
  for (const p of scatter(SITE.amenityOpenSpace, 7, 9, (q) => distToPoly(q, SITE.amenityOpenSpace) > 1.5)) trees.round(p[0], 0.06, p[1], 6 + r() * 2, r)
  root.add(trees.build('GROUND_Trees', M))
  return root
}
