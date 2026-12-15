import * as THREE from 'three'
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh'
import type { Development } from '../models/buildDevelopment'

/** Ray casts against the model near a moving point (BVH built lazily per mesh), as the walker does. Parked cars are
 *  instanced and not included: the driver checks them against the CAD slots instead. */
const SKIP = /mangrove|impostor|tree|palm|leaf|foliage|plant|sky|glow|led|cloud|_glassClear$/i
interface Item { mesh: THREE.Mesh; box: THREE.Box3 }

export const makeCollider = (dev: Development, radius = 30) => {
  const items: Item[] = []
  dev.root.updateMatrixWorld(true)
  dev.root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material
    if (SKIP.test(m.name) || SKIP.test(mat?.name ?? '') || (mat && mat.alphaTest > 0) || /^POD_G_(Retail_Glazing|Storefront_Mullions)/.test(m.name)) return
    let p: THREE.Object3D | null = m
    while (p) { if (p.userData?.trees || p.name === 'CONTEXT_MANGROVES') return; p = p.parent }
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    items.push({ mesh: m, box: m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld) })
  })
  let near: Item[] = []; const at = new THREE.Vector3(1e9, 0, 0)
  const shown = (o: THREE.Object3D) => { let p: THREE.Object3D | null = o; while (p) { if (!p.visible) return false; p = p.parent } return true }
  const refresh = (pos: THREE.Vector3) => {
    if (at.distanceTo(pos) < radius / 4) return
    at.copy(pos)
    const q = new THREE.Box3(pos.clone().addScalar(-radius), pos.clone().addScalar(radius))
    near = items.filter((it) => it.box.intersectsBox(q))
    for (const it of near) { const g = it.mesh.geometry as THREE.BufferGeometry & { boundsTree?: unknown }; if (!g.boundsTree) (computeBoundsTree as unknown as (this: THREE.BufferGeometry) => void).call(g) }
  }
  const rc = new THREE.Raycaster(); (rc as unknown as { firstHitOnly: boolean }).firstHitOnly = true
  const hits: THREE.Intersection[] = []
  const cast = (o: THREE.Vector3, d: THREE.Vector3, far: number) => {
    rc.set(o, d); rc.far = far
    let best: THREE.Intersection | null = null
    for (const it of near) {
      if (!shown(it.mesh)) continue
      hits.length = 0; acceleratedRaycast.call(it.mesh, rc, hits)
      for (const h of hits) if (!best || h.distance < best.distance) best = h
    }
    return best
  }
  const down = new THREE.Vector3(0, -1, 0), o = new THREE.Vector3()
  const groundAt = (x: number, top: number, z: number, far: number) => { const h = cast(o.set(x, top, z), down, far); return h ? h.point.y : null }
  return { refresh, cast, groundAt }
}
