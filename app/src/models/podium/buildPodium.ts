import * as THREE from 'three'
import { SITE, PARAPET_PODIUM } from '../../config/site'
import { podiumLevels, EDECK_6_FL } from '../../config/levels'
import type { MaterialLib } from '../../materials/materials'
import { prism, wallRing, edges, merge, mesh, orientedBox, pointInPoly, distToPoly, offsetPoly } from '../../utils/geometry'
import type { Poly } from '../../config/site'
import ARR from '../../config/arrival.json'
import { rampOutline, RAMPS, p5Cut } from './ramps'
import { buildPodiumFacade } from './facade'

/** slab with an opening (double height lobby void over the ground floor lobby, CAD G + P1) */
const slabWithHole = (outer: Poly, holes: Poly[], h: number) => {
  const sh = new THREE.Shape(); outer.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)))
  for (const hole of holes) { const hp = new THREE.Path(); hole.forEach(([x, z], i) => (i ? hp.lineTo(x, -z) : hp.moveTo(x, -z))); hp.closePath(); sh.holes.push(hp) }
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); return g
}

const shrink = (pts: Poly, d: number): Poly => {
  // small uniform inset toward the centroid; podium outline is near convex so this is safe for d < 1 m
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
  return pts.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x - ((x - cx) / l) * d, y - ((y - cy) / l) * d] })
}

/** Arrival court (CAD ground floor, models/interiors/dropoff.ts): the ground floor edge of the podium along the
 *  drop off court is open to the 9.00 m CFO driveway. Edges are split and the parts on the opening removed. */
type Edge = ReturnType<typeof edges>[number]
const OPEN = ARR.opening as [number, number][]
const RAMPS_PLAN = [rampOutline(0), rampOutline(1)]
const inRamp = (x: number, z: number) => RAMPS_PLAN.some((q) => pointInPoly([x, z], q) || distToPoly([x, z], q) < 1.2)
const inDrop = (x: number, z: number) => inRamp(x, z) || OPEN.slice(1).some((b, i) => {
  const a = OPEN[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz) < 1.4
})
const openDrop = (es: Edge[]): Edge[] => es.flatMap((e) => {
  const n = Math.max(1, Math.ceil(e.len / 0.25)), out: Edge[] = []; let start = -1
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * e.len, inside = i < n && inDrop(e.a[0] + e.tx * (t + e.len / n / 2), e.a[1] + e.ty * (t + e.len / n / 2))
    if (!inside && start < 0 && i < n) start = t
    if ((inside || i === n) && start >= 0) {
      const a: [number, number] = [e.a[0] + e.tx * start, e.a[1] + e.ty * start], b: [number, number] = [e.a[0] + e.tx * t, e.a[1] + e.ty * t]
      if (t - start > 0.05) out.push({ ...e, a, b, len: t - start }); start = -1
    }
  }
  return out
})

