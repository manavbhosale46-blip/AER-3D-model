import * as THREE from 'three'
import type { MaterialLib } from '../../materials/materials'
import type { P2, Poly } from '../../config/site'
import { SITE } from '../../config/site'
import DP from '../../config/deckPlan.json'
import { Batch, MK, lounger, sofa, armchair, coffeeTable, plant, chair, kidsPlay } from '../interiors/kit'
import { cap, pointInPoly, wallRing, rng, offsetPoly } from '../../utils/geometry'
import { registerRoom, registerArea, circlePoly } from '../../cameras/roomCams'

/** 6th floor E-deck landscape to the presentation "6TH FLOOR EDECK LAYOUT PLAN, RAM TOWER & SAI TOWER" (sheet 16),
 *  registered to the CAD walls (scale and rotation fitted, every wall within a few cm): lawns, jogging track loop,
 *  perimeter planter, swimming pool, kid's pool, timber pool deck, viewing deck, track side benches traced from the
 *  sheet colours (config/deckPlan.json, world metres); the labelled amenities (sculpture plaza and seating, viewing
 *  deck pavilion, outdoor yoga, outdoor seating, kid's play area, flower garden, community lawn, party lawn) are
 *  furnished at their labels. */
type PH = { outer: P2[]; holes: P2[][] }
type Item = { k: string; x: number; z: number; fx: number; fz: number; w?: number; d?: number; L?: number; W?: number }
const J = DP as unknown as { lawn: PH[]; track: PH[]; planter: PH[]; pool: PH[]; kidsPool: PH[]; poolDeck: PH[]; viewDeck: PH[]; items: Item[]; trees: P2[]; labels: Record<string, P2> }

