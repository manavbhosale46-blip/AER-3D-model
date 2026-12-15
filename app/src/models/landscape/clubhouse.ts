import * as THREE from 'three'
import { SITE } from '../../config/site'
import type { P2, Poly } from '../../config/site'
import { EDECK_6_FL, EDECK_FTF, E7_FTF } from '../../config/levels'
import type { MaterialLib } from '../../materials/materials'
import { cap, wallRing, edges, merge, mesh, orientedBox, pointInPoly, distToPoly, offsetPoly } from '../../utils/geometry'
import * as AR from '../interiors/amenityRooms'
import { Batch, sofa, coffeeTable, pendant, curtains, lounger, plant, armchair, ttTable, poolTable, cardTable } from '../interiors/kit'

/** Eco-deck clubhouse (Eco-deck floor OPT-1: gym / spa / sauna double ht, readers lounge, entrance lobby,
 *  banquet hall double ht, indoor games, business centre), restyled to the client's clubhouse references:
 *  a beige textured stone frame (thick roof fascia and piers), deep timber soffits with downlights, black slim
 *  mullions and full height clear glass, a mezzanine gym behind a frameless glass balustrade over a double height
 *  lounge, cluster pendants and timber slat screens; outside, curtained cabanas, loungers and outdoor sofas on the
 *  lawn. Two E-deck storeys, +20.90 to +28.60, outside the tower plates. */
