import * as THREE from 'three'
import { createMaterials, MaterialLib } from '../materials/materials'
import { buildRamTower } from './towers/RamTower'
import { buildSaiTower } from './towers/SaiTower'
import { buildPodium } from './podium/buildPodium'
import { buildDeckLandscape, buildGroundLandscape } from './landscape/buildLandscape'
import { buildSite, buildContext } from './site/buildSite'
import { buildMangroves } from './site/mangroves'
import { buildInteriors, LightAnchor } from './interiors/buildInteriors'

export interface Development {
  root: THREE.Group
  ram: THREE.Group
  sai: THREE.Group
  podium: THREE.Group
  deck: THREE.Group
  ground: THREE.Group
  site: THREE.Group
  context: THREE.Group
  mangroves: THREE.Group
  anchors: LightAnchor[]
  materials: MaterialLib
}

/** Pure three.js scene graph, shared by the web viewer and the GLB exporter. */
export const buildDevelopment = (M: MaterialLib = createMaterials()): Development => {
  const root = new THREE.Group(); root.name = 'RAM_SAI_DEVELOPMENT'
  root.userData = { source: 'Ram Tower + Sai Tower PPT.pdf (H. Rishabraj), joint layout scheme', units: 'metres', axes: 'X east, Y up, Z south' }
  const ram = buildRamTower(M), sai = buildSaiTower(M)
  const podium = buildPodium(M)
  const deck = buildDeckLandscape(M), ground = buildGroundLandscape(M)
  const site = buildSite(M), context = buildContext(M)
  const mangroves = buildMangroves(M)
  const { anchors } = buildInteriors(ram, podium, M, sai)
  root.add(site, ground, podium, deck, ram, sai, context, mangroves)
  return { root, ram, sai, podium, deck, ground, site, context, mangroves, anchors, materials: M }
}
