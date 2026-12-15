import * as THREE from 'three'
import type { TowerConfig } from '../../config/towers'
import type { Level } from '../../config/levels'
import { CROWN_HEIGHT, OHT_HEIGHT } from '../../config/levels'
import { RAILING_HEIGHT } from '../../config/site'
import type { MaterialLib } from '../../materials/materials'
import { prism, cap, wallRing, edges, orientedBox, merge, mesh, distToPoly } from '../../utils/geometry'
import type { Poly, P2 } from '../../config/site'
import type { PlanPoly } from '../../config/plans'
import YZ from '../../config/deckYogini.json'
import { pointInPoly } from '../../utils/geometry'
import { residenceData, residenceShell, residenceDetail } from './residences'

const SLAB = 0.22

/** Extruded polygon with holes (plan walls). */
const prismHoles = (p: PlanPoly, y0: number, h: number) => {
  const s = new THREE.Shape(); p.outer.forEach(([x, y], i) => (i ? s.lineTo(x, -y) : s.moveTo(x, -y)))
  for (const hole of p.holes) { const pa = new THREE.Path(); hole.forEach(([x, y], i) => (i ? pa.lineTo(x, -y) : pa.moveTo(x, -y))); s.holes.push(pa) }
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 1 })
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0)
  return g
}

/** Downward facing cap (ceilings). */
const capDown = (pts: Poly, y: number) => {
  const g = cap(pts, 0)
  const idx = g.index!; for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, a) }
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setY(i, -n.getY(i))
  g.translate(0, y, 0)
  return g
}

/** Floor finish carrying the drawing as texture, UVs in plan coordinates. */
const planFloor = (pts: Poly, y: number, bounds: number[]) => {
  const g = cap(pts, y)
  const p = g.attributes.position, uv = new Float32Array(p.count * 2)
  const [minx, miny, maxx, maxy] = bounds
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - minx) / (maxx - minx); uv[i * 2 + 1] = 1 - (p.getZ(i) - miny) / (maxy - miny) }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

const seg = (a: P2, b: P2) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; return { L, tx: dx / L, ty: dy / L, ang: -Math.atan2(dy, dx) } }

/** Vertical bronze mullions every `step` metres on a ring. */
const mullions = (ring: Poly, y0: number, h: number, step: number, w = 0.07, d = 0.14) => {
  const gs: THREE.BufferGeometry[] = []
  for (const e of edges(ring)) {
    if (e.len < 0.6) continue
    const n = Math.max(1, Math.round(e.len / step)); const ang = -Math.atan2(e.ty, e.tx)
    for (let i = 0; i <= n; i++) { const t = (i / n) * e.len; gs.push(orientedBox(e.a[0] + e.tx * t + e.nx * 0.05, y0 + h / 2, e.a[1] + e.ty * t + e.ny * 0.05, w, h, d, ang)) }
  }
  return gs
}

/** Horizontal band along a closed ring (slab fascia, LED line, transoms, caps). */
const band = (pts: Poly, y: number, h: number, depth: number, out = 0) =>
  edges(pts).filter((e) => e.len > 0.04).map((e) =>
    orientedBox((e.a[0] + e.b[0]) / 2 + e.nx * out, y + h / 2, (e.a[1] + e.b[1]) / 2 + e.ny * out, e.len + depth * 0.5, h, depth, -Math.atan2(e.ty, e.tx)))

/** Glass balustrade panels and bronze top rail along open polylines. */
const balustrade = (runs: Poly[], y0: number) => {
  const glass: THREE.BufferGeometry[] = [], rail: THREE.BufferGeometry[] = []
  for (const r of runs) for (let i = 0; i < r.length - 1; i++) {
    const s = seg(r[i], r[i + 1]); if (s.L < 0.05) continue
    const mx = (r[i][0] + r[i + 1][0]) / 2, mz = (r[i][1] + r[i + 1][1]) / 2
    glass.push(orientedBox(mx, y0 + RAILING_HEIGHT / 2, mz, s.L, RAILING_HEIGHT, 0.02, s.ang))
    rail.push(orientedBox(mx, y0 + RAILING_HEIGHT, mz, s.L + 0.04, 0.05, 0.07, s.ang))
  }
  return { glass, rail }
}

