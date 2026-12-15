import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import type { P2, Poly } from '../../config/site'
import { SITE } from '../../config/site'
import Z from '../../config/deckYogini.json'
import { Batch, sofa, armchair, coffeeTable, plant, lounger, umbrella, bookshelf, floorLamp, pendant, chair, counter, kidsPlay } from '../interiors/kit'
import { cap, pointInPoly, distToPoly, rng, wallRing, offsetPoly } from '../../utils/geometry'
import { registerRoom, registerArea, circlePoly } from '../../cameras/roomCams'

/** 6th floor podium deck to the client's "E-deck Option (Yogini working)" sketch, registered to the CAD podium
 *  outline (mean fit error under 0.1 m; zones traced from the sketch, config/deckYogini.json, world metres):
 *  reading lounge in a glazed dome, open cafe and co-working pavilions, skating rink, zen garden, hammock garden,
 *  open-air theatre, bubbler (drinking fountains), reflexology pathway and seating, pantry for the covered hall,
 *  amphitheatre / party lawn with stage, Olympic pool, kids pool, jacuzzi, poolside seating, artefact, plantation,
 *  kids play, pool deck and poolside lawn. Every enclosure has an open doorway so it can be walked into. */
type ZP = { c: number[]; r: number }
const ZJ = Z as unknown as Record<string, number[][]> & { dome: ZP; bubbler: ZP; artifact: ZP; stage: ZP; amphiArc: { c: number[]; rOut: number; pts: number[][] } }
const poly = (k: string) => ZJ[k] as unknown as Poly

/** minimum-area rectangle frame of a zone: centre, rotation g (local +x = long side), L x W */
const frame = (q: Poly) => {
  let best = { a: Infinity, t: 0, c: [0, 0] as P2, L: 0, W: 0 }
  for (let d = 0; d < 180; d += 1) {
    const t = (d * Math.PI) / 180, ux = Math.cos(t), uz = Math.sin(t)
    let s0 = Infinity, s1 = -Infinity, n0 = Infinity, n1 = -Infinity
    for (const p of q) { const s = p[0] * ux + p[1] * uz, n = -p[0] * uz + p[1] * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); n0 = Math.min(n0, n); n1 = Math.max(n1, n) }
    const a = (s1 - s0) * (n1 - n0)
    if (a < best.a) { const sc = (s0 + s1) / 2, nc = (n0 + n1) / 2; best = { a, t, c: [sc * ux - nc * uz, sc * uz + nc * ux], L: s1 - s0, W: n1 - n0 } }
  }
  if (best.W > best.L) { best = { ...best, t: best.t + Math.PI / 2, L: best.W, W: best.L } }
  const g = -best.t, cs = Math.cos(g), sn = Math.sin(g)
  const W = (x: number, z: number): P2 => [best.c[0] + x * cs + z * sn, best.c[1] - x * sn + z * cs]
  return { c: best.c, g, L: best.L, W: best.W, at: W }
}

export const deckZones = () => Object.keys(ZJ).filter((k) => Array.isArray(ZJ[k]) && Array.isArray((ZJ[k] as number[][])[0])).map((k) => poly(k))

