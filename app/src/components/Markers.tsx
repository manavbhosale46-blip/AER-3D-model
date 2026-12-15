import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import PC from '../config/podiumcad.json'
import { FLOOR_TOP, RAMPS } from '../models/podium/ramps'
import { LOBBY_HEIGHT, GROUND_FTF, PARKING_FTF, P5_FTF } from '../config/levels'

/** CAD space markers. Every space named on the CAD ground, 1st and podium sheets (shops, lifts, lobbies, fire lobbies,
 *  ducts, W.C.) with its CAD size (L x W, the dimension text written in the space, or the feet and inch size in its name)
 *  and its height (floor to floor from the CAD area statement; double height lobbies 7.10 m). Driveway widths and the two
 *  ramps are marked too. */
export const FLOOR_NAMES = ['Ground floor', 'Podium 1', 'Podium 2', 'Podium 3', 'Podium 4', 'Podium 5']
const HEIGHT = [GROUND_FTF, PARKING_FTF, PARKING_FTF, PARKING_FTF, PARKING_FTF, P5_FTF]
interface Mk { n: string; p: number[]; L: number | null; W: number; dh: boolean }
export interface Marker { name: string; size: string; h: string; p: [number, number, number]; kind: string }

export const markersFor = (k: number): Marker[] => {
  const src = (k === 0 ? PC.GF : k === 1 ? PC['1ST'] : PC.POD).marks as Mk[]
  const y = FLOOR_TOP[k] + 1.9
  const out: Marker[] = src.filter((m) => k === 0 || !/CFO/i.test(m.n)).map((m) => {
    const drive = /driveway/i.test(m.n)
    return {
      name: m.n, kind: drive ? 'drive' : /lift/i.test(m.n) ? 'lift' : /lobby/i.test(m.n) ? 'lobby' : /shop/i.test(m.n) ? 'shop' : 'other',
      size: m.L ? `${m.L.toFixed(2)} × ${m.W.toFixed(2)} m` : `${m.W.toFixed(2)} m wide`,
      h: drive ? `clear ${(HEIGHT[k] - 0.3).toFixed(2)} m` : `H ${(m.dh ? LOBBY_HEIGHT : HEIGHT[k]).toFixed(2)} m`,
      p: [m.p[0], y + (m.dh ? 1.2 : 0), m.p[1]],
    }
  })
  // ramps: the flight leaving this floor (podium 5 has the arriving one)
  RAMPS.forEach((r, i) => {
    const f = Math.min(k, FLOOR_TOP.length - 2), rise = FLOOR_TOP[f + 1] - FLOOR_TOP[f], q = r.S[Math.floor(r.S.length / 2)]
    out.push({ name: `Ramp ${i + 1} · ${FLOOR_NAMES[f].replace('Ground floor', 'GF')} → ${FLOOR_NAMES[f + 1].replace('Podium ', 'P')}`, kind: 'ramp',
      size: `${r.L.toFixed(1)} × ${r.width.toFixed(2)} m`, h: `rise ${rise.toFixed(2)} m · 1 : ${(r.L / rise).toFixed(1)} · two way, keep left`,
      p: [q.p[0], (FLOOR_TOP[f] + FLOOR_TOP[f + 1]) / 2 + 2.2, q.p[1]] })
  })
  return out
}
export const carsOn = (k: number) => (k === 0 ? PC.GF : k === 1 ? PC['1ST'] : PC.POD).cars.length

/** which floor the camera is on (eye about 1.6 m above the floor; drive camera up to 2.4 m) */
export const floorOfY = (y: number) => { let k = 0; for (let i = 1; i < FLOOR_TOP.length; i++) if (y > FLOOR_TOP[i] + 0.6) k = i; return Math.min(k, FLOOR_TOP.length - 1) }

const PRI: Record<string, number> = { lobby: 0, shop: 1, ramp: 2, lift: 3, other: 4, drive: 5 }

export function Markers({ floor, follow }: { floor: number; follow: boolean }) {
  const { camera, size } = useThree()
  const [k, setK] = useState(floor)
  const [cam, setCam] = useState<[number, number]>([0, 0])
  const [full, setFull] = useState<Set<number>>(new Set())
  const t = useRef(1)
  const list = useMemo(() => markersFor(follow ? k : floor), [k, floor, follow])
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, dt) => {
    t.current += dt; if (t.current < 0.35) return; t.current = 0
    if (follow) { const f = floorOfY(camera.position.y); if (f !== k) setK(f); setCam([camera.position.x, camera.position.z]) }
    else if (k !== floor) setK(floor)
    // declutter: labels in priority order, a label that would overlap one already placed shows as a dot
    const placed: [number, number, number, number][] = [], keep = new Set<number>()
    const area = (m: Marker) => { const r = /([\d.]+) × ([\d.]+)/.exec(m.size); return r ? Number(r[1]) * Number(r[2]) : 0 }
    const order = list.map((m, i) => i).sort((a, b) => PRI[list[a].kind] - PRI[list[b].kind] || area(list[b]) - area(list[a]))
    for (const i of order) {
      const m = list[i]; v.set(...m.p).project(camera); if (v.z > 1) continue
      const x = (v.x + 1) / 2 * size.width, y = (1 - v.y) / 2 * size.height
      const w = Math.max(m.name.length * 7, m.size.length * 6.2, m.h.length * 6.2) + 18, h = 48
      const r: [number, number, number, number] = [x - w / 2, y - h / 2, x + w / 2, y + h / 2]
      if (placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue
      placed.push(r); keep.add(i)
    }
    if (keep.size !== full.size || [...keep].some((i) => !full.has(i))) setFull(keep)
  })
  const shown = list.map((m, i) => ({ m, i })).filter(({ m }) => !follow || Math.hypot(m.p[0] - cam[0], m.p[2] - cam[1]) < 32)
  return (
    <group>
      {shown.map(({ m, i }) => (
        <Html key={`${k}-${i}`} position={m.p} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          {full.has(i)
            ? <div className={`mk mk-${m.kind}`}><b>{m.name}</b><span>{m.size}</span><span>{m.h}</span></div>
            : <div className={`mkdot mk-${m.kind}`} title={`${m.name} · ${m.size} · ${m.h}`} />}
        </Html>
      ))}
    </group>
  )
}
