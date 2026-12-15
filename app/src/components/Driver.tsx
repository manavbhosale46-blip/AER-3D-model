import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { Development } from '../models/buildDevelopment'
import PC from '../config/podiumcad.json'
import { FLOOR_TOP, RAMPS, flightY } from '../models/podium/ramps'
import { Batch, saloon } from '../models/interiors/kit'
import { makeCollider } from './collide'
import { FLOOR_NAMES, floorOfY } from './Markers'

/** Drive a car through the development, India rules (keep left, right hand drive):
 *  auto: from the residential gate up the CFO driveway, through the drop off court (stop at the Ram lobby, passenger side
 *  to the kerb), round to Ramp 1 and up its five stacked flights to podium 5, following the CAD vehicle paths
 *  ('KPA Elevation Line 3') on each floor in the left lane; manual: W / S throttle and brake (reverse when stopped),
 *  A / D steer, Space hand brake, V driver's seat or chase camera. Walls, edges and parked cars stop the car. */

interface RP { x: number; z: number; y: number; lane: number; ramp: boolean; floor: number }
export interface DriveInfo { where: string; kmh: number; caption: string; u: number; floor: number; manual: boolean }
const WB = 2.9, HALF_L = 2.5, HALF_W = 0.92

const buildRoute = () => {
  const raw: RP[] = []
  const add = (x: number, z: number, y: number, lane: number, ramp: boolean, floor: number) => {
    const l = raw[raw.length - 1]; if (l && Math.hypot(l.x - x, l.z - z) < 0.3) return; raw.push({ x, z, y, lane, ramp, floor })
  }
  const flr = (r: number[][], k: number) => r.forEach((p) => add(p[0], p[1], FLOOR_TOP[k], p[2] ?? 1.5, false, k))
  const flight = (k: number) => { const R = RAMPS[0]; R.S.forEach((q) => add(q.p[0], q.p[1], flightY(k, q.s, R.L), 1.65, true, k + 0.5)) }
  flr(PC.route.GF, 0); flight(0); flr(PC.route['1ST'], 1); flight(1)
  for (let k = 2; k <= 4; k++) { flr(PC.route.POD, k); flight(k) }
  flr(PC.route.P5, 5)
  // keep left: shift every point to the left of travel by its lane offset (mitred at corners)
  const off = raw.map((p, i) => {
    const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)]
    const d0 = new THREE.Vector2(p.x - a.x, p.z - a.z), d1 = new THREE.Vector2(b.x - p.x, b.z - p.z)
    if (d0.lengthSq() < 1e-6) d0.copy(d1); if (d1.lengthSq() < 1e-6) d1.copy(d0); d0.normalize(); d1.normalize()
    const t = d0.clone().add(d1); if (t.lengthSq() < 1e-6) t.copy(d1); t.normalize()
    const left = new THREE.Vector2(t.y, -t.x), k = Math.max(0.55, left.dot(new THREE.Vector2(d1.y, -d1.x)))
    return { ...p, x: p.x + left.x * p.lane / k, z: p.z + left.y * p.lane / k }
  })
  // round the corners (Chaikin), then resample every 0.25 m
  let pts = off
  for (let it = 0; it < 3; it++) {
    const n: RP[] = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z)
      if (L > 2.5 && !a.ramp) {
        const f = Math.min(0.25, 1.2 / L), m = (u: number) => ({ ...a, x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + (b.y - a.y) * u })
        n.push(m(f), m(1 - f))
      } else n.push(b)
    }
    n.push(pts[pts.length - 1]); pts = n
  }
  const P: RP[] = [], S: number[] = []
  let acc = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.25))
    for (let j = 0; j < n; j++) { const u = j / n; P.push({ ...a, x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + (b.y - a.y) * u }); S.push(acc + L * u) }
    acc += L
  }
  P.push(pts[pts.length - 1]); S.push(acc)
  // speed: 18 km/h on floors, 13 on ramps, slower in curves, brake for the stops and the end
  const head = (i: number) => { const a = P[Math.max(0, i - 8)], b = P[Math.min(P.length - 1, i + 8)]; return Math.atan2(b.x - a.x, b.z - a.z) }
  const V = P.map((p, i) => {
    let dth = Math.abs(head(Math.min(P.length - 1, i + 8)) - head(Math.max(0, i - 8))); if (dth > Math.PI) dth = 2 * Math.PI - dth
    const kap = dth / 4.0
    return Math.max(1.6, Math.min(p.ramp ? 3.6 : 5.0, Math.sqrt(1.3 / Math.max(kap, 1e-4))))
  })
  const stops = (PC.stops as { p: number[]; t: number; label: string }[]).map((st) => {
    let bi = 0, bd = 1e9; P.forEach((p, i) => { if (p.floor === 0) { const d = Math.hypot(p.x - st.p[0], p.z - st.p[1]); if (d < bd) { bd = d; bi = i } } })
    return { s: S[bi], t: st.t, label: st.label, i: bi }
  })
  for (const st of stops) V[st.i] = 0
  V[0] = 0; V[V.length - 1] = 0
  for (let i = V.length - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 2 * 1.4 * (S[i + 1] - S[i])))
  for (let i = 1; i < V.length; i++) V[i] = Math.min(V[i], Math.sqrt(V[i - 1] ** 2 + 2 * 1.2 * (S[i] - S[i - 1])))
  for (const st of stops) V[st.i] = 0
  // where each floor's part of the route starts (to start the drive from a podium)
  const starts = FLOOR_TOP.map((_, k) => Math.max(0, P.findIndex((p) => p.floor === k)))
  return { P, S, V, L: acc, stops, starts }
}

