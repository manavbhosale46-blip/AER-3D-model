import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Poly, P2 } from '../config/site'

/** Plan (x east, y south) -> world (X east, Y up, Z south). */
export const toShape = (pts: Poly) => {
  const s = new THREE.Shape()
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, -y) : s.moveTo(x, -y)))
  s.closePath()
  return s
}

/** Vertical prism of a plan polygon from y0 to y0 + h. */
export const prism = (pts: Poly, y0: number, h: number) => {
  const g = new THREE.ExtrudeGeometry(toShape(pts), { depth: h, bevelEnabled: false, curveSegments: 1 })
  g.rotateX(-Math.PI / 2)
  g.translate(0, y0, 0)
  return g
}

/** Flat ring (outer minus inner) at height y. */
export const ringCap = (outer: Poly, inner: Poly, y: number) => {
  const sh = toShape(outer)
  const hole = new THREE.Path()
  inner.forEach(([x, z], i) => (i ? hole.lineTo(x, -z) : hole.moveTo(x, -z)))
  hole.closePath(); sh.holes.push(hole)
  const g = new THREE.ShapeGeometry(sh)
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0)
  return g
}

/** Flat horizontal cap (top face only). */
export const cap = (pts: Poly, y: number) => {
  const g = new THREE.ShapeGeometry(toShape(pts))
  g.rotateX(-Math.PI / 2)
  g.translate(0, y, 0)
  return g
}

export const signedArea = (pts: Poly) => {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]; const [x2, y2] = pts[(i + 1) % pts.length]
    a += x1 * y2 - x2 * y1
  }
  return a / 2
}

/** Edges with outward normals (plan coords). */
export const edges = (pts: Poly) => {
  const ccw = signedArea(pts) > 0 // in x east / y south coords, >0 means clockwise visually
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length]
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    const tx = dx / len, ty = dy / len
    // outward normal
    const nx = ccw ? ty : -ty
    const ny = ccw ? -tx : tx
    return { a, b, len, tx, ty, nx, ny }
  })
}

/** Vertical wall strip along a polyline ring (outer faces only, double sided via material if needed). */
export const wallRing = (pts: Poly, y0: number, h: number) => {
  const pos: number[] = [], idx: number[] = [], uv: number[] = []
  let u = 0
  edges(pts).forEach((e, i) => {
    const base = i * 4
    pos.push(e.a[0], y0, e.a[1], e.b[0], y0, e.b[1], e.b[0], y0 + h, e.b[1], e.a[0], y0 + h, e.a[1])
    uv.push(u, 0, u + e.len, 0, u + e.len, h, u, h)
    u += e.len
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Box positioned in world space, axis aligned to an edge direction. */
export const orientedBox = (cx: number, cy: number, cz: number, w: number, h: number, d: number, angle: number) => {
  const g = new THREE.BoxGeometry(w, h, d)
  g.rotateY(angle)
  g.translate(cx, cy, cz)
  return g
}

export const merge = (gs: THREE.BufferGeometry[]) => {
  const clean = gs.filter(Boolean).map((g) => (g.index ? g.toNonIndexed() : g))
  clean.forEach((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)) })
  if (!clean.length) { const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute([], 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute([], 2)); return e }
  const m = mergeGeometries(clean, false)
  gs.forEach((g) => g.dispose())
  return m!
}

export const mesh = (name: string, g: THREE.BufferGeometry, m: THREE.Material, cast = true, receive = true) => {
  const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = cast; o.receiveShadow = receive; return o
}

export const pointInPoly = (p: P2, pts: Poly) => {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j]
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export const distToPoly = (p: P2, pts: Poly) => {
  let best = Infinity
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
  }
  return best
}

export const polyBounds = (pts: Poly) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}

export const centroid = (pts: Poly): P2 => {
  let x = 0, y = 0, a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]
    const f = x1 * y2 - x2 * y1; a += f; x += (x1 + x2) * f; y += (y1 + y2) * f
  }
  a /= 2
  return [x / (6 * a), y / (6 * a)]
}

/** Deterministic random for reproducible scatter. */
export const rng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}

/** inward (d > 0) offset of a simple polygon with mitred corners (clamped), correct for concave corners too */
export const offsetPoly = (pts: Poly, d: number): Poly => {
  const n = pts.length
  let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1] }
  const s = area > 0 ? 1 : -1   // left normal points inward for counter clockwise (in x, z)
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]
    const t0 = [p[0] - a[0], p[1] - a[1]], t1 = [b[0] - p[0], b[1] - p[1]]
    const l0 = Math.hypot(t0[0], t0[1]) || 1, l1 = Math.hypot(t1[0], t1[1]) || 1
    const n0 = [-t0[1] / l0 * s, t0[0] / l0 * s], n1 = [-t1[1] / l1 * s, t1[0] / l1 * s]
    const m = [n0[0] + n1[0], n0[1] + n1[1]], ml = Math.hypot(m[0], m[1]) || 1
    const c = Math.max(0.35, (m[0] / ml) * n0[0] + (m[1] / ml) * n0[1])
    return [p[0] + (m[0] / ml) * d / c, p[1] + (m[1] / ml) * d / c] as [number, number]
  })
}
