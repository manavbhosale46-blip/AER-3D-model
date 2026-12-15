import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Development } from '../models/buildDevelopment'
import { LIFT, SHAFT, STOPS } from './lift'

/** The moving car of the Ram tower lift with its own doors, and the landing doors on every floor (they open only
 *  where the car stands). */
export function Lift({ dev }: { dev: Development }) {
  const M = dev.materials
  const car = useRef<THREE.Group>(null)
  const carL = useRef<THREE.Mesh>(null), carR = useRef<THREE.Mesh>(null)
  const land = useRef<(THREE.Mesh | null)[]>([])
  const W = SHAFT.x1 - SHAFT.x0, Dp = SHAFT.front - SHAFT.z0, cx = (SHAFT.x0 + SHAFT.x1) / 2, cz = (SHAFT.z0 + SHAFT.front) / 2
  const dw = SHAFT.doorX1 - SHAFT.doorX0, dcx = (SHAFT.doorX0 + SHAFT.doorX1) / 2
  const geo = useMemo(() => ({ leaf: new THREE.BoxGeometry(dw / 2, 2.25, 0.04), indicator: new THREE.BoxGeometry(0.5, 0.12, 0.02) }), [dw])

  const root = useRef<THREE.Group>(null)
  const landGrp = useRef<(THREE.Group | null)[]>([])
  useFrame((_, dt) => {
    LIFT.tick(Math.min(dt, 0.05))
    // follow the tower's cut, isolate and explode: show only the car and landings within the visible Ram levels
    {
      let top = -1e9, any = false, moved = false
      dev.ram.children.forEach((g) => { const u = g.userData; if (u.kind !== 'level') return; if (g.position.y !== u.baseY) moved = true; if (g.visible) { any = true; top = Math.max(top, u.baseY + (u.height ?? 3.5)) } })
      if (root.current) root.current.visible = dev.ram.visible && any && !moved
      STOPS.forEach((s, i) => { const lg = landGrp.current[i]; if (lg) lg.visible = s.y < top - 0.5 })
      if (car.current) car.current.visible = LIFT.y < top - 0.5
    }
    if (car.current) car.current.position.y = LIFT.y
    const o = LIFT.door * (dw / 2 - 0.04)
    if (carL.current) carL.current.position.x = dcx - cx - dw / 4 - o
    if (carR.current) carR.current.position.x = dcx - cx + dw / 4 + o
    STOPS.forEach((s, i) => {
      const here = LIFT.phase !== 'moving' && LIFT.at === i ? LIFT.door : 0
      const l = land.current[2 * i], r = land.current[2 * i + 1]
      const oo = here * (dw / 2 - 0.04)
      if (l) l.position.x = dcx - dw / 4 - oo
      if (r) r.position.x = dcx + dw / 4 + oo
      void s
    })
  })

  return (
    <group ref={root} name="RAM_LIFT_1_OPERATIONAL">
      <group ref={car} position={[cx, LIFT.y, cz]}>
        {/* car: bronze sides, mirror back, dark stone floor, lit ceiling, handrails, floor display */}
        <mesh material={M.stoneDark} position={[0, -0.03, 0]}><boxGeometry args={[W, 0.06, Dp]} /></mesh>
        <mesh material={M.liftPanel} position={[-W / 2 + 0.02, 1.25, 0]}><boxGeometry args={[0.04, 2.5, Dp]} /></mesh>
        <mesh material={M.liftPanel} position={[W / 2 - 0.02, 1.25, 0]}><boxGeometry args={[0.04, 2.5, Dp]} /></mesh>
        <mesh material={M.liftPanel} position={[0, 1.25, -Dp / 2 + 0.02]}><boxGeometry args={[W, 2.5, 0.04]} /></mesh>
        <mesh material={M.mirror} position={[0, 1.35, -Dp / 2 + 0.05]}><boxGeometry args={[W - 0.3, 1.5, 0.02]} /></mesh>
        <mesh material={M.liftPanel} position={[0, 2.52, 0]}><boxGeometry args={[W, 0.04, Dp]} /></mesh>
        <mesh material={M.glowDown} position={[0, 2.49, 0]}><boxGeometry args={[W - 0.4, 0.02, Dp - 0.4]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} material={M.bronze} position={[s * (W / 2 - 0.07), 0.92, 0]}><boxGeometry args={[0.04, 0.04, Dp - 0.5]} /></mesh>)}
        {/* front wall either side of the door, and the car doors */}
        <mesh material={M.liftPanel} position={[(SHAFT.x0 + SHAFT.doorX0) / 2 - cx, 1.25, Dp / 2 - 0.03]}><boxGeometry args={[SHAFT.doorX0 - SHAFT.x0, 2.5, 0.05]} /></mesh>
        <mesh material={M.liftPanel} position={[(SHAFT.doorX1 + SHAFT.x1) / 2 - cx, 1.25, Dp / 2 - 0.03]}><boxGeometry args={[SHAFT.x1 - SHAFT.doorX1, 2.5, 0.05]} /></mesh>
        <mesh material={M.liftPanel} position={[dcx - cx, 2.4, Dp / 2 - 0.03]}><boxGeometry args={[dw, 0.25, 0.05]} /></mesh>
        <mesh ref={carL} geometry={geo.leaf} material={M.blackMetal} position={[dcx - cx - dw / 4, 1.13, Dp / 2 + 0.03]} />
        <mesh ref={carR} geometry={geo.leaf} material={M.blackMetal} position={[dcx - cx + dw / 4, 1.13, Dp / 2 + 0.03]} />
        <mesh material={M.tvScreen} position={[SHAFT.doorX1 - cx + 0.3, 1.25, Dp / 2 - 0.07]}><boxGeometry args={[0.22, 0.4, 0.02]} /></mesh>
        <pointLight position={[0, 2.2, 0]} intensity={3} distance={4} decay={2} color="#ffe6c4" />
      </group>
      {/* landing doors, one pair per floor */}
      {STOPS.map((s, i) => (
        <group key={i} ref={(g) => { landGrp.current[i] = g }}>
          <mesh ref={(m) => { land.current[2 * i] = m }} geometry={geo.leaf} material={M.liftPanel} position={[dcx - dw / 4, s.y + 1.125, s.door - 0.03]} />
          <mesh ref={(m) => { land.current[2 * i + 1] = m }} geometry={geo.leaf} material={M.liftPanel} position={[dcx + dw / 4, s.y + 1.125, s.door - 0.03]} />
          <mesh geometry={geo.indicator} material={M.glowStrip} position={[dcx, s.y + 2.45, s.door + 0.02]} />
        </group>
      ))}
    </group>
  )
}