const slotsFor = (k: number) => ((k === 0 ? PC.GF : k === 1 ? PC['1ST'] : PC.POD).cars as { p: number[]; ax: number[] }[])

export function Driver({ dev, auto, n, from, onInfo }: { dev: Development; auto: boolean; n: number; from: number; onInfo?: (i: DriveInfo) => void }) {
  const { camera, scene, gl } = useThree()
  const R = useMemo(buildRoute, [])
  const col = useMemo(() => makeCollider(dev, 28), [dev])
  const car = useMemo(() => {
    const b = new Batch(); b.at(0, 0, 0); saloon(b, 'carPearl')
    for (const sx of [-0.62, 0.62]) { b.box('glowStrip', sx, 0.66, 2.5, 0.34, 0.06, 0.04) }
    const g = b.build('DRIVE_CAR', dev.materials)
    const tail = new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff1a10', emissiveIntensity: 2.5, name: 'MAT_Tail_Light' })
    for (const sx of [-0.66, 0.66]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.04), tail); m.position.set(sx, 0.86, -2.53); g.add(m) }
    const beam = new THREE.SpotLight('#fff3dd', 18, 28, 0.55, 0.6, 1.5); beam.position.set(0, 0.7, 2.3); beam.target.position.set(0, 0, 14); g.add(beam, beam.target)
    g.traverse((o) => { o.castShadow = false; o.raycast = () => {} })
    return g
  }, [dev])
  useEffect(() => { scene.add(car); return () => { scene.remove(car) } }, [scene, car])

  const st = useRef({ s: 0, v: 0, pause: 0, x: 0, z: 0, y: 0, th: 0, steer: 0, pitch: 0, manual: !auto, seat: false, caption: '', frozen: false })
  const keys = useRef<Record<string, boolean>>({})
  const camPos = useRef(new THREE.Vector3())

  const at = (s: number) => {
    const { P, S } = R; let lo = 0, hi = S.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m }
    const u = S[hi] > S[lo] ? (s - S[lo]) / (S[hi] - S[lo]) : 0, a = P[lo], b = P[hi]
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + (b.y - a.y) * u, i: lo, floor: a.floor }
  }
  const vAt = (s: number) => R.V[at(s).i]
  const ground = (x: number, hint: number, z: number) => col.groundAt(x, hint + 1.3, z, 2.6)

  // (re)start: from the gate or from the start of a podium
  useEffect(() => {
    const s0 = R.S[R.starts[Math.max(0, Math.min(from, R.starts.length - 1))]] ?? 0
    const p = at(s0), q = at(s0 + 2)
    Object.assign(st.current, { s: s0, v: 0, pause: 0, x: p.x, z: p.z, y: p.y, th: Math.atan2(q.x - p.x, q.z - p.z), steer: 0, caption: '' })
    col.refresh(new THREE.Vector3(p.x, p.y, p.z))
    const g = ground(p.x, p.y, p.z); if (g !== null) st.current.y = g
    camPos.current.set(p.x - Math.sin(st.current.th) * 7, st.current.y + 2.6, p.z - Math.cos(st.current.th) * 7)
    const cam = camera as THREE.PerspectiveCamera; cam.fov = 62; cam.near = 0.05; cam.updateProjectionMatrix()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, from])
  useEffect(() => {
    // switching to manual keeps the car where it is; back to auto picks up the route nearest the car
    st.current.manual = !auto
    if (auto) {
      let best = st.current.s, bd = 1e9
      for (let i = 0; i < R.P.length; i += 2) { const p = R.P[i]; const d = Math.hypot(p.x - st.current.x, p.z - st.current.z) + Math.abs(p.y - st.current.y) * 4; if (d < bd) { bd = d; best = R.S[i] } }
      st.current.s = best; st.current.pause = 0
    }
  }, [auto, R])

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      keys.current[e.code] = true
      if (e.code === 'KeyV') st.current.seat = !st.current.seat
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    }
    const ku = (e: KeyboardEvent) => { keys.current[e.code] = false }
    const blur = () => { keys.current = {} }
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur) }
  }, [gl])

  // debug and screenshot hook
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__drive = {
      length: R.L, starts: R.starts.map((i) => R.S[i]),
      seek: (s: number, freeze = true) => { const p = at(s), q = at(s + 2); Object.assign(st.current, { s, x: p.x, z: p.z, y: p.y, th: Math.atan2(q.x - p.x, q.z - p.z), frozen: freeze, v: freeze ? 0 : vAt(s), pause: 0 }); col.refresh(new THREE.Vector3(p.x, p.y, p.z)); const g = ground(p.x, p.y, p.z); if (g !== null) st.current.y = g },
      seat: (on: boolean) => { st.current.seat = on },
      /** run the physics for t seconds at 20 Hz with the given keys held (manual) or along the route (auto) */
      sim: (t: number, held: string[] = [], manual = true) => {
        const k: Record<string, boolean> = {}; held.forEach((c) => { k[c] = true })
        st.current.manual = manual; st.current.frozen = false
        const log: number[][] = []
        for (let i = 0; i < t * 20; i++) { step(0.05, k); if (i % 20 === 0) log.push([+st.current.x.toFixed(2), +st.current.y.toFixed(2), +st.current.z.toFixed(2), +st.current.v.toFixed(2)]) }
        return log
      },
      put: (x: number, z: number, th: number, y = 0.3) => { Object.assign(st.current, { x, z, th, y, v: 0, frozen: false }); col.refresh(new THREE.Vector3(x, y, z)); const g = ground(x, y, z); if (g !== null) st.current.y = g },
      state: () => ({ ...st.current }),
    }
  })

  /** would the car body at (x, z, heading th) touch a parked car on floor k */
  const hitsParked = (x: number, z: number, th: number, k: number) => {
    const fx = Math.sin(th), fz = Math.cos(th), lx = fz, lz = -fx
    const probes: [number, number][] = []
    for (const a of [-HALF_L, 0, HALF_L]) for (const w of [-HALF_W, HALF_W]) probes.push([x + fx * a + lx * w, z + fz * a + lz * w])
    for (const c of slotsFor(k)) {
      if (Math.abs(c.p[0] - x) > 7 || Math.abs(c.p[1] - z) > 7) continue
      for (const [px, pz] of probes) { const dx = px - c.p[0], dz = pz - c.p[1]; if (Math.abs(dx * c.ax[0] + dz * c.ax[1]) < 2.3 && Math.abs(-dx * c.ax[1] + dz * c.ax[0]) < 1.0) return true }
    }
    return false
  }

  const nrm = useMemo(() => new THREE.Vector3(), [])
  /** a hit blocks only if it is wall-like; the deck of a ramp ahead (normal up) is driven onto */
  const wallLike = (h: THREE.Intersection) => !h.face || Math.abs(nrm.copy(h.face.normal).transformDirection(h.object.matrixWorld).y) < 0.5
  const tmp = useMemo(() => ({ o: new THREE.Vector3(), d: new THREE.Vector3(), look: new THREE.Vector3(), want: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])
  const info = useRef(0)
  const step = (dt: number, k: Record<string, boolean>) => {
    const S = st.current
    col.refresh(new THREE.Vector3(S.x, S.y, S.z))
    if (!S.manual && !S.frozen) {
      // ---------------------------------------------------------------- auto: follow the route
      if (S.pause > 0) { S.pause -= dt; S.v = 0; if (S.pause <= 0) S.caption = '' }
      else {
        const target = vAt(S.s + Math.max(0, S.v) * 0.6)
        S.v += THREE.MathUtils.clamp(target - S.v, -2.5 * dt, 1.4 * dt)
        if (S.v < 0.35 && target < 0.2) S.v = 0.35
        const before = S.s; S.s = Math.min(R.L, S.s + S.v * dt)
        for (const sp of R.stops) if (before < sp.s && S.s >= sp.s) { S.pause = sp.t; S.caption = sp.label }
        if (S.s >= R.L) { S.v = 0; S.caption = 'Parked on podium 5 · press Restart or switch to Drive yourself' }
      }
      const p = at(S.s), a = at(S.s - 1.4), b = at(S.s + 1.4)
      S.x = p.x; S.z = p.z; S.th = Math.atan2(b.x - a.x, b.z - a.z)
      const g = ground(S.x, p.y, S.z); const gy = g ?? p.y
      S.y = THREE.MathUtils.damp(S.y, gy, 14, dt)
    } else if (S.manual) {
      // ---------------------------------------------------------------- manual: bicycle model, collisions
      const thr = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0)
      const str = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0)
      S.steer = THREE.MathUtils.damp(S.steer, str * 0.55, 6, dt)
      if (thr > 0) S.v += (S.v < 0 ? 6 : 2.8) * dt
      else if (thr < 0) S.v -= (S.v > 0 ? 6 : 2.0) * dt
      else S.v -= Math.sign(S.v) * Math.min(Math.abs(S.v), 1.4 * dt)
      if (k.Space) S.v -= Math.sign(S.v) * Math.min(Math.abs(S.v), 9 * dt)
      S.v = THREE.MathUtils.clamp(S.v, -3, 8.5)
      const th2 = S.th + (S.v / WB) * Math.tan(S.steer) * dt
      const fx = Math.sin(th2), fz = Math.cos(th2), dist = S.v * dt
      const nx = S.x + fx * dist, nz = S.z + fz * dist
      let ok = Math.abs(dist) > 1e-5
      if (ok) {
        const dir = Math.sign(dist), lx = fz, lz = -fx
        tmp.d.set(fx * dir, 0, fz * dir)
        for (const w of [-HALF_W, 0, HALF_W]) for (const h of [0.55, 1.1]) {
          tmp.o.set(S.x + lx * w, S.y + h + Math.tan(S.pitch) * 0, S.z + lz * w)
          const hit = col.cast(tmp.o, tmp.d, HALF_L + Math.abs(dist) + 0.15)
          if (hit && wallLike(hit)) { ok = false; break }
        }
      }
      const fl = floorOfY(S.y + 1)
      if (ok && hitsParked(nx, nz, th2, fl)) ok = false
      let gy: number | null = null
      if (ok) { gy = ground(nx, S.y, nz); if (gy === null || Math.abs(gy - S.y) > 0.5) ok = false }
      if (ok) { S.x = nx; S.z = nz; S.th = th2; S.y = THREE.MathUtils.damp(S.y, gy!, 16, dt) }
      else if (Math.abs(S.v) > 0.01) S.v = 0
      S.caption = ''
    }
    // pitch from the ground under the front and rear axles
    const fx = Math.sin(S.th), fz = Math.cos(S.th)
    const gf = ground(S.x + fx * 1.45, S.y, S.z + fz * 1.45), gb = ground(S.x - fx * 1.45, S.y, S.z - fz * 1.45)
    S.pitch = THREE.MathUtils.damp(S.pitch, gf !== null && gb !== null ? Math.atan2(gf - gb, 2.9) : 0, 10, dt)
    car.position.set(S.x, S.y, S.z); car.rotation.set(0, 0, 0); car.rotateY(S.th); car.rotateX(-S.pitch)
    car.visible = !S.seat

  }

  useFrame((_, dt0) => {
    const dt = Math.min(dt0, 0.05), S = st.current
    step(dt, keys.current)
    const fx = Math.sin(S.th), fz = Math.cos(S.th)
    // ---------------------------------------------------------------- camera
    const cam = camera as THREE.PerspectiveCamera
    if (S.seat) {
      // right hand drive: the driver sits on the right
      const lx = fz, lz = -fx
      cam.position.set(S.x - lx * 0.38 - fx * 0.15, S.y + 1.18, S.z - lz * 0.38 - fz * 0.15)
      tmp.look.set(S.x + fx * 12, S.y + 1.0 + Math.sin(S.pitch) * 12, S.z + fz * 12); cam.lookAt(tmp.look)
      camPos.current.copy(cam.position)
    } else {
      tmp.o.set(S.x, S.y + 1.5, S.z)
      const up = col.cast(tmp.o, tmp.up, 6); const ceil = up ? up.point.y - 0.35 : S.y + 3.2
      tmp.want.set(S.x - fx * 6.4, Math.min(S.y + 2.5, ceil), S.z - fz * 6.4)
      tmp.d.copy(tmp.want).sub(tmp.o); const dl = tmp.d.length(); tmp.d.normalize()
      const back = col.cast(tmp.o, tmp.d, dl); if (back) tmp.want.copy(tmp.o).addScaledVector(tmp.d, Math.max(1.2, back.distance - 0.35))
      camPos.current.x = THREE.MathUtils.damp(camPos.current.x, tmp.want.x, 5, dt)
      camPos.current.y = THREE.MathUtils.damp(camPos.current.y, tmp.want.y, 5, dt)
      camPos.current.z = THREE.MathUtils.damp(camPos.current.z, tmp.want.z, 5, dt)
      if (S.frozen) camPos.current.copy(tmp.want)
      cam.position.copy(camPos.current)
      tmp.look.set(S.x + fx * 3.5, S.y + 1.0, S.z + fz * 3.5); cam.lookAt(tmp.look)
    }

    info.current += dt
    if (info.current > 0.2 && onInfo) {
      info.current = 0
      const f = floorOfY(S.y + 1)
      const onRamp = Math.abs(S.y - FLOOR_TOP[f]) > 0.2 && S.y > FLOOR_TOP[0] + 0.2 && f < FLOOR_TOP.length - 1
      const where = onRamp ? `Ramp 1 · ${FLOOR_NAMES[f]} → ${FLOOR_NAMES[f + 1]}` : FLOOR_NAMES[f] + (f === 0 && '')
      onInfo({ where, kmh: Math.abs(S.v) * 3.6, caption: S.caption, u: S.s / R.L, floor: f, manual: S.manual })
    }
  })
  return null
}
