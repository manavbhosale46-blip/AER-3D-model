// Node exporter: builds the same scene graph as the viewer and writes GLB files.
// Usage: npm run export:glb   ->   ../exports/*.glb
import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'

// Minimal FileReader for GLTFExporter binary output in Node
;(globalThis as unknown as { FileReader: unknown }).FileReader = class {
  result: ArrayBuffer | string | null = null
  onloadend: (() => void) | null = null
  readAsArrayBuffer(b: Blob) { b.arrayBuffer().then((x) => { this.result = x; this.onloadend?.() }) }
  readAsDataURL(b: Blob) { b.arrayBuffer().then((x) => { this.result = `data:${b.type || 'application/octet-stream'};base64,${Buffer.from(x).toString('base64')}`; this.onloadend?.() }) }
}

const { buildDevelopment } = await import('../src/models/buildDevelopment')
const { toGlb } = await import('../src/utils/exportGlb')

const out = path.resolve(process.argv[2] || '../exports')
fs.mkdirSync(out, { recursive: true })
const dev = buildDevelopment()

const stats = (o: THREE.Object3D) => {
  let meshes = 0, tris = 0, levels = 0
  const mats = new Set<string>()
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      const m = c as THREE.Mesh; meshes++
      const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3
      mats.add((m.material as THREE.Material).name)
    }
    if (c.userData.kind === 'level') levels++
  })
  return { meshes, triangles: Math.round(tris), levels, materials: mats.size }
}

const write = async (name: string, obj: THREE.Object3D) => {
  const buf = await toGlb(obj)
  const f = path.join(out, name)
  fs.writeFileSync(f, Buffer.from(buf))
  console.log(name.padEnd(28), `${(buf.byteLength / 1e6).toFixed(2)} MB`, JSON.stringify(stats(obj)))
}

// Combined site: everything except the illustrative context (exported separately)
const site = new THREE.Group(); site.name = 'RAM_SAI_SITE'
site.userData = dev.root.userData
dev.root.children.filter((c) => c !== dev.context).slice().forEach((c) => site.add(c))
await write('RAM_SAI_SITE.glb', site)

const ram = new THREE.Group(); ram.name = 'RAM_TOWER_EXPORT'; ram.add(dev.ram)
await write('RAM_TOWER.glb', ram)
const sai = new THREE.Group(); sai.name = 'SAI_TOWER_EXPORT'; sai.add(dev.sai)
await write('SAI_TOWER.glb', sai)
const pod = new THREE.Group(); pod.name = 'PODIUM_LANDSCAPE_EXPORT'; pod.add(dev.podium, dev.deck, dev.ground)
await write('PODIUM_AND_LANDSCAPE.glb', pod)
const ctx = new THREE.Group(); ctx.name = 'CONTEXT_ILLUSTRATIVE_EXPORT'; ctx.add(dev.context)
await write('CONTEXT_ILLUSTRATIVE.glb', ctx)
