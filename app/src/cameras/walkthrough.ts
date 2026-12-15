import { SITE } from '../config/site'
import { centroid } from '../utils/geometry'
import type { LightMode } from '../materials/materials'
import { TOUR } from './tour'

type V3 = [number, number, number]
export interface Cam { pos: V3; target: V3; fov: number }
export interface Shot {
  id: string
  seconds: number
  mode: LightMode
  title: string
  sub?: string
  isolate?: { tower: 'RAM' | 'SAI'; id: string }
  context?: boolean
  explode?: (u: number) => number
  cam: (u: number) => Cam
}

const ram = centroid(SITE.ramPlate), sai = centroid(SITE.saiPlate)
const mid: [number, number] = [(ram[0] + sai[0]) / 2, (ram[1] + sai[1]) / 2]
const ease = (u: number) => u * u * (3 - 2 * u)
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const lv = (a: V3, b: V3, u: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]
const orbit = (cx: number, cz: number, r: number, deg: number, y: number): V3 => [cx + r * Math.cos((deg * Math.PI) / 180), y, cz + r * Math.sin((deg * Math.PI) / 180)]

/** Slow camera move on a tour stop: dolly forward `dist` metres from the stop position along the view,
 *  while the view pans by `pan` degrees (centred on the stop's own framing). */
const move = (id: string, dist: number, pan = 0, rise = 0) => (u: number): Cam => {
  const s = TOUR.find((t) => t.id === id)!
  const e = ease(u)
  const d: V3 = [s.target[0] - s.pos[0], s.target[1] - s.pos[1], s.target[2] - s.pos[2]]
  const hl = Math.hypot(d[0], d[2]), dx = d[0] / hl, dz = d[2] / hl
  const pos: V3 = [s.pos[0] + dx * dist * e, s.pos[1] + rise * e, s.pos[2] + dz * dist * e]
  const a = ((pan * (e - 0.5)) * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a)
  const tx = d[0] * c - d[2] * sn, tz = d[0] * sn + d[2] * c
  return { pos, target: [pos[0] + tx, s.target[1] + rise * e, pos[2] + tz], fov: s.fov }
}

/** Walkthrough storyboard, led by the interiors. Every shot is a pure function of u in [0, 1], so frames are reproducible. */
export const SHOTS: Shot[] = [
  { id: 'aerial', seconds: 6, mode: 'evening', title: 'Ram Tower and Sai Tower', sub: 'A walk through the homes and amenities',
    cam: (u) => { const e = ease(u); return { pos: orbit(mid[0], mid[1], 300, lerp(140, 118, e), lerp(170, 130, e)), target: [mid[0], 60, mid[1]], fov: 34 } } },
  // arrival
  { id: 'drive', seconds: 5, mode: 'day', title: 'Driveway and drop off', sub: 'Ground floor arrival', cam: move('t_drive', 4, 6) },
  { id: 'foyer', seconds: 5, mode: 'day', title: 'Ram entrance lobby', sub: 'Double height, ground floor', cam: move('t_foyer', 2.2, -8) },
  { id: 'lobby', seconds: 6, mode: 'day', title: 'Sai entrance lobby', sub: 'Double height, ground floor', cam: move('t_lobby', 2.5, 14) },
  { id: 'lift', seconds: 4, mode: 'day', title: 'Lift lobby', sub: 'Ground floor core', cam: move('t_lift', 0.6, 0) },
  { id: 'parking', seconds: 5, mode: 'day', title: 'Podium parking', sub: 'Five parking levels', cam: move('t_parking', 4, 10) },
  // amenities
  { id: 'lounge', seconds: 5, mode: 'day', title: "Reader's lounge", sub: '7th floor E-deck', cam: move('t_lounge', 2.5, -10) },
  { id: 'creche', seconds: 4, mode: 'day', title: 'Creche', sub: '7th floor E-deck', cam: move('t_creche', 1.5, 8) },
  { id: 'spa', seconds: 5, mode: 'day', title: 'Spa', sub: 'Male and female spa suites', cam: move('t_spa', 2.5, 0) },
  { id: 'banquet', seconds: 5, mode: 'evening', title: 'Banquet hall', sub: 'Double height celebration space', cam: move('t_banquet', 3, -8) },
  { id: 'gym', seconds: 5, mode: 'day', title: 'Gymnasium', sub: 'Cardio and strength across two levels', cam: move('t_gym', 3, 6) },
  { id: 'games', seconds: 4, mode: 'day', title: 'Indoor games', sub: 'Table tennis, pool and cards', cam: move('t_games', 2.5, -6) },
  { id: 'pool', seconds: 6, mode: 'day', title: 'Olympic pool', sub: '6th floor deck', cam: move('t_pool', 4, 12) },
  // residence
  { id: 'living', seconds: 7, mode: 'day', title: '3BHK residence, west wing', sub: '20th floor living and dining', cam: move('t_living', 1.6, -8) },
  { id: 'view', seconds: 8, mode: 'day', title: 'Mangrove views', sub: 'From the 3BHK deck, looking west', cam: move('t_view', 0.6, 36) },
  { id: 'bedroom', seconds: 4, mode: 'day', title: 'Master bedroom', sub: '20th floor, west wing', cam: move('t_bedroom', 1.4, 10) },
  { id: 'toplobby', seconds: 4, mode: 'day', title: 'Top floor lift lobby', sub: '36th floor', cam: move('t_toplobby', 0.8, 0) },
  { id: 'terrace', seconds: 6, mode: 'evening', title: 'Terrace pool and garden', sub: 'Sky level amenities', cam: move('t_terrace', 2.5, 14, 0.4) },
  // close
  { id: 'night', seconds: 7, mode: 'night', title: 'After dark',
    cam: (u) => { const e = ease(u); return { pos: orbit(mid[0], mid[1], 290, lerp(60, 95, e), lerp(110, 140, e)), target: [mid[0], 62, mid[1]], fov: 36 } } },
  { id: 'end', seconds: 6, mode: 'evening', title: 'Ram Tower and Sai Tower', sub: 'H. Rishabraj', context: false,
    cam: (u) => { const e = ease(u); return { pos: lv([ram[0] - 120, 12, ram[1] + 150], [ram[0] - 170, 40, ram[1] + 230], e), target: [mid[0] + 4, 66, mid[1]], fov: 44 } } },
]
void sai
