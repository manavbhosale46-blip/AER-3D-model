import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, ThreeEvent } from '@react-three/fiber'
import { CameraControls, MeshReflectorMaterial } from '@react-three/drei'
import { EffectComposer, N8AO, Bloom, ToneMapping, Vignette, SMAA } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { buildDevelopment, Development } from '../models/buildDevelopment'
import { applyMode, LightMode } from '../materials/materials'
import { PRESETS } from '../cameras/presets'
import { TOUR } from '../cameras/tour'
import { applyProcTextures } from './textures'
import { applyImpostors } from '../models/landscape/impostors'
import { Walker } from './Walker'
import { Lift } from './Lift'
import { Driver, DriveInfo } from './Driver'
import { Markers } from './Markers'
import type { ViewState, LevelInfo } from './state'

/** Per mode look. HDRIs: Poly Haven CC0 (public/hdri/LICENSE.txt). `sunAz` is where the sun should sit
 *  (degrees, 0 = east, 90 = south, 180 = west): evening sun in the west as in the agency renders. */
// `sky` = target mean sky luminance after normalisation (keeps every HDRI in the same exposure range)
const LOOK: Record<LightMode, { hdri: string; sunAz: number; sun: number; sunColor: string; sky: number; env: number; hemi: number }> = {
  day: { hdri: import.meta.env.BASE_URL + 'hdrp/day', sunAz: 120, sun: 2.6, sunColor: '#fff2e0', sky: 0.55, env: 0.9, hemi: 0.2 },
  evening: { hdri: import.meta.env.BASE_URL + 'hdrp/evening', sunAz: 195, sun: 2.4, sunColor: '#ffb070', sky: 0.32, env: 0.9, hemi: 0.12 },
  night: { hdri: import.meta.env.BASE_URL + 'hdrp/night', sunAz: 240, sun: 0.35, sunColor: '#9fb4ff', sky: 0.07, env: 1.2, hemi: 0.12 },
}

/** Loads an HDR stored losslessly as two PNGs (RGB mantissa + grey exponent, Radiance RGBE split). */
const pngPixels = async (u: string) => {
  const b = await (await fetch(u)).blob()
  const bmp = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(bmp, 0, 0)
  return x.getImageData(0, 0, bmp.width, bmp.height)
}
const loadRgbePng = async (base: string) => {
  const [m, e] = await Promise.all([pngPixels(base + '_m.png'), pngPixels(base + '_e.png')])
  const w = m.width, h = m.height, out = new Float32Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const ex = e.data[i * 4], f = ex === 0 ? 0 : Math.pow(2, ex - 136), j = i * 4  // values clamped below half float max (PMREM targets)
    out[j] = Math.min(m.data[j] * f, 6e4); out[j + 1] = Math.min(m.data[j + 1] * f, 6e4); out[j + 2] = Math.min(m.data[j + 2] * f, 6e4); out[j + 3] = 1
  }
  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.FloatType)
  tex.colorSpace = THREE.LinearSRGBColorSpace; tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = false; tex.flipY = true; tex.needsUpdate = true
  return tex
}

/** ?nofx=1: no post pipeline (software GL check renders); tone mapping moves to the renderer */
const NOREFLECT = typeof location !== 'undefined' && new URLSearchParams(location.search).has('noreflect')
const NOFX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofx')
interface Hdri { tex: THREE.DataTexture; env: THREE.Texture; sun: THREE.Vector3; horizon: THREE.Color; mean: number }
const hdriCache = new Map<string, Promise<Hdri>>()
/** Loads an equirect HDRI, finds its sun (brightest pixel in the upper half) and its horizon colour. */
const loadHdri = (url: string, gl: THREE.WebGLRenderer) => {
  if (!hdriCache.has(url)) hdriCache.set(url, new Promise<Hdri>((res, rej) => {
    loadRgbePng(url).then((tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping
      const { data, width: w, height: h } = tex.image as unknown as { data: Float32Array; width: number; height: number }
      let best = -1, bu = 0, bv = 0, sum = 0, n = 0
      const hor = new THREE.Color(0, 0, 0); let hn = 0
      for (let y = 0; y < h / 2; y += 2) for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4, L = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
        if (L > best) { best = L; bu = x / w; bv = y / h }
        sum += Math.min(L, 50); n++
      }
      const hy = Math.floor(h * 0.485)
      for (let x = 0; x < w; x += 4) { const i = (hy * w + x) * 4; hor.r += data[i]; hor.g += data[i + 1]; hor.b += data[i + 2]; hn++ }
      hor.multiplyScalar(1 / hn)
      // equirect: u -> azimuth, v (row from top) -> elevation
      const az = (bu - 0.5) * Math.PI * 2, el = Math.max(0.05, (0.5 - bv) * Math.PI)
      const sun = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
      const pm = new THREE.PMREMGenerator(gl); const env = pm.fromEquirectangular(tex).texture; pm.dispose()
      res({ tex, env, sun, horizon: hor, mean: sum / n })
    }).catch(rej)
  }))
  return hdriCache.get(url)!
}