export const buildPodium = (M: MaterialLib) => {
  const root = new THREE.Group(); root.name = 'PODIUM'
  const outline = SITE.podium
  const wallLine = offsetPoly(outline, 0.6)
  const parkLine = offsetPoly(outline, 0.12)   // CAD: the parking bays run to 0.14 m from the podium edge
  const levels = podiumLevels()
  levels.forEach((lv, index) => {
    const g = new THREE.Group()
    g.name = `${lv.id}_${lv.label.replace(/[^A-Z0-9]+/gi, '_')}`
    g.position.y = lv.fl
    g.userData = { kind: 'level', tower: 'PODIUM', index, id: lv.id, label: lv.label, fl: lv.fl, height: lv.height, use: lv.use, source: lv.source, baseY: lv.fl }
    // podium 1 slab is cut over the two double height entrance lobbies (CAD ground floor lobbies 6 and 7) and the two ramps
    // podium slabs are cut over the stacked ramp flights (both CAD ramps rise through every podium; podium 5 only where the
    // last flight comes up through it) and podium 1 over the two double height entrance lobbies (CAD ground lobbies 6 and 7)
    const holes: Poly[] = lv.id === 'POD_G' ? [] : lv.id === 'POD_P5' ? RAMPS.map((r, k) => rampOutline(k, 0.02, p5Cut(r.L))) : [rampOutline(0, 0.02), rampOutline(1, 0.02)]
    // CAD FIRST FLOOR LAYOUT PLAN: no podium 1 slab over the drop off court and the two entrance lobbies (double height)
    // podium 1: the outline minus the void is cut offline with a polygon boolean (arrival.json p1SlabParts); a triangulated
    // hole cannot be used because the void runs out to the podium edge along the driveway
    if (lv.id === 'POD_P1') {
      const parts = (ARR as unknown as { p1SlabParts: Poly[] }).p1SlabParts
      const geos = parts.map((pt) => { const hs = holes.filter((h) => h.every((q) => pointInPoly(q, pt))); return hs.length ? slabWithHole(pt, hs, 0.3) : prism(pt, 0, 0.3) })
      g.add(mesh(`${lv.id}_Slab`, merge(geos), M.slab))
    } else g.add(mesh(`${lv.id}_Slab`, holes.length ? slabWithHole(outline, holes, 0.3) : prism(outline, 0, 0.3), M.slab))
    if (lv.use === 'retail_entrance') {
      // Retail glazing on the 18.30 m road frontage (south facing edges), solid elsewhere (PDF p26 shops 01 to 08)
      const front: Poly[] = [], back: Poly[] = []
      for (const e of (lv.id === 'POD_G' ? openDrop(edges(wallLine)) : edges(wallLine))) (e.ny > -0.35 ? front : back).push([e.a, e.b] as unknown as Poly)
      const strip = (segs: Poly[], mat: THREE.Material, name: string) => {
        const gs = segs.map((s) => {
          const [a, b] = s as unknown as [[number, number], [number, number]]
          const len = Math.hypot(b[0] - a[0], b[1] - a[1])
          return orientedBox((a[0] + b[0]) / 2, 0.3 + (lv.height - 0.3) / 2, (a[1] + b[1]) / 2, len, lv.height - 0.3, 0.08, -Math.atan2(b[1] - a[1], b[0] - a[0]))
        })
        if (gs.length) g.add(mesh(name, merge(gs), mat, false, true))
      }
      strip(front, M.retailGlass, `${lv.id}_Retail_Glazing`)
      strip(back, M.podiumWall, `${lv.id}_Service_Wall`)
      // storefront rhythm as in the street render: bronze columns every 6 m, mullions every 1.5 m
      const cols: THREE.BufferGeometry[] = [], mul: THREE.BufferGeometry[] = []
      for (const e of (lv.id === 'POD_G' ? openDrop(edges(wallLine)) : edges(wallLine))) {
        if (e.ny <= -0.35 || e.len < 1) continue
        const ang = -Math.atan2(e.ty, e.tx)
        const nc = Math.max(1, Math.round(e.len / 6)), nm = Math.max(1, Math.round(e.len / 1.5))
        for (let i = 0; i <= nc; i++) { const t = (i / nc) * e.len; cols.push(orientedBox(e.a[0] + e.tx * t + e.nx * 0.35, lv.height / 2, e.a[1] + e.ty * t + e.ny * 0.35, 0.6, lv.height, 0.6, ang)) }
        for (let i = 0; i <= nm; i++) { const t = (i / nm) * e.len; mul.push(orientedBox(e.a[0] + e.tx * t + e.nx * 0.06, lv.height / 2, e.a[1] + e.ty * t + e.ny * 0.06, 0.06, lv.height - 0.3, 0.1, ang)) }
      }
      g.add(mesh(`${lv.id}_Storefront_Columns`, merge(cols), M.whiteColumn))
      g.add(mesh(`${lv.id}_Storefront_Mullions`, merge(mul), M.bronzeDark, false))
      g.add(mesh(`${lv.id}_Canopy_LED`, merge((lv.id === 'POD_G' ? openDrop(edges(outline)) : edges(outline)).map((e) => orientedBox((e.a[0] + e.b[0]) / 2 + e.nx * 1.25, lv.height - 0.55, (e.a[1] + e.b[1]) / 2 + e.ny * 1.25, e.len + 1.2, 0.04, 0.06, -Math.atan2(e.ty, e.tx)))), M.led, false, false))
      if (lv.id !== 'POD_G') g.add(mesh(`${lv.id}_Retail_Interior`, wallRing(shrink(outline, 6), 0.3, lv.height - 0.6), M.interiorAmenity, false))
      g.add(mesh(`${lv.id}_Canopy_Band`, merge((lv.id === 'POD_G' ? openDrop(edges(outline)) : edges(outline)).map((e) => orientedBox((e.a[0] + e.b[0]) / 2 + e.nx * 0.6, lv.height - 0.35, (e.a[1] + e.b[1]) / 2 + e.ny * 0.6, e.len + 1.2, 0.35, 1.4, -Math.atan2(e.ty, e.tx)))), M.creamGRC))
    } else {
      if (lv.id === 'POD_P1') {
        // podium 1 wall stops where the double height court meets the driveway edge
        const ws = openDrop(edges(parkLine)).map((e) => orientedBox((e.a[0] + e.b[0]) / 2, 0.3 + (lv.height - 0.3) / 2, (e.a[1] + e.b[1]) / 2, e.len, lv.height - 0.3, 0.2, -Math.atan2(e.ty, e.tx)))
        g.add(mesh(`${lv.id}_Parking_Wall`, merge(ws), M.podiumWall, false, true))
      } else g.add(mesh(`${lv.id}_Parking_Wall`, wallRing(parkLine, 0.3, lv.height - 0.3), M.podiumWall, false, true))
    }
    root.add(g)
  })

  // Deck (6th floor level = podium RG, PDF p24 "PODIUM RG"): slab + 1.5 m parapet
  const deck = new THREE.Group(); deck.name = 'POD_DECK_Podium_RG'
  deck.userData = { kind: 'level', tower: 'PODIUM', index: levels.length, id: 'POD_DECK', label: 'PODIUM DECK (RG)', fl: EDECK_6_FL, height: PARAPET_PODIUM, use: 'deck', source: 'drawing', baseY: EDECK_6_FL - 0.45 }
  deck.position.y = EDECK_6_FL - 0.45
  deck.add(mesh('POD_DECK_Slab', prism(outline, 0, 0.45), M.slab))
  // deck edge as in the render: low cream upstand, frameless glass balustrade with a slim black handrail
  deck.add(mesh('POD_DECK_Parapet', wallRing(outline, 0.45, 0.5), M.creamGRC))
  deck.add(mesh('POD_DECK_Glass_Balustrade', wallRing(offsetPoly(outline, 0.12), 0.95, PARAPET_PODIUM - 0.5), M.glassRail, false))
  deck.add(mesh('POD_DECK_Handrail', merge(edges(offsetPoly(outline, 0.12)).map((e) => orientedBox((e.a[0] + e.b[0]) / 2, 0.45 + PARAPET_PODIUM, (e.a[1] + e.b[1]) / 2, e.len + 0.06, 0.05, 0.06, -Math.atan2(e.ty, e.tx)))), M.blackMetal))
  root.add(deck)

  // façade to the Aranya street render: timber louvres, graphite floor bands, cream ribbons
  const slabs = [...levels.slice(1).map((l) => l.fl), EDECK_6_FL]
  root.add(buildPodiumFacade(M, outline, slabs, levels[1].fl, EDECK_6_FL))
  return root
}
