import D from '../config/interiors.json'
import { FRONTS } from '../models/interiors/dropoff'
import { RAM, SAI } from '../config/towers'
import { EDECK_6_FL, PODIUM_FTF } from '../config/levels'
import type { CamPreset } from './presets'
import type { LightMode } from '../materials/materials'
import { ROOM_CAMS, roomPt } from './roomCams'

/** Interior tour stops (eye height 1.6 m), computed from the same placement data as the interiors. */
type V2 = [number, number]
type V3 = [number, number, number]
interface Rect { c: V2; ax: V2; L: number; W: number }
const fr = (f: Rect) => { const n: V2 = [-f.ax[1], f.ax[0]]; return { ...f, n, P: (s: number, t: number): V2 => [f.c[0] + f.ax[0] * s + n[0] * t, f.c[1] + f.ax[1] * s + n[1] * t] } }
const fl = (id: string) => RAM.levels.find((l) => l.id === id)!.fl
const v3 = (p: V2, y: number): V3 => [p[0], y, p[1]]

export interface TourStop extends CamPreset { group: 'Arrival' | 'Amenities' | 'Deck' | 'Residence'; mode?: LightMode; note: string; /** false: kept for the guided tour and walk spawns but not listed in the menu */ menu?: boolean }

const W = D.wings as unknown as Record<string, Rect>
const NW = fr(W.NW), NE = fr(W.NE), SW = fr(W.SW), SE = fr(W.SE)
const e6 = fl('RAM_E6') + 0.22, r20 = fl('RAM_R20') + 0.22, r29 = fl('RAM_R36') + 0.22, ter = fl('RAM_TER') + 0.47
const FR = FRONTS[0], FS = FRONTS[1]
const L3 = (f: typeof FR, s: number, d: number, y: number): V3 => { const p = f.P(s, d); return [p[0], y, p[1]] }
const lift = D.liftTop as V2
const rooms = Object.fromEntries((D.flat3bhk as unknown as (Rect & { name: string })[]).map((r) => [r.name, fr(r)]))
const LV = rooms.living, B1 = rooms.bed1
const pool = fr(D.deckPool as Rect), tpool = fr(D.terrace.pool as Rect)
const car = D.carsPodium[Math.floor(D.carsPodium.length / 2)]
const carN: V2 = [-car.ax[1], car.ax[0]]
const p1 = PODIUM_FTF + 2.9 + 0.3   // parking interior is on podium 2 (podium 1 is pierced by the double height lobby)


/** a stop framing a room fitted at build time (ROOM_CAMS); before the model is built it falls back to the sheet label */
type StopBase = Omit<TourStop, 'pos' | 'target'>
const inside = (r: RoomCamT) => ({ pos: v3(roomPt(r, r.L / 2 - 0.6, r.W / 2 - 0.5), r.y + 1.6), target: v3(roomPt(r, -r.L / 2, -r.W * 0.15), r.y + 0.9) })
const hall = (r: RoomCamT) => ({ pos: v3(roomPt(r, -r.L / 2 + 1.9, r.W * 0.3), r.y + 2.3), target: v3(roomPt(r, r.L / 2, -r.W * 0.05), r.y + 2.0) })   // buffet end looking at the stage
const outside = (r: RoomCamT) => ({ pos: v3(roomPt(r, r.L / 2 + 2.5, r.W / 2 + 3.2), r.y + 1.75), target: v3(roomPt(r, 0, 0), r.y + 0.9) })
type RoomCamT = (typeof ROOM_CAMS)[string]
const roomStop = (s: StopBase, name: string, label: V2, y: number, view: (r: RoomCamT) => { pos: V3; target: V3 }): TourStop => {
  const get = () => view(ROOM_CAMS[name] ?? { c: label, g: 0, L: 8, W: 5, y })
  return { ...s, get pos() { return get().pos }, get target() { return get().target } } as TourStop
}
const sai6 = SAI.levels.find((l) => l.id === 'SAI_E6')!.fl + 0.22