export function Scene({ state, onSelect, onReady, devRef, onWalkFloor, onWalkArea, onDrive }: {
  state: ViewState
  onWalkFloor?: (label: string) => void
  onWalkArea?: (a: { label: string; sub?: string } | null) => void
  onDrive?: (i: DriveInfo) => void
  onSelect: (l: LevelInfo | null) => void
  onReady?: () => void
  devRef?: React.MutableRefObject<Development | null>
}) {
  const { gl, scene, camera } = useThree()
  if (NOFX && gl.toneMapping !== THREE.AgXToneMapping) gl.toneMapping = THREE.AgXToneMapping
  ;(window as unknown as { __twin: unknown }).__twin = { gl, scene }
  const dev = useMemo(() => { const t = performance.now(); const d = buildDevelopment(); console.info(`[twin] model built in ${Math.round(performance.now() - t)} ms`); return d }, [])
  if (devRef) devRef.current = dev
  const controls = useRef<CameraControls>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const box = useMemo(() => { const b = new THREE.BoxHelper(new THREE.Object3D(), 0xff7a1a); b.visible = false; return b }, [])
  const mid = useMemo(() => new THREE.Vector3(-4.6, 0, -3.5), [])

  // lighting mode: HDRI sky + reflections, sun aligned with the HDRI sun, fog matched to its horizon
  const [hdriReady, setHdriReady] = useState(false)
  useEffect(() => {
    let alive = true
    const look = LOOK[state.mode]
    applyMode(dev.materials, state.mode)
    loadHdri(look.hdri, gl).then((h) => {
      if (!alive) return
      // rotate the HDRI about Y so its sun sits at the wanted azimuth
      const cur = Math.atan2(h.sun.z, h.sun.x), want = (look.sunAz * Math.PI) / 180
      const rot = cur - want
      scene.background = h.tex; scene.environment = h.env
      scene.backgroundRotation.set(0, rot, 0); scene.environmentRotation.set(0, rot, 0)
      const k = look.sky / Math.max(h.mean, 1e-4)
      scene.backgroundIntensity = k; scene.environmentIntensity = k * look.env
      const dir = h.sun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -rot).normalize()
      dir.y = Math.max(dir.y, state.mode === 'evening' ? 0.12 : 0.35)
      const L = sun.current!, H = hemi.current!
      L.position.copy(dir.normalize().multiplyScalar(400)).add(mid); L.target.position.copy(mid); L.target.updateMatrixWorld()
      L.color.set(look.sunColor); L.intensity = look.sun
      H.intensity = look.hemi; H.color.copy(h.horizon); H.groundColor.set('#3a342c')
      const fc = h.horizon.clone().multiplyScalar(k)
      scene.fog = state.preset.id === 'top' ? null : new THREE.Fog(fc, 600, 2600)
      gl.shadowMap.needsUpdate = true
      setHdriReady(true)
      ;(window as unknown as { __hdriMode: string }).__hdriMode = state.mode
    })
    return () => { alive = false }
  }, [state.mode, state.preset.id, dev, scene, gl, mid])

  // image based trees replace the procedural stand ins; procedural finish textures (browser only)
  useEffect(() => {
    applyImpostors(dev.root)
    applyProcTextures(dev.materials as unknown as Record<string, THREE.Material>)
  }, [dev])

  // interior lights: a fixed pool of point lights moved to the anchors nearest the camera
  // (constant light count, so no shader recompiles while moving between rooms)
  const pool = useMemo(() => Array.from({ length: 6 }, () => new THREE.PointLight('#ffd2a1', 0, 10, 2)), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])

  // floor plan drawings as floor textures (browser only)
  useEffect(() => {
    const loader = new THREE.TextureLoader()
    dev.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (m && m.userData?.planTexture && !m.map) {
        m.map = loader.load(import.meta.env.BASE_URL + m.userData.planTexture); m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 8; m.needsUpdate = true
      }
    })
  }, [dev])

  useEffect(() => { if (sun.current) sun.current.castShadow = state.shadows; gl.shadowMap.needsUpdate = true }, [state.shadows, gl])

  // visibility, isolation, cut, explode
  useEffect(() => {
    dev.ram.visible = state.show.RAM; dev.sai.visible = state.show.SAI
    dev.context.visible = state.show.context
    dev.deck.visible = state.show.landscape && state.explode === 0 && state.isolate === null
    dev.ground.visible = state.show.landscape
    dev.podium.visible = state.show.podium
    const fac = dev.podium.getObjectByName('PODIUM_FACADE_WaveFins')
    if (fac) fac.visible = state.explode === 0 && state.isolate === null
    for (const [grp, key] of [[dev.ram, 'RAM'], [dev.sai, 'SAI'], [dev.podium, 'PODIUM']] as const) {
      grp.children.forEach((g) => {
        const u = g.userData; if (u.kind !== 'level') return
        const cut = state.cut[key as 'RAM' | 'SAI' | 'PODIUM']
        let vis = u.index <= cut
        if (state.isolate) vis = state.isolate.tower === key && state.isolate.id === u.id
        g.visible = vis
        const podiumCount = key === 'PODIUM' ? 0 : 7
        g.position.y = u.baseY + state.explode * (u.index + podiumCount) * 1.0
      })
    }
    gl.shadowMap.needsUpdate = true
  }, [state.show, state.isolate, state.cut, state.explode, dev, gl])

  // section plane: clips architecture only (sky, ground, roads and context stay whole)
  useEffect(() => {
    const keep = new Set(['ground', 'asphalt', 'marking', 'footpath', 'paving', 'context', 'amenityLand'])
    const n = state.section.axis === 'x' ? new THREE.Vector3(-1, 0, 0) : state.section.axis === 'z' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, -1, 0)
    const planes = state.section.on ? [new THREE.Plane(n, state.section.pos)] : []
    gl.localClippingEnabled = true
    Object.entries(dev.materials).forEach(([k, m]) => { if (!keep.has(k)) { m.clippingPlanes = planes; m.clipShadows = true; m.needsUpdate = true } })
  }, [state.section, gl, dev])

  // clicks should reach buildings, not context, ground or trees
  useEffect(() => {
    for (const g of [dev.context, dev.site, dev.ground, dev.deck, dev.mangroves]) g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.raycast = () => {} })
  }, [dev])

  // selection highlight
  useEffect(() => {
    if (!state.selected) { box.visible = false; return }
    const g = [dev.ram, dev.sai, dev.podium].flatMap((t) => t.children).find((c) => c.userData.id === state.selected!.id)
    if (g) { box.setFromObject(g); box.visible = true }
  }, [state.selected, state.explode, state.cut, state.isolate, dev, box])

  // direct camera control for the walkthrough recorder
  useEffect(() => {
    ;(window as unknown as { __cam: unknown }).__cam = (c: { pos: [number, number, number]; target: [number, number, number]; fov: number }) => {
      const cam = camera as THREE.PerspectiveCamera
      cam.fov = c.fov; cam.updateProjectionMatrix()
      controls.current?.setLookAt(...c.pos, ...c.target, false)
    }
    // debug: names of the meshes under a normalised screen point
    (window as unknown as { __scene: unknown; __camera: unknown }).__scene = scene; (window as unknown as { __camera: unknown }).__camera = camera; (window as unknown as { __gl: unknown }).__gl = gl
    // debug: horizontal section of the visible model at height y; for each z line, the x positions where it crosses a
    // surface (and for each x line the z positions), skipping the named groups. Used to check furniture against walls.
    ;(window as unknown as { __slice: unknown }).__slice = (y: number, lo: number, hi: number, step: number, skip: string[]) => {
      const vis = (o: THREE.Object3D | null): boolean => !o || (o.visible && vis(o.parent))
      const meshes: THREE.Object3D[] = []
      scene.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh || !vis(m)) return
        let q: THREE.Object3D | null = m; while (q) { if (skip.includes(q.name)) return; q = q.parent }
        const bb = new THREE.Box3().setFromObject(m); if (bb.min.y > y || bb.max.y < y) return
        meshes.push(m)
      })
      const rc = new THREE.Raycaster(); const out: { a: string; c: number; h: number[] }[] = []
      for (let c = lo; c <= hi; c += step) {
        for (const ax of ['x', 'z']) {
          const o = ax === 'x' ? new THREE.Vector3(lo - 1, y, c) : new THREE.Vector3(c, y, lo - 1)
          const d = ax === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)
          rc.set(o, d); rc.far = hi - lo + 2
          const hits = rc.intersectObjects(meshes, false); if ((window as unknown as { __sliceNames?: boolean }).__sliceNames) { out.push({ a: ax, c: +c.toFixed(2), h: [], n: hits.map((h) => `${h.object.name}<${h.object.parent?.name}@${(ax === 'x' ? h.point.x : h.point.z).toFixed(1)}`) } as never); continue }
          const hs = hits.map((h) => +((ax === 'x' ? h.point.x : h.point.z)).toFixed(3))
          if (hs.length) out.push({ a: ax, c: +c.toFixed(2), h: hs })
        }
      }
      return { n: meshes.length, out }
    }
    ;(window as unknown as { __pick: unknown }).__pick = (x: number, y: number) => {
      const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(x, y), camera)
      const vis = (o: THREE.Object3D | null): boolean => !o || (o.visible && vis(o.parent))
      return rc.intersectObject(scene, true).filter((h) => vis(h.object)).slice(0, 5).map((h) => `${h.object.name}<${h.object.parent?.name}<${h.object.parent?.parent?.name} ${h.distance.toFixed(2)} y${h.point.y.toFixed(3)}`)
    }
  }, [camera, scene])

  // camera presets
  useEffect(() => {
    if (state.walk.on || state.drive.on) return
    const p = [...PRESETS, ...TOUR].find((q) => q.id === state.preset.id); if (!p || !controls.current) return
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = p.fov; cam.updateProjectionMatrix()
    controls.current.setLookAt(...p.pos, ...p.target, !state.instant)
  }, [state.preset, camera, state.instant, state.walk.on, state.drive.on])

  // leaving walk mode: orbit controls pick up from where the walker stands and looks
  // (only on an actual exit: on first load this must not override the opening preset)
  const wasMoving = useRef(state.walk.on || state.drive.on)
  useEffect(() => {
    const moving = state.walk.on || state.drive.on, was = wasMoving.current; wasMoving.current = moving
    if (moving || !was || !controls.current) return
    const d = new THREE.Vector3(); camera.getWorldDirection(d)
    const p = camera.position
    controls.current.setLookAt(p.x, p.y, p.z, p.x + d.x * 4, p.y + d.y * 4, p.z + d.z * 4, false)
  }, [state.walk.on, state.drive.on, camera])

  // drop off floor: real planar reflections (polished nero marble) while the camera is near the porte cochere
  const dropFloor = useMemo(() => {
    let src: THREE.Mesh | null = null
    dev.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (!src && m && !Array.isArray(m) && m.name === 'MAT_Floor_Marble_Nero') src = o as THREE.Mesh })
    if (!src) return null
    const s = src as THREE.Mesh; s.geometry.computeBoundingBox(); const y = s.geometry.boundingBox!.max.y
    const g = s.geometry.clone(); g.translate(0, -y, 0); g.rotateX(Math.PI / 2)
    const bb = s.geometry.boundingBox!; const centre = new THREE.Vector3((bb.min.x + bb.max.x) / 2, y, (bb.min.z + bb.max.z) / 2)
    return { src: s, geo: g, y, centre }
  }, [dev])
  const [nearDrop, setNearDrop] = useState(false)
  useEffect(() => { if (dropFloor) dropFloor.src.visible = !nearDrop }, [nearDrop, dropFloor])
  const frames = useRef(0)
  const [inside, setInside] = useState(false)
  const readySent = useRef(false)
  // furnished flats: only the floors near the camera carry their furniture
  const resiDetails = useMemo(() => { const out: THREE.Object3D[] = []; dev.root.traverse((o) => { if (o.userData.resiDetail) out.push(o) }); return out }, [dev])
  useFrame(() => {
    frames.current++
    const c = camera.position
    for (const o of resiDetails) {
      const u = o.userData, dy = c.y - (u.fl + 1.6), dh = Math.hypot(c.x - u.cx, c.z - u.cz)
      const fy = (window as unknown as { __RESIY?: number }).__RESIY   // screenshot hook: show one floor's furniture
      o.visible = fy !== undefined ? Math.abs(u.fl - fy) < 0.5 : Math.abs(dy) < 11 && dh < 75
    }
    const k = state.mode === 'night' ? 30 : state.mode === 'evening' ? 22 : 14
    const near = dev.anchors.map((a) => ({ a, d: (a.x - c.x) ** 2 + (a.y - c.y) ** 2 + (a.z - c.z) ** 2 })).filter((o) => o.d < 30 * 30).sort((p, q) => p.d - q.d)
    const ins = near.length > 0 && near[0].d < 12 * 12; if (ins !== inside) setInside(ins)
    pool.forEach((l, i) => { const o = near[i]; if (o) { l.position.set(o.a.x, o.a.y, o.a.z); l.intensity = o.a.i * k } else l.intensity = 0 })
    // near plane follows the orbit distance, so rooms can be entered without clipping
    const cam = camera as THREE.PerspectiveCamera
    if (!state.walk.on && !state.drive.on) {
      controls.current?.getTarget(tmp)
      const n = THREE.MathUtils.clamp(c.distanceTo(tmp) * 0.02, 0.04, 0.5)
      if (Math.abs(cam.near - n) > 0.01) { cam.near = n; cam.updateProjectionMatrix() }
    }
    if (dropFloor) { const nd = !NOREFLECT && state.explode === 0 && c.distanceTo(dropFloor.centre) < 55; if (nd !== nearDrop) setNearDrop(nd) }
    if (frames.current > 30 && hdriReady && !readySent.current) { readySent.current = true; setTimeout(() => onReady?.(), 400) }
  })

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    let o: THREE.Object3D | null = e.object
    while (o && o.userData.kind !== 'level') o = o.parent
    if (!o) { onSelect(null); return }
    const u = o.userData
    onSelect({ tower: u.tower, id: u.id, label: u.label, fl: u.fl, height: u.height, use: u.use, source: u.source, index: u.index })
  }

  return (
    <>
      <hemisphereLight ref={hemi} />
      <directionalLight ref={sun} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004} shadow-normalBias={0.12} shadow-radius={3}
        shadow-camera-left={-170} shadow-camera-right={170} shadow-camera-top={170} shadow-camera-bottom={-170}
        shadow-camera-near={1} shadow-camera-far={900} />
      <primitive object={dev.root} onClick={click} onPointerMissed={() => onSelect(null)} />
      {pool.map((l, i) => <primitive key={i} object={l} />)}
      <primitive object={box} />
      {dropFloor && nearDrop && (
        <mesh geometry={dropFloor.geo} rotation-x={-Math.PI / 2} position-y={dropFloor.y} receiveShadow>
          <MeshReflectorMaterial resolution={1024} blur={[420, 120]} mixBlur={0.9} mixStrength={2.4} mixContrast={1.1} mirror={0.6}
            depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.3} color="#ffffff" metalness={0.15} roughness={0.32}
            map={(dropFloor.src.material as THREE.MeshStandardMaterial).map ?? undefined} envMapIntensity={0.15} />
        </mesh>
      )}
      {NOFX ? null : <EffectComposer multisampling={0} enableNormalPass={false}>
        <N8AO aoRadius={inside ? 0.5 : 3} distanceFalloff={inside ? 0.25 : 1.2} intensity={inside ? 1.2 : state.hq ? 2.6 : 2} halfRes={!state.hq} quality={state.hq ? 'high' : 'performance'} />
        <Bloom mipmapBlur intensity={state.mode === 'day' ? 0.1 : 0.6} luminanceThreshold={1.1} luminanceSmoothing={0.15} />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <Vignette offset={0.25} darkness={0.45} />
        <SMAA />
      </EffectComposer>}
      {state.walk.on
        ? <Walker dev={dev} spawn={{ id: state.walk.spawn, n: state.walk.n }} onFloor={onWalkFloor} onArea={onWalkArea} />
        : state.drive.on
        ? <Driver dev={dev} auto={state.drive.auto} n={state.drive.n} from={state.drive.from} onInfo={onDrive} />
        : <CameraControls ref={controls} minDistance={0.3} maxDistance={1400} maxPolarAngle={Math.PI * 0.495} smoothTime={0.6} />}
      <Lift dev={dev} />
      {state.marks.on && <Markers floor={state.marks.floor} follow={state.walk.on || state.drive.on} />}
    </>
  )
}
