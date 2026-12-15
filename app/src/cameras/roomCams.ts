/** Room frames recorded while the model is built (rooms are fitted at run time), so tour stops can frame them.
 *  c: centre (x, z), g: rotation as Batch.atAng, L x W: size, y: floor level (world). */
export interface RoomCam { c: [number, number]; g: number; L: number; W: number; y: number }
export const ROOM_CAMS: Record<string, RoomCam> = {}
export const registerRoom = (name: string, r: RoomCam) => { ROOM_CAMS[name] = r }
/** local (x, z) of a room frame to world (x, z) */
export const roomPt = (r: RoomCam, x: number, z: number): [number, number] =>
  [r.c[0] + x * Math.cos(r.g) + z * Math.sin(r.g), r.c[1] - x * Math.sin(r.g) + z * Math.cos(r.g)]

/** Named amenity areas for the walk-mode banner: a plan polygon (x, z) and the level band it holds.
 *  Where areas overlap, the smallest one containing the walker wins (a jacuzzi inside the pool deck). */
export interface Area { label: string; sub?: string; poly: [number, number][]; y0: number; y1: number; size: number }
export const AREAS: Record<string, Area> = {}
const polyArea = (p: [number, number][]) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1] } return Math.abs(a / 2) }
export const registerArea = (key: string, label: string, poly: [number, number][], y0: number, y1: number, sub?: string) => {
  AREAS[key] = { label, sub, poly, y0, y1, size: polyArea(poly) }
}
export const rectPoly = (r: RoomCam): [number, number][] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => roomPt(r, (sx * r.L) / 2, (sz * r.W) / 2))
export const circlePoly = (c: [number, number], rad: number, n = 24): [number, number][] =>
  Array.from({ length: n }, (_, i) => [c[0] + rad * Math.cos((i / n) * Math.PI * 2), c[1] + rad * Math.sin((i / n) * Math.PI * 2)] as [number, number])
const inside = (x: number, z: number, p: [number, number][]) => {
  let c = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}
/** the amenity area the walker's feet are in, or null */
export const areaAt = (x: number, y: number, z: number): Area | null => {
  let best: Area | null = null
  for (const k in AREAS) { const a = AREAS[k]; if (y < a.y0 || y > a.y1 || (best && a.size >= best.size)) continue; if (inside(x, z, a.poly)) best = a }
  return best
}