export const TOUR: TourStop[] = [
  { group: 'Arrival', id: 't_drive', label: 'Driveway and drop off', note: 'CAD ground floor: drop off court under the podium between the Ram and Sai double height lobbies, island in the 7.50 m loop, open to the 9.00 m CFO driveway', pos: L3(FR, FR.L * 0.6, 7.4, 1.55), target: L3(FR, FR.L * 0.05, 4.2, 1.8), fov: 50 },
  { group: 'Arrival', id: 't_foyer', label: 'Ram entrance lobby', note: "CAD: double height entrance lobby 75'-9\" x 33'-6\"", pos: L3(FR, FR.L * 0.08, -1.2, 1.7), target: L3(FR, FR.L * 0.6, -8.5, 2.4), fov: 68 },
  { group: 'Arrival', id: 't_lobby', label: 'Sai entrance lobby', note: "CAD: double height entrance lobby 62'-2\" x 33'-11\"", pos: L3(FS, FS.L * 0.92, -1.2, 1.7), target: L3(FS, FS.L * 0.4, -8.5, 2.4), fov: 68 },
  { group: 'Arrival', id: 't_lift', label: 'Lift', menu: false, note: 'p26 and p31 lift core', pos: [lift[0], 1.9, lift[1] - 0.75], target: [lift[0] + 0.2, 1.6, lift[1] + 5], fov: 72 },
  { group: 'Arrival', id: 't_parking', label: 'Parking podium', note: 'p27 typical podium, car positions read from the plan', pos: [car.p[0] + car.ax[0] * 5.2, p1 + 1.6, car.p[1] + car.ax[1] * 5.2], target: [car.p[0] + car.ax[0] * 5.2 + carN[0] * 14, p1 + 1.0, car.p[1] + car.ax[1] * 5.2 + carN[1] * 14], fov: 70 },
  roomStop({ group: 'Amenities', id: 't_lounge', label: "Reader's lounge (7th)", note: "CAD 7th E-deck, Ram east wing: READER'S LOUNGE", fov: 72 }, "e7:READER'S LOUNGE:0", [12.8, 6.8], e6 + 4.2, inside),
  roomStop({ group: 'Amenities', id: 't_creche', label: 'Creche (7th)', note: 'CAD 7th E-deck, Ram west wing: creche', fov: 74 }, 'e7:CRECHE:0', [-4.7, 5.3], e6 + 4.2, inside),
  roomStop({ group: 'Amenities', id: 't_spa', label: 'Spa massage room (6th)', note: 'CAD 6th E-deck, Ram: male and female spa, steam, sauna, massage, lockers', fov: 92 }, 'e6:MASSAGE:0', [-1, 5.4], e6, inside),
  // 6th floor deck, presentation sheet 16 (6TH FLOOR EDECK LAYOUT PLAN)
  { group: 'Deck', id: 't_pool', label: 'Swimming pool', note: 'Sheet 16: swimming pool, timber pool deck with loungers and parasols, kid\'s pool', pos: [-14.57, e6 + 2.2, 12.56], target: [-25.88, e6 + 0.4, -11.82], fov: 66 },
  { group: 'Deck', id: 't_sculpture', label: "Sculpture plaza & viewing deck pavilion", note: "Sheet 16: sculpture plaza and seating, viewing deck pavilion", pos: [-14.79, e6 + 2.2, 34.51], target: [-16.72, e6 + 0.6, 42.27], fov: 66 },
  { group: 'Deck', id: 't_yoga', label: "Outdoor yoga", note: "Sheet 16: outdoor yoga deck", pos: [17.07, e6 + 2.2, 27.37], target: [21.58, e6 + 0.6, 33.98], fov: 66 },
  { group: 'Deck', id: 't_seating', label: "Outdoor seating", note: "Sheet 16: outdoor seating", pos: [11.08, e6 + 2.2, 15.73], target: [15.98, e6 + 0.6, 22.05], fov: 66 },
  { group: 'Deck', id: 't_party', label: "Party lawn & community lawn", note: "Sheet 16: party lawn and community lawn inside the jogging track", pos: [-0.01, e6 + 2.2, -10.13], target: [7.65, e6 + 0.6, -18.02], fov: 66 },
  { group: 'Deck', id: 't_kids', label: "Kid's play area", note: "Sheet 16: kid's play area by the Sai core", pos: [-22.16, e6 + 2.2, -31.92], target: [-26.46, e6 + 0.6, -38.67], fov: 66 },
  { group: 'Deck', id: 't_viewdeck', label: "Viewing deck", note: "Sheet 16: timber viewing deck at the west corner", pos: [19.88, e6 + 1.7, 39.82], target: [22.80, e6 + 0.6, 45.06], fov: 66 },
  roomStop({ group: 'Amenities', id: 't_banquet', label: 'Banquet hall', note: "CAD: DOUBLE HEIGHT BANQUET 57'-3\"x33'-5\", +20.90 to +28.60, between the towers", fov: 72 }, 'e6:DOUBLE HEIGHT BANQUET:0', [-0.3, -4], e6, hall),
  roomStop({ group: 'Amenities', id: 't_gym', label: 'Gym (6th)', note: "CAD 6th E-deck: GYM 48'-8\"x29'-0\" in the connector to Sai, cardio line on the glass, strength racks", fov: 72 }, 'e6:GYM:0', [-12.5, -14.6], e6, hall),
  roomStop({ group: 'Amenities', id: 't_games', label: 'Indoor games (7th)', note: 'CAD 7th E-deck: indoor games over the gym, table tennis, pool, cards, carrom', fov: 72 }, 'e7:INDOOR GAMES:0', [-12.6, -14.6], e6 + 4.2, inside),
  roomStop({ group: 'Amenities', id: 't_saioffice', label: 'Business centre (7th)', note: 'CAD 7th E-deck, Sai: business centre', fov: 74 }, 'e7:BUSINESS CENTER:0', [-3.7, -22.2], e6 + 4.2, inside),
  roomStop({ group: 'Amenities', id: 't_ramlounge', label: 'BBQ area', note: 'Client sketch: BBQ area beside the banquet (CAD pre function area, covered by the tower): grill line, dining, door into the banquet', fov: 70 }, 'e6:PRE FUNCTION AREA:0', [9.5, 6.2], e6, inside),
  { group: 'Amenities', id: 't_terrace', label: 'Terrace pool and garden', note: 'p32 terrace', pos: [15.6, ter + 2.8, 37.2], target: [12.6, ter + 0.3, 29.6], fov: 72, mode: 'evening' },
  { group: 'Residence', id: 't_living', label: '3BHK living, west', note: 'p31 NW block, 20th floor, deck toward the mangroves', pos: [-4.6, r20 + 1.55, 16.9], target: [-14, r20 + 0.9, 8.6], fov: 70 },
  { group: 'Residence', id: 't_view', label: 'Mangrove view', note: 'from the 3BHK deck, looking west over the mangroves', pos: [-11.3, r20 + 1.6, 12.9], target: [-180, r20 - 40, -60], fov: 72 },
  { group: 'Residence', id: 't_bedroom', label: 'Master bedroom', note: 'p31 NW block, 20th floor', pos: v3(B1.P(B1.L / 2 - 0.6, B1.W / 2 - 0.6), r20 + 1.6), target: v3(B1.P(-B1.L / 2, -0.6), r20 + 0.7), fov: 70 },
  { group: 'Residence', id: 't_toplobby', label: 'Top floor lift lobby', menu: false, note: '36th floor lift lobby, p31 core', pos: [5.2, r29 + 1.6, 17.3], target: [-2.8, r29 + 1.1, 19.3], fov: 70 },
]