export const buildYoginiDeck = (M: MaterialLib, y: number) => {
  const root = new THREE.Group(); root.name = 'DECK_Yogini_Layout'
  const b = new Batch(); const r = rng(41)
  // named areas for the walk-mode banner (labels as written on the sketch)
  {
    const N: Record<string, string> = {
      skating: 'Skating Area', zen: 'Zen Garden', cafe: 'Open Café Area', cowork: 'Open Co-working Space', hammock: 'Hammock Garden Area',
      theatre: 'Open Theatre Area', pantry: 'Pantry for Covered Hall', pool: 'Olympic Size Pool', kidspool: 'Kids Pool', jacuzzi: 'Jacuzzi',
      pooldeck: 'Pool Deck Area', poollawn: 'Pool Side Lawn', kidsplay: 'Kids Play Area', poolseat: 'Pool Side Seating', seatbox: 'Seating',
      plantation: 'Plantation', reflex: 'Reflexology Pathway', seatsw: 'Seating Area',
    }
    for (const k in N) if (ZJ[k]) registerArea(`deck:${k}`, N[k], poly(k) as [number, number][], y - 1, y + 5, '6th floor amenity deck')
    const circ: [string, string, ZP, number][] = [['dome', 'Reading Lounge · Dome Seating', ZJ.dome, 6.4], ['bubbler', 'Bubbler Area', ZJ.bubbler, 2.6], ['artifact', 'Artifacts Circle', ZJ.artifact, 2.2], ['stage', 'Stage', ZJ.stage, 4.0]]
    for (const [k, l, z, rr] of circ) registerArea(`deck:${k}`, l, circlePoly(z.c as [number, number], rr), y - 1, y + 6, '6th floor amenity deck')
    registerArea('deck:amphi', 'Amphitheatre · Party Lawn', circlePoly(ZJ.amphiArc.c as [number, number], ZJ.amphiArc.rOut, 40), y - 1, y + 5, '6th floor amenity deck')
  }
  const towers = [SITE.ramEnvelope, SITE.saiEnvelope, (SITE as unknown as { deckBanquet: Poly }).deckBanquet] as Poly[]
  const clearTowers = (p: P2, m: number) => towers.every((t) => !pointInPoly(p, t) && distToPoly(p, t) > m)
  const onDeck = (p: P2, m: number) => pointInPoly(p, SITE.deckLawn) && distToPoly(p, SITE.deckLawn) > m
  const flat = (k: Parameters<Batch['push']>[0], q: Poly, h: number) => { b.at(0, 0, 0); b.push(k, cap(q, y + h)) }
  const kerb = (q: Poly, h: number, k: Parameters<Batch['push']>[0] = 'stoneBeige') => { b.at(0, 0, 0); b.push(k, wallRing(q, y, h)) }
  const bollard = (p: P2) => { b.atAng(p[0], y, p[1], 0); b.cyl('blackMetal', 0, 0, 0, 0.09, 0.75, 12); b.cyl('glowShade', 0, 0.62, 0, 0.085, 0.1, 12) }
  const tree = (p: P2, h: number, k: 'leafLight' | 'leafTropical' | 'flowerRed' = 'leafLight') => {
    b.atAng(p[0], y, p[1], 0); b.cyl('trunk', 0, 0, 0, 0.13, h * 0.55, 8, 0.08)
    for (let i = 0; i < 6; i++) { const a = r() * 6.3, d = r() * h * 0.18; b.sphere(i % 3 ? k : 'leafLight', Math.cos(a) * d, h * (0.62 + r() * 0.25), Math.sin(a) * d, h * (0.17 + r() * 0.06), 1, 0.8, 1, 1) }
  }
  const roof = (f: ReturnType<typeof frame>, L: number, W: number, h: number, open: 'all' | number[] = 'all') => {
    // flat cream canopy on slim bronze columns, timber soffit with LED cove; `open` lists solid back walls to skip
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y, p[1], f.g + rot) }
    put(0, 0)
    b.box('creamGRC', 0, h, 0, L + 0.6, 0.28, W + 0.6); b.box('woodLight', 0, h - 0.04, 0, L + 0.4, 0.04, W + 0.4); b.box('glowStrip', 0, h - 0.06, 0, L + 0.3, 0.02, 0.03)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('bronze', sx * (L / 2 - 0.15), 0, sz * (W / 2 - 0.15), 0.09, h, 12)
    if (L > 7) for (const sz of [-1, 1]) b.cyl('bronze', 0, 0, sz * (W / 2 - 0.15), 0.09, h, 12)
    void open
  }

  // ---------------------------------------------------------------- reading lounge in a glazed dome
  {
    const c = ZJ.dome.c as P2
    let R = Math.min(ZJ.dome.r, 6.2); while (R > 3 && !(onDeck(c, R + 0.6) && clearTowers(c, R + 0.6))) R -= 0.1
    const H = R * 0.82
    // door faces the cafe / co-working pavilions
    const cf = frame(poly('cafe')).c, door = Math.atan2(cf[1] - c[1], cf[0] - c[0]), half = 1.15 / R + 0.06
    b.atAng(c[0], y, c[1], 0)
    b.cyl('stoneBeige', 0, 0, 0, R + 0.35, 0.18, 64); b.cyl('travertine', 0, 0.18, 0, R + 0.2, 0.02, 64)
    b.cyl('glowStrip', 0, 0.16, 0, R + 0.37, 0.02, 64)
    const inDoor = (a: number) => Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door))) < half
    // glazing: a spherical cap with the doorway cut out
    {
      const seg = 72, rings = 14, pos: number[] = []
      for (let i = 0; i < seg; i++) for (let j = 0; j < rings; j++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, e0 = (j / rings) * Math.PI / 2, e1 = ((j + 1) / rings) * Math.PI / 2
        const am = (a0 + a1) / 2, zTop = Math.sin(e1) * H
        if (inDoor(am) && zTop < 2.5) continue
        const P = (a: number, e: number) => [Math.cos(a) * Math.cos(e) * R, 0.2 + Math.sin(e) * H, Math.sin(a) * Math.cos(e) * R]
        const p00 = P(a0, e0), p10 = P(a1, e0), p11 = P(a1, e1), p01 = P(a0, e1)
        pos.push(...p00, ...p11, ...p10, ...p00, ...p01, ...p11)
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.push('glassClear', g)
    }
    // ribs: 18 meridians and 4 parallels in bronze, broken at the door
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      const pts: THREE.Vector3[] = []
      for (let j = 0; j <= 16; j++) { const e = (j / 16) * Math.PI / 2; if (inDoor(a) && Math.sin(e) * H < 2.55) continue; pts.push(new THREE.Vector3(Math.cos(a) * Math.cos(e) * R, 0.2 + Math.sin(e) * H, Math.sin(a) * Math.cos(e) * R)) }
      if (pts.length > 2) b.push('bronze', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.045, 6, false))
    }
    for (const e of [0.18, 0.5, 0.85, 1.2]) {
      const pts: THREE.Vector3[] = [], rr = Math.cos(e) * R, yy = 0.2 + Math.sin(e) * H
      for (let k = 0; k <= 96; k++) { const a = door + half + (k / 96) * (Math.PI * 2 - 2 * half); pts.push(new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr)) }
      b.push('bronze', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.04, 6, false))
    }
    // door portal: bronze arch frame, warm downlight
    { const px = Math.cos(door) * R, pz = Math.sin(door) * R, w = 2 * Math.sin(half) * R
      b.push('bronze', (() => { const g = new THREE.TorusGeometry(w / 2, 0.07, 8, 24, Math.PI); g.translate(0, 2.55, 0); g.rotateY(-door + Math.PI / 2); g.translate(px, 0, pz); return g })())
      for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.12, 2.55, 0.18); g.translate(s * w / 2, 1.475, 0); g.rotateY(-door + Math.PI / 2); g.translate(px, 0, pz); b.push('bronze', g) } }
    // dome seating: three curved tiers round the back, cushions, shelves on the lowest ring, rug and low tables
    for (let k = 0; k < 3; k++) {
      const rr = R - 0.7 - k * 0.75, hh = 0.42 + (2 - k) * 0.38
      for (let a = door + Math.PI * 0.42; a < door + Math.PI * 1.58; a += 0.12) {
        b.atAng(c[0] + Math.cos(a) * rr, y + 0.2, c[1] + Math.sin(a) * rr, -a)
        b.box('woodLight', 0, 0, 0, 0.72, hh, rr * 0.125); b.box('fabricAccent', 0, hh, 0, 0.6, 0.1, rr * 0.12)
        if (k === 0) b.box('fabricLight', 0.28, hh + 0.1, 0, 0.14, 0.42, rr * 0.11)
      }
    }
    for (let a = door + Math.PI * 0.42; a < door + Math.PI * 1.58; a += 0.32) { b.atAng(c[0] + Math.cos(a) * (R - 0.25), y + 0.2, c[1] + Math.sin(a) * (R - 0.25), -a + Math.PI / 2); bookshelf(b, 0.9, 1.0) }
    b.atAng(c[0], y + 0.2, c[1], 0); b.plane('rug', 0, 0.015, 0, 3.2, 3.2); coffeeTable(b, 1.0, 1.0, true)
    for (const a of [0.6, 2.2, 3.8, 5.2]) { b.atAng(c[0] + Math.cos(door + a) * 1.9, y + 0.2, c[1] + Math.sin(door + a) * 1.9, -(door + a) - Math.PI / 2); armchair(b, 'boucle') }
    b.atAng(c[0], y, c[1], 0); b.sphere('glowShade', 0, H - 0.9, 0, 0.45, 1, 0.6, 1, 2); b.cyl('blackMetal', 0, H - 0.5, 0, 0.01, 0.5, 4)
    registerRoom('deck:dome', { c, g: -door, L: 2 * R, W: 2 * R, y })
  }

  // ---------------------------------------------------------------- open cafe and co-working pavilions
  {
    const f = frame(poly('cafe')), L = Math.min(f.L, 9), W = Math.min(f.W, 7)
    flat('woodLight', poly('cafe'), 0.04); roof(f, L, W, 3.3)
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y + 0.04, p[1], f.g + rot) }
    put(0, -W / 2 + 0.7); counter(b, Math.min(4, L - 2)); b.box('chrome', -0.9, 0.98, 0, 0.5, 0.45, 0.4); b.box('woodDark', 0, 0, -0.55, Math.min(4, L - 2), 2.2, 0.08)
    for (let k = 0; k < 3; k++) b.box('glassClear', -1.2 + k * 1.2, 0.98, 0.1, 0.7, 0.35, 0.3)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      put(-L / 2 + 1.5 + i * ((L - 3) / 2), 0.2 + j * 1.8)
      b.cyl('blackMetal', 0, 0, 0, 0.04, 0.72, 8); b.cyl('marble', 0, 0.72, 0, 0.36, 0.03, 20)
      chair(b, -0.6, 0, Math.PI / 2, 'fabricAccent'); chair(b, 0.6, 0, -Math.PI / 2, 'fabricAccent')
    }
    for (const x of [-L / 4, L / 4]) { put(x, 0.8); pendant(b, 3.0, 1.0, 0.25) }
    put(L / 2 - 0.5, W / 2 - 0.5); plant(b, 1.6, 0.45); put(-L / 2 + 0.5, W / 2 - 0.5); plant(b, 1.4, 0.4)
    registerRoom('deck:cafe', { c: f.c, g: f.g, L, W, y })
  }
  {
    const f = frame(poly('cowork')), L = Math.min(f.L, 9), W = Math.min(f.W, 7)
    flat('woodLight', poly('cowork'), 0.04); roof(f, L, W, 3.3)
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y + 0.04, p[1], f.g + rot) }
    // two communal work tables with task lamps and laptops, a lounge corner
    for (const z of [-W / 4, W / 4 - 0.4]) {
      put(-0.4, z); const tl = Math.min(4.2, L - 2.4)
      b.box('woodLight', 0, 0.72, 0, tl, 0.05, 1.1); for (const sx of [-1, 1]) b.box('blackMetal', sx * (tl / 2 - 0.1), 0, 0, 0.06, 0.72, 0.9)
      for (let k = 0; k < 3; k++) { const x = -tl / 2 + tl * (k + 0.5) / 3; for (const s of [-1, 1]) { chair(b, x, s * 0.75, s > 0 ? Math.PI : 0, 'leather'); const q = new THREE.BoxGeometry(0.34, 0.015, 0.24); q.translate(x, 0.775, s * 0.25); b.push('graphite', q) } }
      pendant(b, 3.0, 1.1, 0.2)
    }
    put(L / 2 - 1.2, 0, -Math.PI / 2); sofa(b, 2.0, 0.85, 'sage'); put(L / 2 - 2.3, 0); coffeeTable(b, 0.8, 0.6, true)
    put(-L / 2 + 0.4, W / 2 - 0.5); plant(b, 1.5, 0.42)
    registerRoom('deck:cowork', { c: f.c, g: f.g, L, W, y })
  }

  // ---------------------------------------------------------------- skating rink
  {
    const q = poly('skating'), f = frame(q), L = f.L - 1.2, W = f.W - 1.2
    flat('epoxy', q, 0.03)
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y + 0.03, p[1], f.g + rot) }
    // oval lane markings and a low rail with two gaps
    const oval = (a: number, c2: number, k: Parameters<Batch['push']>[0], w: number) => { put(0, 0); for (let t = 0; t < Math.PI * 2; t += 0.04) { const x = Math.cos(t) * a, z = Math.sin(t) * c2; b.box(k, x, 0.002, z, w, 0.004, w, 0) } }
    oval(L / 2 - 0.8, W / 2 - 0.8, 'marking', 0.08); oval(L / 2 - 2.0, W / 2 - 2.0, 'courtBlue', 0.07)
    for (let t = 0.25; t < Math.PI * 2 - 0.1; t += 0.18) {
      if (Math.abs(t - Math.PI) < 0.3) continue
      const x = Math.cos(t) * (L / 2 - 0.15), z = Math.sin(t) * (W / 2 - 0.15)
      put(x, z); b.cyl('blackMetal', 0, 0, 0, 0.03, 1.0, 8)
      const t2 = t + 0.18; if (Math.abs(t2 - Math.PI) < 0.3 || t2 > Math.PI * 2 - 0.1) continue
      const x2 = Math.cos(t2) * (L / 2 - 0.15), z2 = Math.sin(t2) * (W / 2 - 0.15)
      b.atAng(...([f.at((x + x2) / 2, (z + z2) / 2)[0], y + 1.0, f.at((x + x2) / 2, (z + z2) / 2)[1]] as [number, number, number]), f.g - Math.atan2(z2 - z, x2 - x))
      b.cylX('chrome', 0, 0, 0, 0.03, Math.hypot(x2 - x, z2 - z) + 0.02)
    }
    for (const s of [-1, 1]) { put(s * 1.6, W / 2 + 0.4); b.rbox('woodLight', 0, 0.42, 0, 1.6, 0.06, 0.45, 0.02); b.box('stoneBeige', 0, 0, 0, 1.4, 0.42, 0.35) }
    registerRoom('deck:skating', { c: f.c, g: f.g, L, W, y })
  }

  // ---------------------------------------------------------------- zen garden
  {
    const q = poly('zen'), f = frame(q)
    flat('travertine', q, 0.05); kerb(q, 0.18, 'stoneDark')
    const ins = (x: number, z: number, m: number) => { const p = f.at(x, z); return pointInPoly(p, q) && distToPoly(p, q) > m }
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y + 0.05, p[1], f.g + rot) }
    // rock islands with raked rings, moss
    const rocks: [number, number, number][] = [[-f.L * 0.22, -f.W * 0.12, 0.9], [f.L * 0.05, f.W * 0.15, 0.7], [f.L * 0.25, -f.W * 0.18, 0.55]]
    for (const [x, z, s] of rocks) {
      if (!ins(x, z, s + 0.5)) continue
      put(x, z); b.sphere('basalt', 0, s * 0.25, 0, s, 1.3, 0.7, 1, 1); b.sphere('graniteBlack', s * 0.7, s * 0.1, s * 0.3, s * 0.45, 1, 0.8, 1.2, 1)
      b.sphere('sage', -s * 0.6, 0.02, -s * 0.5, s * 0.6, 1.3, 0.25, 1, 1)
      for (let k = 1; k <= 4; k++) { const t = new THREE.TorusGeometry(s + 0.25 * k, 0.025, 4, 48); t.rotateX(Math.PI / 2); t.translate(0, 0.015, 0); b.push('stoneBeige', t) }
    }
    // stepping stones across, stone lantern, two maples, a timber viewing deck with a bench
    for (let k = -5; k <= 5; k++) { const x = (k / 5) * f.L * 0.42, z = Math.sin(k * 0.7) * 0.5; if (ins(x, z, 0.4)) { put(x, z, k * 0.4); b.cyl('stoneDark', 0, 0, 0, 0.32, 0.06, 10) } }
    for (const [x, z] of [[f.L * 0.38, f.W * 0.28], [-f.L * 0.38, f.W * 0.25]] as [number, number][]) if (ins(x, z, 0.5)) {
      put(x, z); b.box('stoneBeige', 0, 0, 0, 0.45, 0.12, 0.45); b.cyl('stoneBeige', 0, 0.12, 0, 0.09, 0.55, 8); b.box('stoneBeige', 0, 0.67, 0, 0.4, 0.3, 0.4); b.box('glowShade', 0, 0.72, 0, 0.26, 0.18, 0.26); b.cyl('stoneBeige', 0, 0.97, 0, 0.36, 0.14, 4, 0.04)
    }
    for (const [x, z] of [[-f.L * 0.05, -f.W * 0.3], [f.L * 0.3, f.W * 0.05]] as [number, number][]) if (ins(x, z, 0.8)) { const p = f.at(x, z); tree(p, 3.2, 'flowerRed') }
    if (ins(0, f.W * 0.32, 0.3)) { put(0, f.W * 0.32); b.box('woodLight', 0, 0, 0, 2.6, 0.25, 1.2); b.rbox('woodDark', 0, 0.25, 0.2, 1.8, 0.2, 0.45, 0.03) }
    registerRoom('deck:zen', { c: f.c, g: f.g, L: f.L, W: f.W, y })
  }

  // ---------------------------------------------------------------- hammock garden
  {
    const q = poly('hammock'), f = frame(q)
    const ins = (x: number, z: number, m: number) => { const p = f.at(x, z); return pointInPoly(p, q) && distToPoly(p, q) > m && clearTowers(p, 0.6) }
    let n = 0
    for (let x = -f.L / 2 + 2; x < f.L / 2 - 2 && n < 5; x += 3.6) for (const z of [-f.W * 0.2, f.W * 0.2]) {
      if (!ins(x - 1.8, z, 0.5) || !ins(x + 1.8, z, 0.5) || n >= 5) continue
      n++; const p = f.at(x, z); b.atAng(p[0], y, p[1], f.g + (z > 0 ? 0.15 : -0.15))
      // curved timber stand and a sagging canvas hammock with a pillow
      for (const s of [-1, 1]) { const cv = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * 0.6, 0.05, 0), new THREE.Vector3(s * 1.9, 0.1, 0), new THREE.Vector3(s * 1.75, 1.25, 0)); b.push('woodLight', new THREE.TubeGeometry(cv, 12, 0.06, 6, false)) }
      b.box('woodLight', 0, 0, 0, 1.4, 0.1, 0.12); b.box('woodLight', 0, 0, 0, 0.12, 0.08, 1.0)
      const pts: THREE.Vector3[] = []; for (let k = 0; k <= 12; k++) { const t = k / 12, xx = -1.5 + 3 * t; pts.push(new THREE.Vector3(xx, 1.2 - 0.62 * Math.sin(Math.PI * t), 0)) }
      const cv = new THREE.CatmullRomCurve3(pts)
      for (let k = 0; k < 24; k++) { const p0 = cv.getPoint(k / 24), p1 = cv.getPoint((k + 1) / 24); const g = new THREE.BoxGeometry(p0.distanceTo(p1) + 0.01, 0.02, 0.85); g.rotateZ(Math.atan2(p1.y - p0.y, p1.x - p0.x)); g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, 0); if (k > 3 && k < 20) b.push(n % 2 ? 'fabricAccent' : 'canvas', g) }
      b.rbox('linen', -0.9, 0.72, 0, 0.35, 0.12, 0.5, 0.05)
    }
    registerRoom('deck:hammock', { c: f.c, g: f.g, L: f.L, W: f.W, y })
  }

  // ---------------------------------------------------------------- open-air theatre
  {
    const q = poly('theatre'), f = frame(q), L = f.L, W = f.W
    flat('woodLight', q, 0.06)
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y + 0.06, p[1], f.g + rot) }
    // screen across one end, facing down the long axis; bean bags and day beds in rows
    put(-L / 2 + 0.5, 0, Math.PI / 2)
    const sw = Math.min(W - 1, 6.5), sh = sw * 0.45
    b.box('graphite', 0, 0, 0, sw + 0.5, 0.6, 0.5); for (const s of [-1, 1]) b.box('graphite', s * (sw / 2 + 0.15), 0, -0.05, 0.2, sh + 1.4, 0.25)
    b.box('graphite', 0, 0.9 + sh, -0.05, sw + 0.5, 0.25, 0.25); b.box('whiteGloss', 0, 0.85, 0.03, sw, sh, 0.04)
    for (const s of [-1, 1]) b.rbox('graphite', s * (sw / 2 + 0.7), 0, 0.2, 0.55, 1.4, 0.5, 0.04)
    for (let row = 0; row < 4; row++) {
      const x = -L / 2 + 4 + row * 2.1; if (x > L / 2 - 1) break
      const n = Math.max(2, Math.floor((W - 1.6) / 1.3))
      for (let k = 0; k < n; k++) {
        const z = -((n - 1) * 1.3) / 2 + k * 1.3; put(x, z, -Math.PI / 2)
        if (row < 2) b.sphere(k % 2 ? 'fabricAccent' : 'sage', 0, 0.28, 0, 0.5, 1, 0.55, 1.1, 2)
        else { b.rbox('woodDark', 0, 0, 0, 0.8, 0.3, 1.9, 0.04); b.rbox('linen', 0, 0.3, 0.1, 0.75, 0.12, 1.6, 0.05); b.rbox('fabricAccent', 0, 0.42, -0.75, 0.7, 0.3, 0.2, 0.06) }
      }
    }
    put(L / 2 - 0.7, 0); b.box('graphite', 0, 0, 0, 0.6, 1.2, 0.6); b.box('blackMetal', 0, 1.2, 0, 0.45, 0.22, 0.4)
    for (const [x, z] of [[-L / 2 + 0.5, -W / 2 + 0.5], [-L / 2 + 0.5, W / 2 - 0.5], [L / 2 - 0.5, -W / 2 + 0.5], [L / 2 - 0.5, W / 2 - 0.5]] as [number, number][]) { const p = f.at(x, z); bollard(p) }
    registerRoom('deck:theatre', { c: f.c, g: f.g, L, W, y })
  }

  // ---------------------------------------------------------------- bubbler (drinking fountains)
  {
    const c = ZJ.bubbler.c as P2
    b.atAng(c[0], y, c[1], 0); b.cyl('paving', 0, 0, 0, 1.6, 0.03, 32)
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2; b.atAng(c[0] + Math.cos(a) * 0.8, y + 0.03, c[1] + Math.sin(a) * 0.8, -a)
      b.cyl('stoneBeige', 0, 0, 0, 0.2, 0.85 - k * 0.15, 16); b.cyl('chrome', 0, 0.85 - k * 0.15, 0, 0.18, 0.06, 16, 0.22); b.cyl('chrome', 0.1, 0.9 - k * 0.15, 0, 0.015, 0.08, 6)
    }
  }

  // ---------------------------------------------------------------- reflexology pathway and seating by the parapet
  {
    const f = frame(poly('reflex')), L = f.L, W = Math.max(1.4, f.W)
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y, p[1], f.g + rot) }
    put(0, 0); b.box('woodDark', 0, 0, 0, L, 0.1, W + 0.2); b.box('soil', 0, 0.1, 0, L - 0.1, 0.01, W - 0.1)
    for (let i = 0; i < L * W * 14; i++) b.sphere(i % 3 ? 'stoneBeige' : 'basalt', -L / 2 + 0.1 + r() * (L - 0.2), 0.11, -W / 2 + 0.1 + r() * (W - 0.2), 0.035 + r() * 0.03, 1, 0.6, 1, 0)
    for (let x = -L / 2 + 0.2; x <= L / 2; x += 1.2) b.cyl('chrome', x, 0, W / 2 + 0.15, 0.025, 0.9, 8)
    b.cylX('chrome', 0, 0.9, W / 2 + 0.15, 0.03, L)
    registerRoom('deck:reflexology', { c: f.c, g: f.g, L, W, y })
    const s = frame(poly('seatsw'))
    for (let x = -s.L / 2 + 1; x < s.L / 2 - 0.8; x += 2.6) {
      const p = s.at(x, 0); b.atAng(p[0], y, p[1], s.g)
      b.box('stoneBeige', -0.6, 0, 0, 0.3, 0.42, 0.45); b.box('stoneBeige', 0.6, 0, 0, 0.3, 0.42, 0.45); b.rbox('woodLight', 0, 0.42, 0, 1.7, 0.06, 0.5, 0.02)
      b.box('planter', 1.25, 0, 0, 0.5, 0.5, 0.5); b.sphere('leafTropical', 1.25, 0.75, 0, 0.32, 1, 0.9, 1, 1)
    }
  }

  // ---------------------------------------------------------------- pantry for the covered hall (open front)
  {
    const q = poly('pantry'), f = frame(q)
    let L = Math.min(5.2, f.L - 1), W = Math.min(3.2, f.W - 1)
    let cx = 0, cz = 0
    // largest spot for the kiosk inside the green, clear of the tower walls
    search: for (const s of [1, 0.9, 0.8]) for (let x = -f.L / 2; x <= f.L / 2; x += 0.5) for (let z = -f.W / 2; z <= f.W / 2; z += 0.5) {
      const ok = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].every(([a, c2]) => { const p = f.at(x + a * L * s / 2, z + c2 * W * s / 2); return pointInPoly(p, q) && clearTowers(p, 0.4) })
      if (ok) { cx = x; cz = z; L *= s; W *= s; break search }
    }
    const put = (x: number, z: number, rot = 0) => { const p = f.at(cx + x, cz + z); b.atAng(p[0], y, p[1], f.g + rot) }
    put(0, 0)
    b.box('travertine', 0, 0, 0, L, 0.05, W)
    b.box('wallPanel', 0, 0.05, -W / 2 + 0.06, L, 2.9, 0.12); for (const s of [-1, 1]) b.box('wallPanel', s * (L / 2 - 0.06), 0.05, 0, 0.12, 2.9, W)
    b.box('creamGRC', 0, 2.95, 0, L + 0.4, 0.22, W + 0.5); b.box('glowStrip', 0, 2.93, W / 2 + 0.2, L, 0.02, 0.03)
    put(0, -W / 2 + 0.5); counter(b, L - 0.6); b.box('whiteGloss', L / 2 - 0.9, 0.05, -0.1, 0.7, 1.9, 0.6)
    put(0, W / 2 - 0.35); b.box('stoneDark', 0, 0.05, 0, L - 1.6, 0.9, 0.5); b.box('marble', 0, 0.95, 0, L - 1.5, 0.04, 0.6)
    registerRoom('deck:pantry', { c: f.at(cx, cz), g: f.g, L, W, y })
  }

  // ---------------------------------------------------------------- amphitheatre / party lawn and stage
  {
    const A = ZJ.amphiArc, C = A.c as P2
    const ang = (p: number[]) => Math.atan2(p[1] - C[1], p[0] - C[0])
    // arc from the left extreme through the middle point to the right extreme
    let a0 = ang(A.pts[0]), am = ang(A.pts[1]), a1 = ang(A.pts[2])
    const unwrap = (a: number, ref: number) => { while (a - ref > Math.PI) a -= Math.PI * 2; while (a - ref < -Math.PI) a += Math.PI * 2; return a }
    a0 = unwrap(a0, am); a1 = unwrap(a1, am)
    const lo = Math.min(a0, a1), hi = Math.max(a0, a1)
    const ok = (p: P2) => onDeck(p, 0.9) && clearTowers(p, 1.2)
    const tiers = 6, r0 = 8.6, dr = 1.6
    for (let k = 0; k < tiers; k++) {
      const ra = r0 + k * dr, rb = ra + dr, rm = (ra + rb) / 2, h = 0.38 * (k + 1), dA = 0.9 / rm
      for (let a = lo; a < hi; a += dA) {
        const p0: P2 = [C[0] + Math.cos(a) * ra, C[1] + Math.sin(a) * ra], p1: P2 = [C[0] + Math.cos(a) * rb, C[1] + Math.sin(a) * rb]
        if (!ok(p0) || !ok(p1)) continue
        b.atAng(C[0] + Math.cos(a) * rm, y, C[1] + Math.sin(a) * rm, -a)
        const tw = rm * dA * 1.03
        b.box('stoneBeige', -dr / 2 + 0.25, 0, 0, 0.5, h, tw)                 // stone riser / seat edge
        b.box('woodLight', -dr / 2 + 0.25, h, 0, 0.5, 0.05, tw)                // timber seat
        b.box('glowStrip', -dr / 2 + 0.005, h - 0.1, 0, 0.01, 0.03, tw * 0.98)  // step light
        b.box('soil', 0.25, 0, 0, dr - 0.5, h - 0.04, tw); b.box('lawn', 0.25, h - 0.04, 0, dr - 0.5, 0.04, tw)
      }
    }
    // party lawn floor between stage and tiers gets festoon poles round its edge
    for (let a = lo; a <= hi + 1e-6; a += (hi - lo) / 5) {
      const p: P2 = [C[0] + Math.cos(a) * (r0 - 0.4), C[1] + Math.sin(a) * (r0 - 0.4)]; if (!ok(p)) continue
      b.atAng(p[0], y, p[1], 0); b.cyl('blackMetal', 0, 0, 0, 0.05, 3.6, 8)
      const a2 = a + (hi - lo) / 5, q: P2 = [C[0] + Math.cos(a2) * (r0 - 0.4), C[1] + Math.sin(a2) * (r0 - 0.4)]
      if (a2 <= hi + 1e-6 && ok(q)) for (let t = 0; t <= 1; t += 1 / 12) { b.atAng(p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t, 0); b.sphere('glowShade', 0, 3.5 - 0.5 * 4 * t * (1 - t), 0, 0.055, 1, 1.2, 1, 0) }
    }
    // stage at the sketch's stage, facing the middle of the arc: timber deck, curved shade canopy, speakers
    const S = ZJ.stage.c as P2, face = Math.atan2(C[1] + Math.sin(am) * 10 - S[1], C[0] + Math.cos(am) * 10 - S[0])
    b.atAng(S[0], y, S[1], -face)
    b.rbox('woodDark', 0, 0, 0, 5.0, 0.6, 7.0, 0.05); b.box('glowStrip', 2.51, 0.5, 0, 0.02, 0.03, 6.9)
    for (let k = 0; k < 3; k++) b.box('stoneBeige', 2.75 + k * 0.3, 0, 0, 0.3, 0.6 - (k + 1) * 0.15, 2.4)
    for (const s of [-1, 1]) { b.cyl('blackMetal', -2.2, 0.6, s * 3.2, 0.08, 4.2, 10); b.rbox('graphite', 1.6, 0.6, s * 3.0, 0.55, 1.4, 0.55, 0.04) }
    for (const s of [-1, 1]) b.cyl('blackMetal', 2.0, 0.6, s * 3.2, 0.07, 3.5, 10)
    { const g = new THREE.BoxGeometry(5.0, 0.1, 7.4); g.rotateZ(-0.14); g.translate(-0.1, 4.45, 0); b.push('canvas', g)
      const e = new THREE.BoxGeometry(5.0, 0.06, 0.12); for (const s of [-1, 1]) { const q = e.clone(); q.rotateZ(-0.14); q.translate(-0.1, 4.38, s * 3.66); b.push('bronze', q) } }
    b.box('woodDark', -2.4, 0.6, 0, 0.12, 3.6, 6.2)
    registerRoom('deck:amphi', { c: S, g: -face, L: 14, W: 10, y })
  }

  // ---------------------------------------------------------------- pools: Olympic, kids, jacuzzi (raised tiled rims)
  const rim = 0.45
  // travertine pool deck: a paved apron around each pool and under the poolside seating
  b.at(0, 0, 0)
  for (const [k, d] of [['pool', 2.0], ['kidspool', 1.6], ['jacuzzi', 1.4], ['poolseat', 0.3]] as [string, number][]) { const q = poly(k); b.push('travertine', cap(offsetPoly(q, -d), y + 0.012 + (k === 'poolseat' ? 0.004 : 0))) }
  const pool = (q: Poly, deep: boolean) => {
    b.at(0, 0, 0)
    b.push('poolTile', cap(q, y + 0.03)); b.push('water', cap(q, y + rim - 0.08))
    b.push('poolTile', wallRing(q, y, rim)); b.push('marble', wallRing(q, y + rim, 0.06))
    void deep
  }
  {
    const q = poly('pool'), f = frame(q)
    pool(q, true)
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y, p[1], f.g + rot) }
    const lanes = Math.max(4, Math.round(f.W / 2.0))
    for (let k = 1; k < lanes; k++) {
      const z = -f.W / 2 + (k * f.W) / lanes
      put(0, z); b.box('graniteBlack', 0, 0.04, 0, f.L - 3, 0.005, 0.22)
      for (let x = -f.L / 2 + 0.6; x <= f.L / 2 - 0.6; x += 0.32) b.sphere(Math.abs(x) > f.L / 2 - 5 ? 'flowerRed' : 'whiteGloss', x, rim - 0.06, z, 0.06, 1, 0.8, 1, 0)
    }
    for (let k = 0; k < lanes; k++) { const z = -f.W / 2 + ((k + 0.5) * f.W) / lanes; put(-f.L / 2 - 0.35, z); b.box('whiteGloss', 0, 0, 0, 0.5, rim + 0.3, 0.5) }
    for (const s of [-1, 1]) { put(f.L / 2 - 1.5, s * (f.W / 2 - 0.05)); for (const t of [-0.3, 0.3]) { const cv = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, rim - 0.6, t), new THREE.Vector3(0, rim + 0.7, t), new THREE.Vector3(0, rim + 0.6, t + s * 0)); void cv; b.cyl('chrome', 0, rim - 0.5, t, 0.025, 1.4, 8) } }
    registerRoom('deck:pool', { c: f.c, g: f.g, L: f.L, W: f.W, y })
  }
  pool(poly('kidspool'), false)
  {
    const q = poly('kidspool'), f = frame(q), p = f.at(0, 0)
    b.atAng(p[0], y + rim - 0.08, p[1], 0); b.sphere('kidsA', 0, 0.05, 0, 0.35, 1, 0.5, 1, 1); b.cyl('kidsB', 0, 0, 0, 0.08, 1.6, 10); b.sphere('kidsB', 0, 1.7, 0, 0.6, 1, 0.3, 1, 1)
  }
  {
    const q = poly('jacuzzi'); b.at(0, 0, 0)
    b.push('poolTile', cap(q, y + 0.03)); b.push('stoneDark', wallRing(q, y, 0.6)); b.push('marbleNero', wallRing(q, y + 0.6, 0.06)); b.push('water', cap(q, y + 0.52))
    const f = frame(q)
    for (let i = 0; i < 60; i++) { const p = f.at((r() - 0.5) * f.L * 0.7, (r() - 0.5) * f.W * 0.7); if (!pointInPoly(p, q)) continue; b.atAng(p[0], y + 0.53, p[1], 0); b.sphere('whiteGloss', 0, 0, 0, 0.04 + r() * 0.05, 1, 0.4, 1, 0) }
  }
  // poolside seating: loungers in a row, umbrellas, and the bench block at the pool's west end
  {
    const f = frame(poly('poolseat'))
    for (let x = -f.L / 2 + 1; x < f.L / 2 - 0.5; x += 1.9) { const p = f.at(x, 0); b.atAng(p[0], y, p[1], f.g + Math.PI / 2 + Math.PI); lounger(b) }
    for (let x = -f.L / 2 + 2.9; x < f.L / 2 - 1; x += 5.7) { const p = f.at(x, 1.3); b.atAng(p[0], y, p[1], 0); umbrella(b) }
    const s = frame(poly('seatbox'))
    for (let x = -s.L / 2 + 0.9; x < s.L / 2 - 0.5; x += 2.0) { const p = s.at(x, 0); b.atAng(p[0], y, p[1], s.g); b.box('stoneBeige', 0, 0, 0, 1.6, 0.42, 0.5); b.rbox('woodLight', 0, 0.42, 0, 1.7, 0.06, 0.52, 0.02) }
  }
  // artefact: bronze ribbon sculpture on a black granite plinth
  {
    const c = ZJ.artifact.c as P2
    b.atAng(c[0], y, c[1], 0); b.cyl('stoneBeige', 0, 0, 0, 1.4, 0.04, 32); b.box('graniteBlack', 0, 0.04, 0, 0.9, 0.7, 0.9)
    const g = new THREE.TorusKnotGeometry(0.55, 0.1, 180, 16, 2, 5); g.scale(1, 1.6, 1); g.translate(0, 0.74 + 1.0, 0); b.push('bronze', g)
    b.disc('glowDown', 0, 0.05, 0.6, 0.12, false)
  }
  // plantation strip
  {
    const q = poly('plantation'); b.at(0, 0, 0); b.push('planter', wallRing(q, y, 0.6)); b.push('soil', cap(q, y + 0.55))
    const f = frame(q)
    for (let x = -f.L / 2 + 0.5; x < f.L / 2; x += 0.9) { const p = f.at(x, 0); b.atAng(p[0], y + 0.55, p[1], 0); b.sphere(r() < 0.3 ? 'flowerRed' : 'leafTropical', 0, 0.35, 0, 0.45, 1, 0.9, 1, 1); b.cyl('leafLight', 0, 0, 0, 0.05, 0.6, 5) }
  }
  // kids play: rubber floor, play tower, swings, spring riders, low fence with a gate gap
  {
    const q = poly('kidsplay'), f = frame(q)
    flat('kidsFloor', q, 0.04)
    const put = (x: number, z: number, rot = 0) => { const p = f.at(x, z); b.atAng(p[0], y + 0.04, p[1], f.g + rot) }
    put(-f.L * 0.15, 0); kidsPlay(b)
    put(f.L * 0.22, -f.W * 0.2)
    for (const x of [-1.2, 1.2]) b.box('kidsA', x, 0, 0, 0.1, 2.3, 0.1); b.box('kidsA', 0, 2.25, 0, 2.6, 0.1, 0.1)
    for (const x of [-0.5, 0.5]) { b.box('blackMetal', x, 0.6, 0, 0.02, 1.65, 0.02); b.box('gymRubber', x, 0.55, 0, 0.45, 0.05, 0.2) }
    for (const [x, z, k] of [[f.L * 0.25, f.W * 0.22, 'kidsA'], [f.L * 0.1, f.W * 0.25, 'kidsB']] as [number, number, 'kidsA' | 'kidsB'][]) { put(x, z); b.cyl('blackMetal', 0, 0, 0, 0.05, 0.35, 8); b.sphere(k, 0, 0.6, 0, 0.28, 1.2, 0.8, 0.7) }
    b.at(0, 0, 0)
    for (let i = 0; i < q.length; i++) {
      if (i === 0) continue   // the first edge is the gate
      const a = q[i], c2 = q[(i + 1) % q.length], len = Math.hypot(c2[0] - a[0], c2[1] - a[1]), an = -Math.atan2(c2[1] - a[1], c2[0] - a[0])
      const g = new THREE.BoxGeometry(len, 0.08, 0.06); g.rotateY(an); g.translate((a[0] + c2[0]) / 2, y + 0.9, (a[1] + c2[1]) / 2); b.push('kidsB', g)
      for (let t = 0; t < len; t += 0.18) { const gg = new THREE.BoxGeometry(0.04, 0.9, 0.04); gg.translate(a[0] + (c2[0] - a[0]) * t / len, y + 0.45, a[1] + (c2[1] - a[1]) * t / len); b.push('whiteGloss', gg) }
    }
    registerRoom('deck:kids', { c: f.c, g: f.g, L: f.L, W: f.W, y })
  }
  // pool deck: timber deck with loungers and umbrellas; poolside lawn
  {
    const q = poly('pooldeck'), f = frame(q)
    flat('woodLight', q, 0.08); kerb(q, 0.08, 'woodDark')
    for (let x = -f.L / 2 + 1.3; x < f.L / 2 - 1; x += 1.9) for (const z of [-f.W / 4, f.W / 4]) { const p = f.at(x, z); if (!pointInPoly(p, q) || distToPoly(p, q) < 1.0) continue; b.atAng(p[0], y + 0.08, p[1], f.g + (z < 0 ? 0 : Math.PI)); lounger(b) }
    for (let x = -f.L / 2 + 2.3; x < f.L / 2 - 1; x += 4.5) { const p = f.at(x, 0); if (pointInPoly(p, q)) { b.atAng(p[0], y + 0.08, p[1], 0); umbrella(b) } }
    registerRoom('deck:pooldeck', { c: f.c, g: f.g, L: f.L, W: f.W, y })
  }
  {
    const f = frame(poly('poollawn'))
    for (const [x, z] of [[-f.L * 0.2, 0], [f.L * 0.15, -f.W * 0.1]] as [number, number][]) { const p = f.at(x, z); if (!onDeck(p, 1)) continue; b.atAng(p[0], y, p[1], f.g); for (const s of [-1, 1]) { b.atAng(p[0] + s * 0.9, y, p[1], f.g); b.sphere(s > 0 ? 'fabricAccent' : 'canvas', 0, 0.28, 0, 0.5, 1, 0.55, 1.1, 2) } }
  }

  // bollard lights along the main zones
  for (const k of ['skating', 'zen', 'theatre', 'kidsplay', 'pooldeck']) { const q = poly(k); for (let i = 0; i < q.length; i += 2) { const c = frame(q).c, p = q[i]; const d = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1; const o: P2 = [p[0] + (p[0] - c[0]) / d * 0.6, p[1] + (p[1] - c[1]) / d * 0.6]; if (onDeck(o, 0.4) && clearTowers(o, 0.4) && !deckZones().some((z) => pointInPoly(o, z))) bollard(o) } }

  b.at(0, 0, 0)
  root.add(b.build('DECK_Yogini', M))
  return root
}