const shape = (p: PH) => {
  const s = new THREE.Shape(); p.outer.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)))
  for (const h of p.holes) { const hp = new THREE.Path(); h.forEach(([x, z], i) => (i ? hp.lineTo(x, -z) : hp.moveTo(x, -z))); s.holes.push(hp) }
  return s
}
const capPH = (p: PH, y: number) => {
  const g = new THREE.ShapeGeometry(shape(p)); g.rotateX(-Math.PI / 2); g.translate(0, y, 0)
  const pos = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i))
  return g
}
const extrudePH = (p: PH, y0: number, h: number) => { const g = new THREE.ExtrudeGeometry(shape(p), { depth: h, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g }

/** points kept clear of deck furniture and trees */
export const deckPlanTreeOk = (p: P2) => {
  const hard = [...J.track, ...J.pool, ...J.kidsPool, ...J.poolDeck, ...J.viewDeck]
  if (hard.some((q) => pointInPoly(p, q.outer as Poly))) return false
  return J.items.every((i) => Math.hypot(p[0] - i.x, p[1] - i.z) > Math.max(i.w ?? 2, i.d ?? 2) / 2 + 1.5)
}

export const buildPlanDeck = (M: MaterialLib, y: number) => {
  const root = new THREE.Group(); root.name = 'DECK_Plan_Sheet16'
  const b = new Batch(); const r = rng(16)
  const put = (k: MK, g: THREE.BufferGeometry) => { b.at(0, 0, 0); b.push(k, g) }
  // ---------------------------------------------------------------- surfaces
  // light stone paving everywhere the sheet is unplanted (round the cores and the clubhouse)
  put('travertine', cap(SITE.deckLawn, y + 0.02))
  for (const p of J.lawn) put('lawn', capPH(p, y + 0.05))
  for (const p of J.track) { put('track', capPH(p, y + 0.07)); put('stoneBeige', wallRing(p.outer as Poly, y, 0.09)) }
  for (const p of J.planter) { put('planter', extrudePH(p, y, 0.5)); put('soil', capPH(p, y + 0.505)) }
  for (const p of [...J.poolDeck, ...J.viewDeck]) put('deckTimber', capPH(p, y + 0.09))
  // ---------------------------------------------------------------- pools: raised tiled basins with a honed marble coping
  const rim = 0.45
  for (const [p, kids] of [...J.pool.map((q) => [q, false] as const), ...J.kidsPool.map((q) => [q, true] as const)]) {
    const q = p.outer as Poly
    put('poolTile', cap(q, y + 0.1)); put('water', cap(q, y + rim - 0.07))
    put('poolTile', wallRing(q, y, rim)); put('marble', wallRing(offsetPoly(q, 0.18), y + rim - 0.02, 0.07))
    put('marble', wallRing(q, y + rim - 0.02, 0.07))
    put('glowStrip', wallRing(offsetPoly(q, -0.02), y + rim - 0.16, 0.03))
    if (kids) {
      const c = q.reduce((a, s) => [a[0] + s[0] / q.length, a[1] + s[1] / q.length], [0, 0])
      b.atAng(c[0], y + rim - 0.08, c[1], 0); b.cyl('kidsB', 0, 0, 0, 0.08, 1.8, 10); b.sphere('kidsA', 0, 1.9, 0, 0.75, 1, 0.3, 1, 1); b.sphere('kidsC', 0.9, 0.05, 0.6, 0.3, 1, 0.5, 1, 1)
    }
  }
  const info = J.items.find((i) => i.k === 'poolInfo')
  if (info && info.L && info.W) {
    // lane ropes, a feature water wall at the far end and ladders
    const g = Math.atan2(info.fx, info.fz), L = info.L, W = info.W
    const at = (s: number, n: number): P2 => [info.x + info.fx * s - info.fz * n, info.z + info.fz * s + info.fx * n]
    const lanes = Math.max(3, Math.round(W / 2.2))
    for (let k = 1; k < lanes; k++) {
      const n = -W / 2 + (k * W) / lanes, p = at(0, n)
      b.atAng(p[0], y + rim - 0.06, p[1], g)
      for (let s = -L / 2 + 0.8; s <= L / 2 - 0.8; s += 0.3) b.sphere(Math.abs(s) > L / 2 - 4 ? 'flowerRed' : 'whiteGloss', 0, 0, s, 0.055, 1, 0.8, 1, 0)
    }
    for (const sg of [-1, 1]) { const p = at(sg * (L / 2 - 1.6), W / 2 - 0.15); b.atAng(p[0], y, p[1], g); for (const t of [-0.28, 0.28]) b.cyl('chrome', 0, rim - 0.6, t, 0.025, 1.45, 8) }
    registerRoom('deck:pool', { c: [info.x, info.z], g: Math.atan2(-info.fz, info.fx), L, W, y })
  }
  // ---------------------------------------------------------------- items
  for (const it of J.items) {
    const { x, z, fx, fz } = it
    b.at(x, y + 0.09, z, fx, fz)
    switch (it.k) {
      case 'lounger': lounger(b); b.rbox('fabricAccent', 0, 0.42, -0.55, 0.4, 0.14, 0.22, 0.05); break
      case 'parasol':
        b.cyl('bronze', 0, 0, 0, 0.25, 0.12, 16); b.cyl('woodLight', 0, 0.12, 0, 0.035, 2.5, 8)
        { const g = new THREE.ConeGeometry(1.5, 0.5, 12, 1, true); g.translate(0, 2.6, 0); b.push('linen', g) }
        b.cyl('woodLight', 0.0, 0, 0.0, 0.22, 0.45, 16); break
      case 'parasolSet':
        b.cyl('woodLight', 0, 0, 0, 0.035, 2.5, 8); { const g = new THREE.ConeGeometry(1.6, 0.5, 12, 1, true); g.translate(0, 2.6, 0); b.push('canvas', g) }
        b.cyl('travertine', 0, 0, 0, 0.45, 0.72, 20); for (let k = 0; k < 3; k++) chair(b, Math.cos(k * 2.09) * 0.8, Math.sin(k * 2.09) * 0.8, Math.atan2(-Math.cos(k * 2.09), -Math.sin(k * 2.09)), 'linen'); break
      case 'trackBench': {
        const w = Math.min(it.w ?? 1.8, 2.2)
        b.rbox('stoneBeige', 0, 0, 0, w, 0.42, 0.5, 0.03); for (let s = -w / 2 + 0.06; s < w / 2; s += 0.09) b.box('woodLight', s, 0.42, 0, 0.07, 0.04, 0.5)
        b.box('glowStrip', 0, 0.02, 0.26, w - 0.1, 0.02, 0.01); break
      }
      case 'viewDeck': {
        // glass balustrade on the outer edges, daybeds facing out, a brass telescope and planters
        const L = it.L ?? 4, W = it.W ?? 4
        b.at(x, y + 0.09, z, fx, fz)
        b.box('glassRail', 0, 0, W / 2 - 0.05, L, 1.1, 0.03); b.box('bronze', 0, 1.1, W / 2 - 0.05, L, 0.05, 0.07)
        for (const s of [-1, 1]) { b.at(x + fz * s * 0.9, y + 0.09, z - fx * s * 0.9, fx, fz); b.rbox('woodLight', 0, 0, 0, 1.5, 0.35, 1.9, 0.04); b.rbox('linen', 0, 0.35, 0, 1.4, 0.14, 1.8, 0.06); b.rbox('fabricAccent', 0, 0.48, -0.75, 1.3, 0.4, 0.18, 0.07) }
        b.at(x, y + 0.09, z, fx, fz); b.cyl('bronze', 0, 0, W / 2 - 0.6, 0.03, 1.1, 8); b.cylX('brass', 0, 1.25, W / 2 - 0.6, 0.06, 0.7)
        for (const s of [-1, 1]) { b.box('planter', s * (L / 2 - 0.35), 0, -W / 2 + 0.35, 0.6, 0.6, 0.6); b.sphere('leafTropical', s * (L / 2 - 0.35), 1.0, -W / 2 + 0.35, 0.45, 1, 1.1, 1, 1) }
        break
      }
      case 'sculpturePlaza': {
        // circular granite plaza, a polished bronze sculpture on a plinth, curved stone and timber benches round it
        const R = (it.w ?? 4) / 2
        b.at(x, y + 0.06, z, fx, fz); b.disc('graniteBlack', 0, 0.01, 0, R, false); b.disc('travertine', 0, 0.02, 0, R - 0.25, false)
        b.cyl('stoneDark', 0, 0.02, 0, 0.55, 0.6, 24); b.cyl('glowStrip', 0, 0.6, 0, 0.56, 0.02, 24)
        const tk = new THREE.TorusKnotGeometry(0.42, 0.12, 90, 12, 2, 3); tk.translate(0, 1.35, 0); b.push('goldPolished', tk)
        for (let k = 0; k < 4; k++) {
          const a0 = (k / 4) * Math.PI * 2 + Math.PI / 4
          for (let s = -0.45; s <= 0.45; s += 0.15) { const a = a0 + s * 0.6, rr = R - 0.6; b.atAng(x + Math.cos(a) * rr, y + 0.06, z + Math.sin(a) * rr, Math.atan2(-Math.cos(a), -Math.sin(a))); b.box('stoneBeige', 0, 0, 0, 0.62, 0.42, 0.5); b.box('woodLight', 0, 0.42, 0, 0.6, 0.04, 0.48) }
        }
        registerArea('deck:sculpture', 'Sculpture Plaza & Seating', circlePoly([x, z], R), y - 1, y + 5, '6th floor amenity deck')
        break
      }
      case 'pavilion': {
        const w = it.w ?? 4, d = it.d ?? 3
        b.box('deckTimber', 0, 0, 0, w, 0.12, d)
        for (const [px, pz] of [[-w / 2 + 0.15, -d / 2 + 0.15], [w / 2 - 0.15, -d / 2 + 0.15], [-w / 2 + 0.15, d / 2 - 0.15], [w / 2 - 0.15, d / 2 - 0.15]]) b.box('stoneBeige', px, 0.12, pz, 0.25, 2.6, 0.25)
        b.box('woodLight', 0, 2.72, -d / 2 + 0.15, w, 0.2, 0.12); b.box('woodLight', 0, 2.72, d / 2 - 0.15, w, 0.2, 0.12)
        for (let s = -w / 2 + 0.1; s <= w / 2 - 0.05; s += 0.24) b.box('woodLight', s, 2.92, 0, 0.05, 0.14, d)
        for (const s of [-1, 1]) { b.rbox('woodLight', s * w / 4, 0.12, 0.1, w / 2 - 0.3, 0.3, d * 0.55, 0.04); b.rbox('linen', s * w / 4, 0.42, 0.1, w / 2 - 0.4, 0.13, d * 0.5, 0.05); b.rbox('fabricAccent', s * w / 4, 0.55, -d * 0.2, w / 2 - 0.5, 0.35, 0.14, 0.06) }
        for (let s = -w / 2 + 0.3; s < w / 2; s += 0.35) b.sphere('glowShade', s, 2.55, d / 2 - 0.15, 0.04, 1, 1, 1, 0)
        registerArea('deck:pavilion', 'Viewing Deck Pavilion', [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], y - 1, y + 5, '6th floor amenity deck')
        break
      }
      case 'yogaDeck': {
        const w = it.w ?? 5, d = it.d ?? 4
        b.rbox('deckTimber', 0, 0, 0, w, 0.18, d, 0.03); b.box('glowStrip', 0, 0.02, d / 2 + 0.005, w - 0.1, 0.02, 0.01)
        const cols: MK[] = ['sage', 'terracotta', 'fabricAccent', 'sageDark']
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) b.box(cols[(i + j) % 4], -w / 2 + w * (i + 0.5) / 3, 0.18, -d / 4 + j * d / 2, 0.62, 0.01, 1.8)
        for (const s of [-1, 1]) { b.cyl('ceramic', s * (w / 2 + 0.35), 0, -d / 2 + 0.3, 0.25, 0.5, 16); b.sphere('leafLight', s * (w / 2 + 0.35), 1.0, -d / 2 + 0.3, 0.45, 1, 1.2, 1, 1) }
        b.box('stoneBeige', 0, 0.18, -d / 2 + 0.2, 0.9, 0.05, 0.35); b.sphere('goldPolished', 0, 0.35, -d / 2 + 0.2, 0.12)   // singing bowl on a stone shelf
        registerArea('deck:yoga', 'Outdoor Yoga', [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], y - 1, y + 5, '6th floor amenity deck')
        break
      }
      case 'outdoorSeating': {
        const w = it.w ?? 6, d = it.d ?? 4
        b.plane('travertine', 0, 0.01, 0, w, d)
        for (const s of [-1, 1]) {
          b.at(x + fz * s * w / 4, y + 0.1, z - fx * s * w / 4, fx, fz)
          sofa(b, 2.0, 0.9, 'linen'); b.at(x + fz * s * w / 4 + fx * 1.15, y + 0.1, z - fx * s * w / 4 + fz * 1.15, fx, fz); coffeeTable(b, 1.0, 0.6, true)
          b.at(x + fz * s * w / 4 + fx * 2.1, y + 0.1, z - fx * s * w / 4 + fz * 2.1, -fx, -fz); armchair(b, 'sage')
          b.at(x + fz * s * (w / 4 + 1.6), y + 0.1, z - fx * s * (w / 4 + 1.6), fx, fz); b.cyl('woodLight', 0, 0, 0, 0.035, 2.5, 8); { const g = new THREE.ConeGeometry(1.5, 0.45, 12, 1, true); g.translate(0, 2.6, 0); b.push('canvas', g) }
        }
        registerArea('deck:seating', 'Outdoor Seating', [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], y - 1, y + 5, '6th floor amenity deck')
        break
      }
      case 'kidsPlay': {
        const w = it.w ?? 4.5, d = it.d ?? 4
        b.rslab('kidsFloor', 0, 0, 0, w, 0.04, d, 0.6)
        b.at(x - fx * 0.2, y + 0.13, z - fz * 0.2, fx, fz); kidsPlay(b)
        b.at(x, y + 0.13, z, fx, fz)
        // a little tower with a slide and a swing frame
        b.box('kidsA', -w / 2 + 0.7, 0, -d / 2 + 0.7, 0.9, 1.2, 0.9); b.box('kidsC', -w / 2 + 0.7, 1.2, -d / 2 + 0.7, 1.0, 0.08, 1.0)
        { const g = new THREE.BoxGeometry(0.5, 0.05, 1.8); g.rotateX(0.62); g.translate(-w / 2 + 0.7, 0.62, -d / 2 + 1.85); b.push('kidsB', g) }
        for (const s of [-1, 1]) b.box('blackMetal', w / 2 - 0.5 + s * 0.6, 0, -d / 2 + 0.5, 0.06, 2.0, 0.06)
        b.box('blackMetal', w / 2 - 0.5, 2.0, -d / 2 + 0.5, 1.3, 0.06, 0.06); for (const s of [-0.25, 0.25]) { b.box('chrome', w / 2 - 0.5 + s, 0.9, -d / 2 + 0.5, 0.01, 1.1, 0.01); b.box('kidsC', w / 2 - 0.5 + s, 0.85, -d / 2 + 0.5, 0.35, 0.04, 0.18) }
        registerArea('deck:kidsplay', "Kid's Play Area", [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], y - 1, y + 5, '6th floor amenity deck')
        break
      }
      case 'flowerGarden': {
        const w = it.w ?? 5, d = it.d ?? 2.5
        const cols: MK[] = ['flowerRed', 'kidsA', 'kidsC', 'leafLight']
        for (let i = 0; i < 3; i++) {
          const zc = -d / 2 + d * (i + 0.5) / 3
          b.rbox('stoneBeige', 0, 0, zc, w, 0.35, d / 3 - 0.2, 0.05); b.box('soil', 0, 0.35, zc, w - 0.1, 0.01, d / 3 - 0.3)
          for (let s = -w / 2 + 0.2; s < w / 2 - 0.1; s += 0.22) b.sphere(cols[Math.floor(r() * 3)], s, 0.42 + r() * 0.06, zc + (r() - 0.5) * (d / 3 - 0.4), 0.11, 1, 0.8, 1, 0)
        }
        registerArea('deck:flower', 'Flower Garden', [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], y - 1, y + 5, '6th floor amenity deck')
        break
      }
      case 'communityLawn': {
        // open lawn: a pair of teak benches and lantern bollards
        for (const s of [-1, 1]) { b.at(x + fz * s * 2.0, y + 0.05, z - fx * s * 2.0, fx, fz); b.rbox('woodLight', 0, 0.4, 0, 1.8, 0.05, 0.5, 0.02); b.box('woodLight', 0, 0.45, -0.22, 1.8, 0.45, 0.04); for (const t of [-0.8, 0.8]) b.box('blackMetal', t, 0, 0, 0.05, 0.4, 0.45) }
        registerArea('deck:community', 'Community Lawn', circlePoly([x, z], 6), y - 1, y + 5, '6th floor amenity deck')
        break
      }
      case 'partyLawn': {
        // festoon poles round the label, a timber bar cart and two lounge sets
        const R = 4.5
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.atAng(x + Math.cos(a) * R, y + 0.05, z + Math.sin(a) * R, 0); b.cyl('blackMetal', 0, 0, 0, 0.05, 3.4, 8) }
        for (let k = 0; k < 6; k++) {
          const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2
          for (let t = 0.08; t < 1; t += 0.12) { const a = a0 + (a1 - a0) * t, sag = 0.5 * Math.sin(t * Math.PI); b.atAng(x + Math.cos(a) * R * (1 - 0.02 * Math.sin(t * Math.PI)), y + 0.05, z + Math.sin(a) * R, 0); b.sphere('glowShade', 0, 3.3 - sag, 0, 0.06, 1, 1.2, 1, 0) }
        }
        b.at(x, y + 0.05, z, fx, fz); b.rbox('woodLight', 0, 0, -1.5, 2.0, 1.05, 0.6, 0.03); b.box('marble', 0, 1.05, -1.5, 2.1, 0.04, 0.65)
        for (const s of [-1, 1]) { b.at(x + fz * s * 2.2, y + 0.05, z - fx * s * 2.2 , fx, fz); sofa(b, 1.8, 0.85, 'linen'); b.at(x + fz * s * 2.2 + fx * 1.0, y + 0.05, z - fx * s * 2.2 + fz * 1.0, fx, fz); coffeeTable(b, 0.9, 0.55, true) }
        registerArea('deck:party', 'Party Lawn', circlePoly([x, z], 7), y - 1, y + 5, '6th floor amenity deck')
        break
      }
      default: break
    }
  }
  // areas from the sheet labels
  for (const [k, l] of [['pool', 'Swimming Pool'], ['pooldeck', 'Pool Deck'], ['kidspool', "Kid's Pool"], ['viewdeck', 'Viewing Deck']] as [string, string][]) {
    const c = J.labels[k]; if (c) registerArea(`deck:${k}`, l, circlePoly(c, 5), y - 1, y + 5, '6th floor amenity deck')
  }
  root.add(b.build('DECK_Plan_Sheet16', M))
  return root
}

/** trees and palms on the sheet's lawns */
export const deckPlanTrees = () => J.trees
void plant
