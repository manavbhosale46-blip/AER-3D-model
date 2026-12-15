import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

/** Exports a scene graph to binary glTF. Object names, material names and the
 *  tower > level > component hierarchy are preserved. */
export const toGlb = (root: THREE.Object3D): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    new GLTFExporter().parse(root, (r) => resolve(r as ArrayBuffer), reject, { binary: true, onlyVisible: false })
  })

export const exportGlb = async (root: THREE.Object3D, name: string) => {
  const buf = await toGlb(root)
  const url = URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