/** Fluted champagne screen on the outer edge of each AC chajja (the solid vertical bands of the renders). */
const screens = (segs: [P2, P2][], y0: number, h: number) => {
  const panel: THREE.BufferGeometry[] = [], flutes: THREE.BufferGeometry[] = []
  for (const [a, b] of segs) {
    const s = seg(a, b); const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2
    panel.push(orientedBox(mx, y0 + h / 2, mz, s.L, h, 0.1, s.ang))
    const n = Math.max(2, Math.round(s.L / 0.2))
    for (let i = 0; i <= n; i++) {
      const t = (i / n - 0.5) * s.L
      for (const off of [-0.07, 0.07]) flutes.push(orientedBox(mx + s.tx * t - s.ty * off, y0 + h / 2, mz + s.ty * t + s.tx * off, 0.045, h, 0.05, s.ang))
    }
  }
  return { panel, flutes }
}

type Kind = 'residential' | 'refuge' | 'services' | 'amenity_edeck'

/** 6th floor areas the client's deck sketch leaves open to the outdoors under the towers (open cafe and co-working,
 *  open theatre, pantry and BBQ, kids play, pool deck): no envelope glass along them */
const OPEN6 = (['cafe', 'cowork', 'theatre', 'pantry', 'bbq', 'kidsplay', 'pooldeck'] as const).map((k) => (YZ as unknown as Record<string, Poly>)[k])
const inOpen6 = (x: number, z: number) => OPEN6.some((q) => pointInPoly([x, z], q) || distToPoly([x, z], q) < 1.2)
/** the parts of a ring's edges outside the open areas */
const closedParts = (ring: Poly) => edges(ring).flatMap((e) => {
  const n = Math.max(1, Math.ceil(e.len / 0.25)), out: { a: P2; b: P2; len: number; tx: number; ty: number; nx: number; ny: number }[] = []; let st = -1
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * e.len, c = t + e.len / n / 2, open = i < n && inOpen6(e.a[0] + e.tx * c, e.a[1] + e.ty * c)
    if (!open && st < 0 && i < n) st = t
    if ((open || i === n) && st >= 0) { if (t - st > 0.05) out.push({ ...e, a: [e.a[0] + e.tx * st, e.a[1] + e.ty * st], b: [e.a[0] + e.tx * t, e.a[1] + e.ty * t], len: t - st }); st = -1 }
  }
  return out
})

