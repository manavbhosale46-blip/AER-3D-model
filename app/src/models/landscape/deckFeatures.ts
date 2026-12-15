import { registerRoom } from '../../cameras/roomCams'
import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import type { P2 } from '../../config/site'
import { Batch } from '../interiors/kit'
import { rng } from '../../utils/geometry'

/** Eco-deck floor OPT-1 items placed at (or nearest clear lawn to) their sheet labels: viewing deck pavilion,
 *  sculpture plaza and seating, viewing deck, outdoor yoga, kids play, flower garden. `ok` says whether a deck point
 *  is clear (lawn, not tower, pool, pool deck, jogging track or clubhouse). Each item has a rectangular footprint
 *  w x d, tried at every 15 degrees within 22 m of its label. */
export const buildDeckFeatures = (M: MaterialLib, y: number, ok: (p: P2) => boolean) => {
  const b = new Batch()
  const placed: string[] = [], centres: [number, number, number][] = []
  const taken = (q: P2) => centres.some(([x, z, r]) => Math.hypot(q[0] - x, q[1] - z) < r + 0.6)
  const fit = (name: string, p: P2, w: number, d: number): boolean => {
    const S: [number, number][] = [], nw = Math.ceil(w / 0.6), nd = Math.ceil(d / 0.6)
    for (let i = 0; i <= nw; i++) for (let j = 0; j <= nd; j++) S.push([-w / 2 + (w * i) / nw, -d / 2 + (d * j) / nd])
    for (let r = 0; r <= 22; r += 0.5) {
      const n = r ? Math.max(8, Math.round(r * 4)) : 1
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, c: P2 = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r]
        if (!ok(c) || taken(c)) continue
        for (let t = 0; t < 12; t++) {
          const g = (t * Math.PI) / 12, cs = Math.cos(g), sn = Math.sin(g)
          if (S.every(([x, z]) => { const q: P2 = [c[0] + x * cs + z * sn, c[1] - x * sn + z * cs]; return ok(q) && !taken(q) })) {
            registerRoom(name, { c: [c[0], c[1]], g, L: w, W: d, y }); b.atAng(c[0], y, c[1], g); placed.push(`${name} @ ${c[0].toFixed(1)},${c[1].toFixed(1)}`); centres.push([c[0], c[1], Math.hypot(w, d) / 2]); return true
          }
        }
      }
    }
    placed.push(`${name}: no clear spot`); return false
  }
  // viewing deck pavilion: timber pergola on stone piers, slatted roof, daybeds
  if (fit('pavilion', [-17.4, 42.4], 4.6, 3.4)) {
    b.box('deck', 0, 0, 0, 4.6, 0.15, 3.4)
    for (const [x, z] of [[-2.1, -1.5], [2.1, -1.5], [-2.1, 1.5], [2.1, 1.5]]) b.box('stoneBeige', x, 0.15, z, 0.3, 2.7, 0.3)
    b.box('woodLight', 0, 2.85, -1.5, 4.6, 0.22, 0.14); b.box('woodLight', 0, 2.85, 1.5, 4.6, 0.22, 0.14)
    for (let x = -2.2; x <= 2.21; x += 0.28) b.box('woodLight', x, 3.07, 0, 0.06, 0.16, 3.3)
    for (const sx of [-1.05, 1.05]) { b.rbox('woodLight', sx, 0.15, 0.5, 1.8, 0.32, 0.85, 0.04); b.rbox('linen', sx, 0.47, 0.5, 1.7, 0.13, 0.8, 0.05); b.rbox('fabricAccent', sx, 0.6, 0.82, 1.6, 0.36, 0.15, 0.06) }
    b.cyl('stoneBeige', 0, 0.15, -0.6, 0.38, 0.38, 24)
  }
  // sculpture plaza and seating: bronze knot sculpture on a granite plinth, benches either side
  if (fit('sculpture', [-19.1, 44.2], 4.2, 2.2)) {
    b.box('deck', 0, 0, 0, 4.2, 0.05, 2.2)
    b.cyl('graniteBlack', 0, 0.05, 0, 0.5, 0.55, 32)
    { const g = new THREE.TorusKnotGeometry(0.45, 0.09, 160, 16, 2, 3); g.scale(1, 1.5, 1); g.translate(0, 0.6 + 0.85, 0); b.push('bronze', g) }
    for (const sx of [-1.6, 1.6]) { b.rbox('stoneBeige', sx, 0.05, 0, 0.5, 0.4, 1.6, 0.05); b.box('woodLight', sx, 0.45, 0, 0.5, 0.05, 1.6) }
  }
  // viewing deck: timber platform with benches and a telescope
  if (fit('viewing deck', [22.9, 46.0], 3.4, 1.8)) {
    b.box('woodLight', 0, 0, 0, 3.4, 0.12, 1.8)
    b.box('leather', -0.8, 0.5, 0.3, 1.2, 0.08, 0.34); b.box('leather', 0.8, 0.5, 0.3, 1.2, 0.08, 0.34)
    for (const x of [-1.3, -0.3, 0.3, 1.3]) b.box('blackMetal', x, 0.12, 0.3, 0.05, 0.38, 0.05)
    b.cyl('blackMetal', 0, 0.12, -0.5, 0.04, 1.0, 8); b.cylX('blackMetal', 0, 1.15, -0.5, 0.07, 0.6, 12)
  }
  // outdoor yoga garden (client reference): timber tree canopies with LED rims and climbing vines, lit timber
  // platforms with mats and bolsters, bamboo light posts and tropical planting along the back
  const yoga = (L: number, W: number) => {
    const canopy = (x: number, z: number, R: number, h: number, seed: number) => {
      const rr = rng(seed), n = 18
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rr() * 0.1, c = Math.cos(a), sn = Math.sin(a)
        const cv = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x + c * 0.32, 0, z + sn * 0.32), new THREE.Vector3(x + c * 0.2, h * 0.62, z + sn * 0.2), new THREE.Vector3(x + c * R * 0.86, h, z + sn * R * 0.86))
        b.push('woodLight', new THREE.TubeGeometry(cv, 14, 0.035, 5, false))
        for (let k = 0; k < 7; k++) { const p = cv.getPoint(0.15 + rr() * 0.8); b.sphere(k % 3 ? 'leafLight' : 'leafTropical', p.x + (rr() - 0.5) * 0.12, p.y, p.z + (rr() - 0.5) * 0.12, 0.09 + rr() * 0.07, 1, 1.3, 1, 0) }
        if (i % 3 === 0) { const p = cv.getPoint(0.95), l = 0.8 + rr() * 1.2; b.cyl('trunk', p.x, p.y - l, p.z, 0.006, l, 3); for (let k = 0; k < 5; k++) b.sphere('leafLight', p.x, p.y - l * (k / 5), p.z, 0.07, 1, 1.4, 1, 0) }
      }
      b.cyl('woodLight', x, h, z, R, 0.1, 48); b.cyl('creamGRC', x, h + 0.1, z, R + 0.06, 0.12, 48, R - 0.2)
      { const t = new THREE.TorusGeometry(R + 0.02, 0.025, 6, 64); t.rotateX(Math.PI / 2); t.translate(x, h + 0.01, z); b.push('glowStrip', t) }
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; b.box('woodDark', x + Math.cos(a) * R * 0.5, h - 0.02, z + Math.sin(a) * R * 0.5, R * 0.95, 0.03, 0.04, -a) }
      b.cyl('planter', x, 0, z, 0.55, 0.35, 24); b.cyl('soil', x, 0.35, z, 0.5, 0.01, 20)
    }
    const platform = (x: number, z: number, w: number, d: number) => {
      b.rbox('woodLight', x, 0.04, z, w, 0.22, d, 0.03); b.box('glowStrip', x, 0.02, z + d / 2 - 0.02, w - 0.1, 0.03, 0.02); b.box('glowStrip', x, 0.02, z - d / 2 + 0.02, w - 0.1, 0.03, 0.02)
      for (const s of [-1, 1]) { b.box('graphite', x + s * w / 4, 0.265, z, 0.66, 0.012, 1.7); b.cylX('linen', x + s * w / 4, 0.36, z - 0.95, 0.09, 0.6) }
    }
    const bamboo = (x: number, z: number, seed: number) => { const rr = rng(seed); for (let i = 0; i < 7; i++) { const a = rr() * 6.3, q = rr() * 0.35, h = 0.6 + rr() * 1.3, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; b.cyl('woodLight', px, 0, pz, 0.055, h, 10); b.box('glowStrip', px, h - 0.35, pz + 0.05, 0.02, 0.2, 0.02); b.cyl('woodDark', px, h, pz, 0.058, 0.02, 10) } }
    b.box('deck', 0, 0, 0, L, 0.03, W)
    canopy(-L / 2 + 1.8, -W / 2 + 1.5, 2.0, 4.3, 3); canopy(L * 0.05, -W / 2 + 1.4, 2.3, 4.8, 5); canopy(L / 2 - 1.7, -W / 2 + 1.6, 1.9, 4.0, 9)
    platform(-L / 4 - 0.3, W / 2 - 1.5, 3.0, 2.0); platform(L / 4 + 0.3, W / 2 - 1.5, 3.0, 2.0); platform(0, -0.2, 2.6, 1.9)
    b.rbox('planter', 0, 0, -W / 2 + 0.35, L - 0.4, 0.45, 0.6, 0.04); b.box('soil', 0, 0.45, -W / 2 + 0.35, L - 0.6, 0.01, 0.5)
    { const rr = rng(77); for (let i = 0; i < 40; i++) { const x = -L / 2 + 0.5 + rr() * (L - 1), k = rr(); b.sphere(k < 0.15 ? 'flowerRed' : k < 0.6 ? 'leafTropical' : 'leafLight', x, 0.6 + rr() * 0.3, -W / 2 + 0.35 + (rr() - 0.5) * 0.3, 0.22 + rr() * 0.15, 1.3, 0.9, 1, 1) } }
    for (const [x, z, s] of [[-L / 2 + 3.6, -W / 2 + 0.9, 1], [L / 2 - 3.6, -W / 2 + 0.9, 2], [-L / 2 + 0.6, W / 2 - 0.6, 3], [L / 2 - 0.6, W / 2 - 0.6, 4]] as [number, number, number][]) bamboo(x, z, s)
  }
  if (fit('yoga garden', [8.0, 34.0], 11.0, 6.4)) yoga(11.0, 6.4)
  else if (fit('yoga garden', [17.3, 44.4], 8.0, 5.0)) yoga(8.0, 5.0)
  // kids play: rubber safety surface, slide tower, swings, spring riders
  if (fit('kids play', [-25.8, -39.3], 6.0, 4.0)) {
    b.box('kidsC', 0, 0, 0, 6.0, 0.04, 4.0)
    for (const [x, z] of [[-2.4, -1.4], [-1.0, -1.4], [-2.4, 0.0], [-1.0, 0.0]]) b.box('kidsA', x, 0.04, z, 0.1, 2.4, 0.1)
    b.box('kidsB', -1.7, 1.2, -0.7, 1.5, 0.1, 1.5); b.box('kidsB', -1.7, 2.44, -0.7, 1.6, 0.12, 1.6)
    { const g = new THREE.BoxGeometry(0.6, 0.06, 2.4); g.rotateX(-0.5); g.translate(-1.7, 0.66, 1.15); b.push('kidsA', g) }
    for (let k = 0; k < 5; k++) b.box('blackMetal', -1.7, 0.1 + k * 0.22, -1.55, 0.4, 0.04, 0.04)
    for (const x of [0.6, 2.4]) b.box('kidsC', x, 0.04, -1.2, 0.1, 2.2, 0.1)
    b.box('kidsA', 1.5, 2.2, -1.2, 1.9, 0.1, 0.1)
    for (const x of [1.1, 1.9]) { b.box('blackMetal', x, 0.55, -1.2, 0.02, 1.65, 0.02); b.box('gymRubber', x, 0.5, -1.2, 0.42, 0.05, 0.18) }
    for (const [x, k] of [[0.9, 'kidsA'], [2.1, 'kidsB']] as [number, 'kidsA' | 'kidsB'][]) { b.cyl('blackMetal', x, 0.04, 1.2, 0.05, 0.35, 8); b.sphere(k, x, 0.6, 1.2, 0.28, 1.2, 0.8, 0.7) }
  }
  // flower garden: three raised beds of mixed flowers
  if (fit('flower garden', [9.2, -35.6], 6.6, 1.3)) {
    const cols = ['kidsB', 'kidsA', 'linen', 'leafLight'] as const
    for (let k = 0; k < 3; k++) {
      const cx = -2.2 + k * 2.2
      b.rbox('planter', cx, 0, 0, 2.0, 0.4, 1.2, 0.08); b.box('soil', cx, 0.4, 0, 1.85, 0.02, 1.05)
      for (let i = 0; i < 24; i++) b.sphere(cols[(i + k) % 4], cx - 0.75 + (i % 6) * 0.3, 0.5 + (i % 3) * 0.05, -0.36 + Math.floor(i / 6) * 0.24, 0.11, 1, 0.7, 1, 1)
    }
  }
  b.at(0, 0, 0)
  const g = b.build('DECK_Features_EcoDeck_OPT1', M)
  g.userData = { placed, centres }
  return g
}