export const buildClubhouse = (M: MaterialLib, clearOutside: (p: P2) => boolean = () => true) => {
  const X = SITE as unknown as { deckClubhouse: Poly[]; deckBanquet: Poly }
  const g = new THREE.Group(); g.name = 'DECK_CLUBHOUSE'
  const y0 = EDECK_6_FL, y1 = y0 + EDECK_FTF, y2 = y1 + E7_FTF  // +20.90, +25.10, +28.60
  const parts = X.deckClubhouse ?? []
  const banq = X.deckBanquet
  const inBanq = (p: P2) => !!banq && (pointInPoly(p, banq) || distToPoly(p, banq) < 0.4)
  const inClub = (p: P2) => parts.some((q) => pointInPoly(p, q))
  // indoor games: the lobe of the main clubhouse beyond the banquet hall's north west side (Eco-deck sheet: INDOOR GAMES)
  const main = parts.find((q) => pointInPoly([-13, -19], q))
  const bc = banq ? (banq.reduce((a, p) => [a[0] + p[0] / banq.length, a[1] + p[1] / banq.length], [0, 0]) as P2) : ([0, 0] as P2)
  const side = (p: P2) => { if (!banq) return 1; const a = banq[2], c = banq[3], cr = (q: P2) => (c[0] - a[0]) * (q[1] - a[1]) - (c[1] - a[1]) * (q[0] - a[0]); return (cr(p) * Math.sign(cr(bc))) / Math.hypot(c[0] - a[0], c[1] - a[1]) }
  const inGames = (p: P2) => !!main && pointInPoly(p, main) && side(p) < -0.6
  const lounges: P2[] = []
  const G: Record<string, THREE.BufferGeometry[]> = {}
  const put = (k: string, geo: THREE.BufferGeometry) => { (G[k] ??= []).push(geo) }
  const b = new Batch()
  const OH = 1.6  // roof overhang

  // the building itself (connector between the towers: gym / indoor games, double height banquet) is built from the
  // CAD E-deck plans in models/interiors/edeckCad.ts; this keeps the outdoor cabanas and lounges round it
  // ---- outside on the deck: curtained cabanas with daybeds, outdoor sofas, loungers facing the lawn
  {
    const main = parts.reduce((a, q) => (q.length > a.length ? q : a), [] as unknown as Poly)
    let placed = 0
    for (const e of main.length ? edges(main) : []) {
      if (e.len < 7) continue
      for (let s = 3.5; s < e.len - 3; s += 9) {
        const x = e.a[0] + e.tx * s + e.nx * (OH + 4.2), z = e.a[1] + e.ty * s + e.ny * (OH + 4.2)
        const p: P2 = [x, z]
        if (inClub(p) || parts.some((q) => distToPoly(p, q) < OH + 2.2) || !clearOutside(p) || !clearOutside([x + e.nx * 2, z + e.ny * 2]) || !clearOutside([x - e.tx * 2, z - e.ty * 2]) || !clearOutside([x + e.tx * 2, z + e.ty * 2])) continue
        b.at(x, y0 + 0.06, z, e.nx, e.ny)
        if (placed % 2 === 0) {
          // cabana: 3.0 x 3.0 timber frame, white canopy, sheer curtains tied back, daybed with cushions
          for (const [cx, cz] of [[-1.45, -1.45], [1.45, -1.45], [-1.45, 1.45], [1.45, 1.45]]) b.box('woodLight', cx, 0, cz, 0.1, 2.6, 0.1)
          b.box('woodLight', 0, 2.55, -1.45, 3.0, 0.12, 0.1); b.box('woodLight', 0, 2.55, 1.45, 3.0, 0.12, 0.1)
          b.box('woodLight', -1.45, 2.55, 0, 0.1, 0.12, 3.0); b.box('woodLight', 1.45, 2.55, 0, 0.1, 0.12, 3.0)
          b.box('linen', 0, 2.67, 0, 3.1, 0.06, 3.1)
          for (const sx of [-1, 1]) { b.at(x + e.tx * sx * 1.45 - e.nx * 0.0, y0 + 0.06, z + e.ty * sx * 1.45, e.tx, e.ty); curtains(b, 2.8, 2.45) }
          b.at(x - e.nx * 1.45, y0 + 0.06, z - e.ny * 1.45, e.nx, e.ny); curtains(b, 2.8, 2.45)
          b.at(x, y0 + 0.06, z, e.nx, e.ny)
          b.rbox('woodLight', 0, 0.1, -0.2, 2.2, 0.28, 2.0, 0.04); b.rbox('linen', 0, 0.38, -0.2, 2.1, 0.16, 1.9, 0.06)
          for (const cx of [-0.6, 0, 0.6]) b.rbox('fabricAccent', cx, 0.54, -1.0, 0.5, 0.4, 0.16, 0.06)
          for (const sx of [-1, 1]) { b.at(x + e.tx * sx * 2.6 + e.nx * 0.5, y0 + 0.06, z + e.ty * sx * 2.6 + e.ny * 0.5, e.nx, e.ny); lounger(b) }
        } else {
          // outdoor sofa set round a low table under a large shade umbrella
          b.at(x - e.nx * 0.9, y0 + 0.06, z - e.ny * 0.9, e.nx, e.ny); sofa(b, 2.6, 0.95, 'linen')
          b.at(x + e.nx * 0.4, y0 + 0.06, z + e.ny * 0.4, e.nx, e.ny); coffeeTable(b, 1.2, 0.7, false)
          for (const sx of [-1, 1]) { b.at(x + e.tx * sx * 1.8 + e.nx * 0.4, y0 + 0.06, z + e.ty * sx * 1.8 + e.ny * 0.4, -e.tx * sx, -e.ty * sx); armchair(b, 'linen') }
          b.at(x + e.nx * 0.4 + e.tx * 2.6, y0 + 0.06, z + e.ny * 0.4 + e.ty * 2.6); plant(b, 1.3, 0.45)
        }
        placed++
      }
    }
  }
  const add = (n: string, k: string, m: THREE.Material, cast = true) => { if (G[k]?.length) g.add(mesh(n, merge(G[k]), m, cast)) }
  add('CLUB_Floor', 'floor', M.marbleFloor, false)
  add('CLUB_Banquet_Carpet', 'carpet', M.carpet, false)
  add('CLUB_Glazing', 'glass', M.retailGlass, false)
  add('CLUB_Mullions_Black', 'mull', M.blackMetal)
  add('CLUB_Stone_Frame', 'stone', M.stoneBeige)
  add('CLUB_Timber_Soffit', 'soffit', M.louvreWood, false)
  add('CLUB_Roof_Garden', 'green', M.lawn, false)
  add('CLUB_Roof_Parapet', 'rail', M.glassRail, false)
  add('CLUB_Mezzanine', 'mezz', M.marbleFloor)
  add('CLUB_Timber_Slats', 'wood', M.louvreWood)
  add('CLUB_Mezzanine_Glass', 'railG', M.glassRail, false)
  g.add(b.build('CLUB_Furniture', M))
  g.userData = { kind: 'landscape', source: 'Eco-deck floor OPT-1 (speckled indoor zone), heights from the CAD FSI table; styling to the client clubhouse references' }
  return g
}