const buildKit = (cfg: TowerConfig, kind: Kind, h: number, M: MaterialLib, open6 = false) => {
  const p = cfg.id, plan = cfg.plan
  const enc = plan.enclosure.map((e) => e.outer as Poly)
  const out: THREE.Mesh[] = []
  out.push(mesh(`${p}_Slab`, prism(cfg.plate, 0, SLAB), M.slab))
  out.push(mesh(`${p}_Slab_Fascia`, merge(band(cfg.railing, -0.02, SLAB + 0.06, 0.08, 0.02)), M.bronze, false))
  out.push(mesh(`${p}_LED_Edge`, merge(band(cfg.railing, -0.06, 0.035, 0.04, 0.05)), M.led, false, false))
  // the double height amenity deck is glazed on the enclosure line, which takes the balconies in: their glass
  // balustrades and AC screens would stand inside the halls, so they are left out there
  const amenity = kind === 'amenity_edeck'
  const bal = balustrade(amenity ? [] : plan.railings as Poly[], SLAB)
  if (bal.glass.length) {
    out.push(mesh(`${p}_Balustrade_Glass`, merge(bal.glass), M.glassRail, false, false))
    out.push(mesh(`${p}_Balustrade_Rail`, merge(bal.rail), M.bronze, false))
  }
  if (!amenity) {
    const sc = screens(plan.screens as [P2, P2][], 0, h)
    out.push(mesh(`${p}_AC_Screen_Panel`, merge(sc.panel), M.fluted))
    out.push(mesh(`${p}_AC_Screen_Flutes`, merge(sc.flutes), M.bronze, false))
  }
  if (kind === 'refuge') {
    out.push(mesh(`${p}_Refuge_Core`, prism(plan.core as Poly, SLAB, h - SLAB), M.refuge))
    for (const r of enc) out.push(mesh(`${p}_Refuge_Columns`, merge(mullions(r, SLAB, h - SLAB, 4.5, 0.45, 0.45)), M.cladding))
    // refuge floors closed with solid walls on the enclosure line (client request), finished like the facade:
    // cladding wall, bronze reveal at sill and head, ceiling inside
    for (const r of enc) {
      out.push(mesh(`${p}_Refuge_Wall`, wallRing(r, SLAB, h - SLAB), M.cladding))
      out.push(mesh(`${p}_Refuge_Reveal`, merge([...band(r, SLAB + 0.9, 0.05, 0.06, 0.02), ...band(r, h - 0.6, 0.05, 0.06, 0.02)]), M.bronze, false))
    }
    out.push(mesh(`${p}_Refuge_Soffit`, capDown(cfg.plate, h - 0.01), M.ceiling, false, false))
  } else if (kind === 'services') {
    for (const r of enc) {
      out.push(mesh(`${p}_Service_Louvres`, wallRing(r, SLAB, h - SLAB), M.louvre))
      out.push(mesh(`${p}_Service_Blades`, merge(mullions(r, SLAB, h - SLAB, 0.3, 0.04, 0.16)), M.bronzeDark, false))
    }
  } else {
    const amen = kind === 'amenity_edeck'
    // E-deck rooms come from the CAD (models/interiors/edeckCad.ts); the envelope ring for amenity floors is added below
    if (!amen) for (const r of enc) {
      out.push(mesh(`${p}_Glazing`, wallRing(r, SLAB, h - SLAB), M.glass, false, false))
      out.push(mesh(`${p}_Mullions`, merge(mullions(r, SLAB, h - SLAB, amen ? 2.0 : 1.25)), M.bronze, false))
      if (!amen) out.push(mesh(`${p}_Transom`, merge(band(r, SLAB + 2.3, 0.06, 0.1, 0.04)), M.bronzeDark, false))
      out.push(mesh(`${p}_Ceiling`, capDown(r, h - 0.02), M.ceiling, false, false))
    }
    if (!amen) {
      // plan walls: near the glass line in champagne, partitions in plaster
      const ext: THREE.BufferGeometry[] = [], int: THREE.BufferGeometry[] = []
      const RD = residenceData(p), keep = RD ? new Set(RD.keepWalls) : null
      for (const [wi, w] of plan.walls.entries()) {
        if (keep && !keep.has(wi)) continue          // flats get their own walls from the CAD carpet areas (residences.ts)
        const c = w.outer.reduce((a, q) => [a[0] + q[0] / w.outer.length, a[1] + q[1] / w.outer.length], [0, 0]) as P2
        const nearEdge = Math.min(...enc.map((r) => distToPoly(c, r))) < 0.6
        ;(nearEdge ? ext : int).push(prismHoles(w, SLAB, h - SLAB - 0.02))
      }
      if (ext.length) out.push(mesh(`${p}_Walls_Exterior`, merge(ext), M.wallExt))
      if (int.length) out.push(mesh(`${p}_Walls_Interior`, merge(int), M.wallInt, true, true))
      if (RD) out.push(...residenceShell(p, h, M))
      else {
        const fm = M.floorPlan.clone(); fm.name = `MAT_Floor_Plan_${p}`; fm.userData.planTexture = plan.texture.file
        out.push(mesh(`${p}_Floor_Plan`, planFloor(cfg.plate, SLAB + 0.005, plan.texture.bounds), fm, false, true))
      }
    } else {
      // full height glass curtain wall on the enclosure line so the amenity floors read closed from outside; the walker
      // treats `_Glazing` with floor behind it as a sliding door, so the deck stays walkable from the halls
      if (!open6) for (const r of enc) {
        out.push(mesh(`${p}_Glazing`, wallRing(r, SLAB, h - SLAB), M.glass, false, false))
        out.push(mesh(`${p}_Mullions`, merge(mullions(r, SLAB, h - SLAB, 1.5)), M.bronze, false))
        out.push(mesh(`${p}_Transom`, merge(band(r, SLAB + 2.6, 0.06, 0.1, 0.04)), M.bronzeDark, false))
        out.push(mesh(`${p}_Spandrel`, merge(band(r, h - 0.55, 0.55, 0.12, 0.02)), M.cladding, false))
      } else {
        // 6th floor: glass only where the sketch has enclosed rooms; open areas stay open under the tower soffit
        const H = h - SLAB, gl: THREE.BufferGeometry[] = [], mu: THREE.BufferGeometry[] = [], tr: THREE.BufferGeometry[] = [], sp: THREE.BufferGeometry[] = []
        for (const r of enc) for (const e of closedParts(r)) {
          const ang = -Math.atan2(e.ty, e.tx), mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2
          gl.push(orientedBox(mx, SLAB + H / 2, mz, e.len, H, 0.03, ang))
          tr.push(orientedBox(mx + e.nx * 0.05, SLAB + 2.6, mz + e.ny * 0.05, e.len, 0.06, 0.1, ang))
          sp.push(orientedBox(mx + e.nx * 0.06, h - 0.275, mz + e.ny * 0.06, e.len, 0.55, 0.12, ang))
          const n = Math.max(1, Math.round(e.len / 1.5))
          for (let i = 0; i <= n; i++) { const t = (i / n) * e.len; mu.push(orientedBox(e.a[0] + e.tx * t + e.nx * 0.05, SLAB + H / 2, e.a[1] + e.ty * t + e.ny * 0.05, 0.07, H, 0.14, ang)) }
        }
        if (gl.length) {
          out.push(mesh(`${p}_Glazing`, merge(gl), M.glass, false, false)); out.push(mesh(`${p}_Mullions`, merge(mu), M.bronze, false))
          out.push(mesh(`${p}_Transom`, merge(tr), M.bronzeDark, false)); out.push(mesh(`${p}_Spandrel`, merge(sp), M.cladding, false))
        }
      }
      out.push(mesh(`${p}_Amenity_Floor`, cap(cfg.plate, SLAB + 0.005), M.deck, false, true))
      out.push(mesh(`${p}_Soffit`, capDown(cfg.plate, h - 0.01), M.ceiling, false, false))
    }
  }
  return out
}

