import { towerLevels } from '../config/levels'
import { FLOOR_TOP } from '../models/podium/ramps'

/** The working lift: Ram tower car 1 (the CAD shaft east of the core lobby, x 2.2-4.9, z 11.1-15.1), serving every
 *  floor from the ground to the terrace. The walker rides it; the HUD calls it and picks floors. */
export interface Stop { y: number; label: string; short: string; door: number }
export const SHAFT = { x0: 2.25, x1: 4.85, z0: 11.2, front: 14.6, doorX0: 3.0, doorX1: 4.08 }
const podium: Stop[] = FLOOR_TOP.map((y, k) => ({ y: y + 0.045, label: k ? `Podium ${k} parking` : 'Ground floor lobby', short: k ? `P${k}` : 'G', door: 15.2 }))
const tower: Stop[] = towerLevels('RAM').map((l) => {
  const m = /^(\d+)/.exec(l.label)
  return { y: l.fl + 0.22 + 0.045, label: l.label.replace(/\s*\(.*\)/, '').replace(/^(\d+)(ST|ND|RD|TH) FLOOR/, (_, n) => `Floor ${n}`).replace('TERRACE', 'Terrace'), short: m ? m[1] : 'T', door: 14.775 }
})
export const STOPS: Stop[] = [...podium, ...tower]

type Phase = 'idle' | 'closing' | 'moving' | 'opening'
export const LIFT = {
  y: STOPS[0].y, v: 0, at: 0 as number, target: 0, phase: 'idle' as Phase, door: 1, hold: 6,
  rider: false, nearStop: -1 as number,
  /** send the car to stop i (from inside, or a landing call) */
  go(i: number) {
    if (i < 0 || i >= STOPS.length) return
    this.target = i
    if (i === this.at && this.phase !== 'moving') { this.phase = 'opening'; return }
    if (this.phase === 'idle' || this.phase === 'opening') this.phase = 'closing'
  },
  stopIndexAt(y: number) { let best = -1, bd = 1.2; STOPS.forEach((s, i) => { const d = Math.abs(s.y - y); if (d < bd) { bd = d; best = i } }); return best },
  tick(dt: number) {
    const D = 0.9 // door speed (fraction / s)
    if (this.phase === 'closing') { this.door = Math.max(0, this.door - D * dt); if (this.door === 0) this.phase = this.target === this.at ? 'opening' : 'moving' }
    else if (this.phase === 'opening') { this.door = Math.min(1, this.door + D * dt); if (this.door === 1) { this.phase = 'idle'; this.hold = 8 } }
    else if (this.phase === 'moving') {
      const ty = STOPS[this.target].y, d = ty - this.y, dir = Math.sign(d)
      const vmax = 3.5, acc = 1.2
      const brake = Math.sqrt(2 * acc * Math.abs(d))
      this.v = dir * Math.min(vmax, Math.abs(this.v) + acc * dt, brake)
      this.y += this.v * dt
      if (Math.abs(ty - this.y) < 0.004 || Math.sign(ty - this.y) !== dir) { this.y = ty; this.v = 0; this.at = this.target; this.phase = 'opening' }
    } else if (this.phase === 'idle') {
      // stays open while someone stands in the doorway; otherwise closes after a while
      this.hold -= dt
      if (this.hold < 0 && !this.rider) { this.phase = 'closing'; this.target = this.at; this.hold = 1e9 }
    }
  },
}
export const inShaft = (x: number, z: number, frontZ = SHAFT.front) => x > SHAFT.x0 && x < SHAFT.x1 && z > SHAFT.z0 && z < frontZ
;(globalThis as unknown as Record<string, unknown>).__lift = LIFT
