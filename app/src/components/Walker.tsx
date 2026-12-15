import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh'
import type { Development } from '../models/buildDevelopment'
import { SPAWNS } from '../cameras/walkSpawns'
import { LIFT, SHAFT, STOPS, inShaft } from './lift'
import { areaAt } from '../cameras/roomCams'

/** First person walker: eye height 1.6 m, walls, glass, railings and furniture block, floors and steps
 *  (up to 0.3 m) are followed. Collision uses the real model geometry through a BVH, built lazily
 *  only for meshes near the walker. Mouse: click to capture, move to look; keys: W A S D or arrows, Shift to run. */

/** a person 5 ft (1.52 m) tall: eyes at 1.42 m */
const EYE = 1.42, RADIUS = 0.32, STEP = 0.3, WALK = 1.5, RUN = 3.6
const SKIP = /mangrove|impostor|tree|palm|leaf|foliage|plant|sky|glow|led|cloud/i

interface Item { mesh: THREE.Mesh; box: THREE.Box3 }

export function Walker({ dev, spawn, onFloor, onArea }: { dev: Development; spawn: { id: string; n: number }; onFloor?: (label: string) => void; onArea?: (a: { label: string; sub?: string } | null) => void }) {
  const areaT = useRef(0), areaKey = useRef<string | null>('?')
  const { camera, gl } = useThree()
  const keys = useRef<Record<string, boolean>>({})
  const look = useRef({ yaw: 0, pitch: 0 })
  const feet = useRef(new THREE.Vector3())
  const vy = useRef(0)
  const flying = useRef(false)
  const near = useRef<Item[]>([])
  const nearAt = useRef(new THREE.Vector3(1e9, 0, 0))

  // every candidate mesh with its world box (computed once; walk mode always runs with explode 0)
  const items = useMemo<Item[]>(() => {
    const out: Item[] = []
    dev.root.updateMatrixWorld(true)
    dev.root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material
      // interior glass (doors, partitions) lets the walker through; façade glazing and railings still block
      if (SKIP.test(m.name) || /_glassClear$|^POD_G_(Retail_Glazing|Storefront_Mullions)/.test(m.name) || SKIP.test(mat?.name ?? '') || (mat && mat.alphaTest > 0)) return
      let p: THREE.Object3D | null = m; let tree = false
      while (p) { if (p.userData?.trees || p.name === 'CONTEXT_MANGROVES') { tree = true; break } p = p.parent }
      if (tree) return
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      out.push({ mesh: m, box: m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld) })
    })
    return out
  }, [dev])

  const shown = (o: THREE.Object3D) => { let p: THREE.Object3D | null = o; while (p) { if (!p.visible) return false; p = p.parent } return true }
  const refreshNear = (pos: THREE.Vector3) => {
    if (nearAt.current.distanceTo(pos) < 6) return
    nearAt.current.copy(pos)
    const q = new THREE.Box3(pos.clone().addScalar(-25), pos.clone().addScalar(25))
    near.current = items.filter((it) => it.box.intersectsBox(q))
    for (const it of near.current) {
      const g = it.mesh.geometry as THREE.BufferGeometry & { boundsTree?: unknown }
      if (!g.boundsTree) (computeBoundsTree as unknown as (this: THREE.BufferGeometry) => void).call(g)
    }
  }

  const rc = useMemo(() => { const r = new THREE.Raycaster(); (r as unknown as { firstHitOnly: boolean }).firstHitOnly = true; return r }, [])
  const hits: THREE.Intersection[] = []
  const cast = (o: THREE.Vector3, d: THREE.Vector3, far: number) => {
    rc.set(o, d); rc.far = far
    let best: THREE.Intersection | null = null
    for (const it of near.current) {
      if (!shown(it.mesh)) continue
      hits.length = 0
      acceleratedRaycast.call(it.mesh, rc, hits)
      for (const h of hits) if (!best || h.distance < best.distance) best = h
    }
    return best
  }

  const groundAt = (x: number, top: number, z: number, far: number) => {
    const h = cast(new THREE.Vector3(x, top, z), new THREE.Vector3(0, -1, 0), far)
    return h ? h.point.y : null
  }

  // jump to a spawn point
  useEffect(() => {
    const s = SPAWNS.find((p) => p.id === spawn.id) ?? SPAWNS[0]
    const pos = new THREE.Vector3(...s.from)
    nearAt.current.set(1e9, 0, 0); refreshNear(pos)
    const g = groundAt(pos.x, pos.y, pos.z, 8)
    feet.current.set(pos.x, g ?? pos.y - EYE, pos.z); vy.current = 0; flying.current = false
    look.current = { yaw: Math.atan2(-(s.look[0] - pos.x), -(s.look[1] - pos.z)), pitch: -0.05 }
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = 72; cam.near = 0.05; cam.updateProjectionMatrix()
    onFloor?.(`${s.floor} · ${s.label}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spawn.id, spawn.n])

  useEffect(() => () => onArea?.(null), [])  // eslint-disable-line react-hooks/exhaustive-deps

  // mouse look (pointer lock) and keys
  useEffect(() => {
    const el = gl.domElement
    const down = () => { if (document.pointerLockElement !== el) el.requestPointerLock?.() }
    const move = (e: MouseEvent) => {
      if (document.pointerLockElement !== el) return
      look.current.yaw -= e.movementX * 0.0022
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch - e.movementY * 0.0022, -1.35, 1.35)
    }
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return; keys.current[e.code] = true
      if (e.code === 'Space') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.() }
    }
    const ku = (e: KeyboardEvent) => { keys.current[e.code] = false }
    const blur = () => { keys.current = {} }
    el.addEventListener('mousedown', down); document.addEventListener('mousemove', move)
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur)
    return () => {
      el.removeEventListener('mousedown', down); document.removeEventListener('mousemove', move)
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur)
      if (document.pointerLockElement === el) document.exitPointerLock()
    }
  }, [gl])

  // debug hook: what blocks the walker, per probe height
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__walker = {
      feet: () => feet.current.toArray(),
      put: (x: number, y: number, z: number, far = 4) => { nearAt.current.set(1e9, 0, 0); refreshNear(new THREE.Vector3(x, y - far / 2, z)); const g = groundAt(x, y + 1.2, z, far); feet.current.set(x, g ?? y, z); vy.current = 0 },
      key: (code: string, down: boolean) => { keys.current[code] = down },
      face: (x: number, z: number) => { look.current.yaw = Math.atan2(-(x - feet.current.x), -(z - feet.current.z)) },
      probe: (dx: number, dz: number, far = 2) => [STEP + 0.05, 0.9, 1.45].map((hgt) => { const h = cast(new THREE.Vector3(feet.current.x, feet.current.y + hgt, feet.current.z), new THREE.Vector3(dx, 0, dz).normalize(), far); return h ? `${hgt}: ${h.object.name} ${h.distance.toFixed(2)}` : `${hgt}: clear` }),
    }
  })

  const tmpO = useMemo(() => new THREE.Vector3(), [])
  /** façade glass with floor at the same level right behind it is a sliding door (living to deck, balconies) */
  const doorway = (h: THREE.Intersection, d: THREE.Vector3) => {
    if (!/_Glazing$/.test(h.object.name)) return false
    const p = h.point.clone().addScaledVector(d, 0.7)
    const g = groundAt(p.x, feet.current.y + STEP, p.z, 1.2)
    return g !== null && Math.abs(g - feet.current.y) < 0.3
  }
  /** the lift: the shaft is entered and left only through open doors with the car at this floor; inside, the car
   *  is the floor and its walls confine */
  const liftFront = () => { const i = LIFT.stopIndexAt(feet.current.y); return i >= 0 ? STOPS[i].door : SHAFT.front }
  const liftGate = (dx: number, dz: number): boolean | null => {
    if (flying.current) return null
    const fz = liftFront(), nx = feet.current.x + dx, nz = feet.current.z + dz
    const a = inShaft(feet.current.x, feet.current.z, fz), b = inShaft(nx, nz, fz + RADIUS)
    if (!a && !b) return null
    const open = LIFT.phase !== 'moving' && LIFT.door > 0.8 && Math.abs(feet.current.y - LIFT.y) < 0.3
    const inDoor = nx > SHAFT.doorX0 + 0.12 && nx < SHAFT.doorX1 - 0.12
    if (a && inShaft(nx, nz, fz)) {
      // inside the car: keep off its walls; through the door only when open
      const m = 0.25
      if (nx < SHAFT.x0 + m || nx > SHAFT.x1 - m || nz < SHAFT.z0 + m) return false
      if (nz > SHAFT.front - m && !(open && inDoor)) return false
      return true
    }
    // crossing the door line (either way)
    return open && inDoor
  }
  const tryMove = (dx: number, dz: number) => {
    const len = Math.hypot(dx, dz); if (len < 1e-5) return false
    const gate = liftGate(dx, dz)
    if (gate === false) return false
    if (gate === true && inShaft(feet.current.x, feet.current.z, liftFront())) { feet.current.x += dx; feet.current.z += dz; return true }
    const d = new THREE.Vector3(dx / len, 0, dz / len)
    for (const hgt of [STEP + 0.05, 0.9, 1.45]) {
      tmpO.set(feet.current.x, feet.current.y + hgt, feet.current.z)
      const h = cast(tmpO, d, len + RADIUS)
      if (h && !doorway(h, d)) return false
    }
    // no stepping off an edge: there must be floor within 1.2 m below the next spot
    const g = flying.current ? 0 : groundAt(feet.current.x + dx + d.x * 0.2, feet.current.y + STEP + 0.05, feet.current.z + dz + d.z * 0.2, STEP + 1.25)
    if (g === null) return false
    feet.current.x += dx; feet.current.z += dz
    return true
  }

  useFrame((_, dt0) => {
    const dt = Math.min(dt0, 0.05)
    // amenity banner: which named area the feet are in (checked 5 times a second, reported on change)
    areaT.current -= dt0
    if (areaT.current <= 0) {
      areaT.current = 0.2
      const a = areaAt(feet.current.x, feet.current.y, feet.current.z), key = a ? a.label : null
      if (key !== areaKey.current) { areaKey.current = key; onArea?.(a ? { label: a.label, sub: a.sub } : null); if (a) onFloor?.(a.sub ? `${a.sub.replace(/ amenity deck$/, '')} · ${a.label}` : a.label) }
    }
    const k = keys.current
    const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0)
    const r = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0)
    // arrow left and right turn, for people who do not use the mouse
    if (k.ArrowLeft) look.current.yaw += 1.6 * dt
    if (k.ArrowRight) look.current.yaw -= 1.6 * dt
    const sp = (k.ShiftLeft || k.ShiftRight ? RUN : WALK) * dt
    const yaw = look.current.yaw
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw)
    let mx = (fx * f + rx * r), mz = (fz * f + rz * r)
    const ml = Math.hypot(mx, mz)
    refreshNear(feet.current)
    if (ml > 0) {
      mx = (mx / ml) * sp; mz = (mz / ml) * sp
      // slide along walls: full move, else each axis on its own
      if (!tryMove(mx, mz)) { if (!tryMove(mx, 0)) tryMove(0, mz) }
    }
    // Space rises, C or Q lowers (through slabs as well: float to the next floor); no falling while floating
    const up = k.Space ? 1 : 0, dn = k.KeyC || k.KeyQ || k.ControlLeft ? 1 : 0
    if (up || dn) {
      const v = (k.ShiftLeft || k.ShiftRight ? 5 : 2.2) * dt * (up - dn)
      if (up) flying.current = true
      feet.current.y += v; vy.current = 0
      if (dn) { const gb = groundAt(feet.current.x, feet.current.y + 0.6, feet.current.z, 0.65); if (gb !== null && feet.current.y <= gb + 0.02) { feet.current.y = gb; flying.current = false } }
    }
    // riding the lift: the car is the floor
    const riding = !flying.current && inShaft(feet.current.x, feet.current.z, LIFT.rider ? STOPS[0].door : liftFront()) && (LIFT.rider || Math.abs(feet.current.y - LIFT.y) < 1.5)
    LIFT.rider = riding
    if (riding) { feet.current.y = LIFT.y; vy.current = 0 }
    { const si = LIFT.stopIndexAt(feet.current.y), s = STOPS[si]
      LIFT.nearStop = !riding && si >= 0 && Math.hypot(feet.current.x - (SHAFT.doorX0 + SHAFT.doorX1) / 2, feet.current.z - s.door) < 4 ? si : -1 }
    // floor below: step up to STEP, fall otherwise (never into the void)
    const g = flying.current || riding ? null : groundAt(feet.current.x, feet.current.y + STEP + 0.05, feet.current.z, 30)
    if (g !== null) {
      if (g >= feet.current.y - 0.02) { feet.current.y = THREE.MathUtils.damp(feet.current.y, g, 18, dt); vy.current = 0 }
      else { vy.current -= 9.8 * dt; feet.current.y = Math.max(g, feet.current.y + vy.current * dt) }
    }
    const bob = ml > 0 ? Math.sin(performance.now() / 160) * 0.012 : 0
    camera.position.set(feet.current.x, feet.current.y + EYE + bob, feet.current.z)
    camera.rotation.set(look.current.pitch, yaw, 0, 'YXZ')
  })

  return null
}