/** Crown: rounded bronze slatted frame wrapping the plate (renders p48 to p50, A7). */
const buildCrown = (cfg: TowerConfig, y0: number, M: MaterialLib) => {
  const curve = new THREE.CatmullRomCurve3(cfg.outline.map(([x, y]) => new THREE.Vector3(x, 0, y)), true, 'centripetal', 0.5)
  const L = curve.getLength(), n = Math.round(L / 0.55)
  const slats: THREE.BufferGeometry[] = []
  for (let i = 0; i < n; i++) {
    const t = i / n, p = curve.getPointAt(t), tg = curve.getTangentAt(t)
    slats.push(orientedBox(p.x, y0 + CROWN_HEIGHT / 2, p.z, 0.09, CROWN_HEIGHT, 0.42, -Math.atan2(tg.z, tg.x)))
  }
  const ring = (y: number, r: number) => {
    const c = curve.getSpacedPoints(Math.round(L / 0.8)).map((v) => new THREE.Vector3(v.x, y, v.z))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c, true), c.length * 2, r, 10, true)
  }
  return [
    mesh(`${cfg.id}_Crown_Slats`, merge(slats), M.bronze),
    mesh(`${cfg.id}_Crown_TopTube`, ring(y0 + CROWN_HEIGHT, 0.32), M.bronze),
    mesh(`${cfg.id}_Crown_MidTube`, ring(y0 + 1.15, 0.14), M.bronze),
    mesh(`${cfg.id}_Crown_LED`, ring(y0 + CROWN_HEIGHT - 0.38, 0.05), M.led, false, false),
  ]
}

