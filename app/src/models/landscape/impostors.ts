import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import meta from '../../../public/vegetation/impostors.json'

/** Image based trees (browser only). Cards rendered from CC0 Poly Haven models (jacaranda_tree,
 *  island_tree_02) and a procedural palm by tools/impostor.ts. Each tree = two crossed cards.
 *  Cards are added inside each tree group, so landscape visibility toggles still apply. */
type Card = { file: string; half: number; groundV: number; height: number; width: number }
type Tree = { type: string; x: number; y: number; z: number; h: number; rot: number }
const META = meta as unknown as Record<string, Card[]>

const loader = new THREE.TextureLoader()
const matCache = new Map<string, THREE.MeshStandardMaterial>()
const cardMat = (file: string) => {
  if (!matCache.has(file)) {
    const t = loader.load(import.meta.env.BASE_URL + 'vegetation/' + file); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
    matCache.set(file, new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.32, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95, name: 'MAT_Tree_Card' }))
  }
  return matCache.get(file)!
}

export const applyImpostors = (root: THREE.Object3D) => {
  const groups: THREE.Object3D[] = []
  root.traverse((o) => { if (o.userData.trees && !o.userData.impostored) groups.push(o) })
  let k = 0
  for (const g of groups) {
    const buckets = new Map<string, THREE.BufferGeometry[]>()
    for (const t of g.userData.trees as Tree[]) {
      const kind = t.type === 'palm' ? 'palm' : (k++ % 3 === 0 ? 'jacaranda' : 'island')
      META[kind].forEach((c, i) => {
        const s = t.h / c.height, size = 2 * c.half * s
        const q = new THREE.PlaneGeometry(size, size)
        const n = q.attributes.normal; for (let j = 0; j < n.count; j++) n.setXYZ(j, 0, 1, 0)
        q.translate(0, size / 2 - c.groundV * size, 0)
        q.rotateY(t.rot + (i * Math.PI) / 2)
        q.translate(t.x, t.y, t.z)
        if (!buckets.has(c.file)) buckets.set(c.file, [])
        buckets.get(c.file)!.push(q.toNonIndexed())
      })
    }
    g.children.forEach((m) => { m.visible = false })
    for (const [file, gs] of buckets) {
      const m = new THREE.Mesh(mergeGeometries(gs)!, cardMat(file))
      m.name = `${g.name}_Card_${file}`; m.castShadow = true; m.receiveShadow = true; m.raycast = () => {}
      g.add(m)
    }
    g.userData.impostored = true
  }
}
