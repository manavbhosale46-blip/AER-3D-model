// Re-loads each exported GLB and reports hierarchy, levels and materials (round trip check).
import fs from 'node:fs'
import path from 'node:path'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
const dir = path.resolve(process.argv[2] || '../exports')
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.glb'))) {
  const buf = fs.readFileSync(path.join(dir, f))
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const gltf = await new Promise<any>((res, rej) => new GLTFLoader().parse(ab, '', res, rej))
  let meshes = 0, levels = 0; const mats = new Set<string>(); const tops: string[] = []
  gltf.scene.traverse((o: any) => { if (o.isMesh) { meshes++; mats.add(o.material.name) } if (o.userData?.kind === 'level') levels++ })
  gltf.scene.children.forEach((c: any) => tops.push(`${c.name}[${c.children.length}]`))
  const ex = gltf.scene.getObjectByName('RAM_R15_15TH_FLOOR_REFUGE_') || gltf.scene.getObjectByName('SAI_R15_15TH_FLOOR_REFUGE_')
  console.log(f.padEnd(28), { meshes, levels, materials: mats.size, top: tops.join(' '), sampleLevel: ex ? `${ex.name} y=${ex.position.y.toFixed(2)} use=${ex.userData.use}` : '-' })
}