const buildTerrace = (cfg: TowerConfig, M: MaterialLib) => {
  const p = cfg.id, core = cfg.plan.core as Poly
  const g: THREE.Mesh[] = []
  g.push(mesh(`${p}_Roof_Slab`, prism(cfg.plate, 0, SLAB + 0.2), M.slab))
  g.push(mesh(`${p}_Roof_Fascia`, merge(band(cfg.railing, 0, SLAB + 0.25, 0.08, 0.02)), M.bronze, false))
  g.push(mesh(`${p}_Terrace_Garden`, cap(cfg.interior, SLAB + 0.25), M.lawn, false))
  for (const r of cfg.plan.enclosure) g.push(mesh(`${p}_Parapet`, wallRing(r.outer as Poly, SLAB, 1.15), M.cladding))
  g.push(mesh(`${p}_Core_LMR_OHT`, prism(core, SLAB, OHT_HEIGHT), M.cladding))
  g.push(mesh(`${p}_Core_Cap`, merge(band(core, SLAB + OHT_HEIGHT - 0.5, 0.5, 0.3, 0.05)), M.bronze))
  g.push(...buildCrown(cfg, SLAB, M))
  return g
}

/** One tower as TOWER > LEVEL > components. Repeating floors share geometry. */
export const buildTower = (cfg: TowerConfig, M: MaterialLib) => {
  const root = new THREE.Group(); root.name = `${cfg.id}_TOWER`
  root.userData = { tower: cfg.id, name: cfg.name }
  const kits = new Map<string, THREE.Mesh[]>()
  const details = new Map<string, THREE.Group | null>()
  const kitFor = (kind: Kind, h: number, open6 = false) => { const k = `${kind}_${h}_${open6}`; if (!kits.has(k)) kits.set(k, buildKit(cfg, kind, h, M, open6)); return kits.get(k)! }
  cfg.levels.forEach((lv: Level, index) => {
    const g = new THREE.Group()
    g.name = `${lv.id}_${lv.label.replace(/[^A-Z0-9]+/gi, '_')}`
    g.position.y = lv.fl
    g.userData = { kind: 'level', tower: cfg.id, index, id: lv.id, label: lv.label, fl: lv.fl, height: lv.height, use: lv.use, source: lv.source, baseY: lv.fl }
    const parts = lv.use === 'terrace' ? buildTerrace(cfg, M) : kitFor((lv.use === 'refuge' ? 'residential' : lv.use) as Kind, lv.height, lv.id.endsWith('_E6'))   // refuge floors clad like the residential floors (client request)
    for (const m of parts) {
      const c = new THREE.Mesh(m.geometry, m.material)
      c.name = `${lv.id}_${m.name.replace(`${cfg.id}_`, '')}`
      c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow
      c.userData = { level: lv.id, tower: cfg.id }
      g.add(c)
    }
    // furnished flats: shared detail group, shown only near the camera (Scene.tsx)
    if ((lv.use === 'residential' || lv.use === 'refuge') && residenceData(cfg.id)) {
      const k = `detail_${lv.height}`
      if (!details.has(k)) details.set(k, residenceDetail(cfg.id, lv.height, M))
      const d = details.get(k)
      if (d) { const c = d.clone(); c.name = `${lv.id}_Flat_Detail`; c.visible = false; c.userData = { resiDetail: true, fl: lv.fl, tower: cfg.id, cx: cfg.plate.reduce((a, q) => a + q[0], 0) / cfg.plate.length, cz: cfg.plate.reduce((a, q) => a + q[1], 0) / cfg.plate.length }; g.add(c) }
    }
    root.add(g)
  })
  return root
}