/** where deck trees may go: on the lawn, clear of every zone except the green ones (hammock garden, poolside lawn) */
export const yoginiTreeOk = (p: P2) => {
  const hard = ['skating', 'zen', 'cafe', 'cowork', 'theatre', 'pantry', 'bbq', 'pool', 'kidspool', 'jacuzzi', 'pooldeck', 'kidsplay', 'poolseat', 'seatbox', 'plantation', 'reflex', 'seatsw']
  if (hard.some((k) => pointInPoly(p, poly(k)) || distToPoly(p, poly(k)) < 1.5)) return false
  const d = ZJ.dome; if (Math.hypot(p[0] - d.c[0], p[1] - d.c[1]) < 7.5) return false
  const s = ZJ.stage; if (Math.hypot(p[0] - s.c[0], p[1] - s.c[1]) < 5.5) return false
  const A = ZJ.amphiArc; if (Math.hypot(p[0] - A.c[0], p[1] - A.c[1]) < 19.5) return false
  const bb = ZJ.bubbler; if (Math.hypot(p[0] - bb.c[0], p[1] - bb.c[1]) < 2.5) return false
  const ar = ZJ.artifact; if (Math.hypot(p[0] - ar.c[0], p[1] - ar.c[1]) < 2.5) return false
  return true
}
