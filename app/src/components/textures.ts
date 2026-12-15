import * as THREE from 'three'

/** Procedural finish textures, generated once in the browser (GLB export keeps plain colours). */
const cache = new Map<string, THREE.CanvasTexture>()
const rnd = (s: number) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }

const make = (kind: string): { tex: THREE.CanvasTexture; repeat: number } | null => {
  const c = document.createElement('canvas'); const S = 512; c.width = c.height = S
  const g = c.getContext('2d')!; const r = rnd(kind.length * 977 + 13)
  let repeat = 1
  if (kind === 'wood') {
    // oak planks 0.2 m x 1.6 m: texture covers 1.6 x 1.6 m
    repeat = 1 / 1.6
    const n = 8, pw = S / n
    for (let i = 0; i < n; i++) {
      const off = r() * S
      g.fillStyle = "rgb(190,158,115)"; g.fillRect(i * pw, 0, pw, S)
      for (let k = -2; k < 2; k++) {
        const y0 = off + k * S * 0.62, base = 150 + r() * 40
        g.fillStyle = `rgb(${base + 40},${base + 8},${base - 35})`; g.fillRect(i * pw, y0, pw, S * 0.62)
        for (let l = 0; l < 26; l++) { g.strokeStyle = `rgba(90,60,30,${0.05 + r() * 0.08})`; g.lineWidth = 0.5 + r() * 1.4; const x = i * pw + r() * pw; g.beginPath(); g.moveTo(x, y0); g.bezierCurveTo(x + r() * 6 - 3, y0 + S * 0.2, x + r() * 6 - 3, y0 + S * 0.4, x + r() * 4 - 2, y0 + S * 0.62); g.stroke() }
        g.fillStyle = 'rgba(40,25,10,0.35)'; g.fillRect(i * pw, y0, pw, 1.5)
      }
      g.fillStyle = 'rgba(40,25,10,0.4)'; g.fillRect(i * pw, 0, 1.5, S)
    }
  } else if (kind === 'marble' || kind === 'marbleTile') {
    repeat = kind === 'marbleTile' ? 1 / 1.2 : 1
    g.fillStyle = '#f3efe8'; g.fillRect(0, 0, S, S)
    for (let v = 0; v < 14; v++) {
      g.strokeStyle = `rgba(${120 + r() * 40},${115 + r() * 30},${110 + r() * 30},${0.08 + r() * 0.22})`; g.lineWidth = 0.6 + r() * 2.2
      let x = r() * S, y = 0; g.beginPath(); g.moveTo(x, y)
      while (y < S) { x += (r() - 0.45) * 40; y += 12 + r() * 30; g.lineTo(x, y) }
      g.stroke()
    }
    if (kind === 'marbleTile') { g.fillStyle = 'rgba(150,140,130,0.5)'; g.fillRect(0, 0, S, 2); g.fillRect(0, 0, 2, S); g.fillRect(S / 2, 0, 1.5, S); g.fillRect(0, S / 2, S, 1.5) }
  } else if (kind === 'granite' || kind === 'basalt') {
    // black galaxy granite: near black with grey, white and bronze flecks; basalt: rough grey black
    repeat = kind === 'granite' ? 1 / 0.9 : 1 / 1.5
    g.fillStyle = kind === 'granite' ? '#151413' : '#2f2d2b'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 2600; i++) { const v = 25 + r() * 40; g.fillStyle = `rgba(${v},${v - 2},${v - 4},0.7)`; g.beginPath(); g.arc(r() * S, r() * S, 1 + r() * 5, 0, 7); g.fill() }
    const n = kind === 'granite' ? 1400 : 500
    for (let i = 0; i < n; i++) {
      const t = r(); g.fillStyle = t < 0.55 ? `rgba(230,228,222,${0.5 + r() * 0.5})` : t < 0.8 ? `rgba(196,160,104,${0.5 + r() * 0.5})` : `rgba(120,118,114,0.8)`
      const x = r() * S, y = r() * S, w = 0.8 + r() * (kind === 'granite' ? 2.2 : 3.5); g.fillRect(x, y, w, w * (0.5 + r()))
    }
  } else if (kind === 'linearPanel') {
    // champagne metal linear soffit: 300 mm planks with shadow gaps, light brushing
    repeat = 1 / 2.4
    g.fillStyle = '#f1e6d2'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${200 + r() * 40},${185 + r() * 40},${160 + r() * 40},0.06)`; g.fillRect(r() * S, 0, 1, S) }
    g.fillStyle = 'rgba(95,80,60,0.55)'; for (let k = 0; k < 8; k++) g.fillRect((k * S) / 8, 0, 2, S)
  } else if (kind === 'darkMarbleTile') {
    // nero marquina style floor: dark grey ground, fine white crackle veins, 1.2 m tiles with tight joints
    repeat = 1 / 2.4
    g.fillStyle = '#232221'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 900; i++) { const v = 34 + r() * 26; g.fillStyle = `rgba(${v},${v},${v + 2},0.35)`; g.beginPath(); g.arc(r() * S, r() * S, 4 + r() * 18, 0, 7); g.fill() }
    for (let v = 0; v < 90; v++) {
      g.strokeStyle = `rgba(${190 + r() * 40},${190 + r() * 40},${190 + r() * 40},${0.05 + r() * 0.22})`; g.lineWidth = 0.3 + r() * 0.9
      let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y)
      const ang = r() * 6.28; for (let k = 0; k < 6 + r() * 10; k++) { x += Math.cos(ang + (r() - 0.5) * 2.2) * (6 + r() * 18); y += Math.sin(ang + (r() - 0.5) * 2.2) * (6 + r() * 18); g.lineTo(x, y) }
      g.stroke()
    }
    g.fillStyle = 'rgba(12,12,12,0.85)'; for (const t of [0, S / 2]) { g.fillRect(t, 0, 1.6, S); g.fillRect(0, t, S, 1.6) }
  } else if (kind === 'concrete') {
    repeat = 1 / 4
    g.fillStyle = '#a3a5a7'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 4000; i++) { const v = 130 + r() * 60; g.fillStyle = `rgba(${v},${v},${v + 3},0.25)`; g.fillRect(r() * S, r() * S, 2 + r() * 6, 2 + r() * 6) }
  } else if (kind === 'fabric') {
    repeat = 3
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, S, S)
    for (let y = 0; y < S; y += 3) { g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.1})`; g.fillRect(0, y, S, 1) }
    for (let x = 0; x < S; x += 3) { g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.06})`; g.fillRect(x, 0, 1, S) }
  } else if (kind === 'rug') {
    repeat = 1 / 3
    g.fillStyle = '#c9bca9'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 9000; i++) { const v = 160 + r() * 60; g.fillStyle = `rgba(${v},${v - 12},${v - 30},0.3)`; g.fillRect(r() * S, r() * S, 2, 2) }
    g.strokeStyle = 'rgba(110,90,70,0.5)'; g.lineWidth = 10; g.strokeRect(30, 30, S - 60, S - 60)
  } else if (kind === 'tile') {
    repeat = 1 / 0.5
    g.fillStyle = '#a7dbe3'; g.fillRect(0, 0, S, S)
    const n = 8; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = r() * 20; g.fillStyle = `rgb(${130 + v},${200 + v / 2},${210 + v / 2})`; g.fillRect(i * S / n + 2, j * S / n + 2, S / n - 4, S / n - 4) }
  } else if (kind === 'art') {
    const pal = ['#c9a27a', '#8a5a3c', '#e8dcc8', '#3e4a4f', '#b86b4b', '#d9c3a0']
    g.fillStyle = '#efe7da'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 9; i++) { g.fillStyle = pal[Math.floor(r() * pal.length)]; g.globalAlpha = 0.55 + r() * 0.4; g.beginPath(); g.ellipse(r() * S, r() * S, 40 + r() * 160, 20 + r() * 90, r() * 3, 0, Math.PI * 2); g.fill() }
    g.globalAlpha = 1
  } else if (kind === 'mosaic') {
    // 25 mm glass mosaic in bronze, coffee and sand, dark grout: tile covers 0.5 x 0.5 m
    repeat = 1 / 0.5
    g.fillStyle = '#2c2119'; g.fillRect(0, 0, S, S)
    const n = 20, q = S / n, pal = [[138, 104, 74], [110, 82, 60], [170, 135, 98], [92, 68, 50], [190, 158, 118], [124, 96, 72]]
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = pal[Math.floor(r() * pal.length)], v = (r() - 0.5) * 18; g.fillStyle = `rgb(${c[0] + v},${c[1] + v},${c[2] + v})`; g.fillRect(i * q + 1.5, j * q + 1.5, q - 3, q - 3); g.fillStyle = 'rgba(255,240,210,0.18)'; g.fillRect(i * q + 2, j * q + 2, q - 6, 2) }
  } else if (kind === 'onyx') {
    // honey onyx: cream ground, flowing amber, rust and chocolate veins: tile covers 1.2 m
    repeat = 1 / 1.2
    const gr = g.createLinearGradient(0, 0, S, 0); gr.addColorStop(0, '#f4e2c6'); gr.addColorStop(0.5, '#fbeedb'); gr.addColorStop(1, '#efd6b4'); g.fillStyle = gr; g.fillRect(0, 0, S, S)
    const cols = ['rgba(196,120,62,0.55)', 'rgba(140,70,40,0.5)', 'rgba(230,170,110,0.5)', 'rgba(90,50,30,0.45)', 'rgba(250,230,200,0.7)']
    for (let k = 0; k < 26; k++) {
      g.strokeStyle = cols[k % cols.length]; g.lineWidth = 2 + r() * 14; g.beginPath()
      const x0 = S * (0.3 + r() * 0.4), a = 20 + r() * 60, ph = r() * 6, fr = 0.008 + r() * 0.01
      for (let y = 0; y <= S; y += 8) { const x = x0 + Math.sin(y * fr + ph) * a + Math.sin(y * fr * 3.1 + ph) * a * 0.25 + (k - 13) * 4; y ? g.lineTo(x, y) : g.moveTo(x, y) }
      g.stroke()
    }
  } else if (kind === 'carpet') {
    // banquet carpet: sand ground with a loose pebble pattern in gold, taupe and grey: tile covers 2 m
    repeat = 1 / 2
    g.fillStyle = '#e4d6bd'; g.fillRect(0, 0, S, S)
    const pal = ['#c8ab7a', '#b8ad9c', '#d9c29a', '#a89a86', '#efe4d0']
    for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S, rx = 18 + r() * 40, ry = 14 + r() * 32; g.fillStyle = pal[i % pal.length]; g.beginPath(); g.ellipse(x, y, rx, ry, r() * 3, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(120,100,70,0.45)'; g.lineWidth = 2; g.stroke() }
  } else if (kind === 'mural') {
    // creche mural (0..1 UVs): rolling sage and olive hills with leaf sprays and long necked dinosaurs
    g.fillStyle = '#efe4cf'; g.fillRect(0, 0, S, S)
    const hill = (y: number, a: number, f: number, ph: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, S); for (let x = 0; x <= S; x += 8) g.lineTo(x, y + Math.sin(x * f + ph) * a); g.lineTo(S, S); g.fill() }
    hill(230, 60, 0.018, 0.5, '#c9b27c'); hill(260, 70, 0.012, 2.2, '#93a070'); hill(330, 40, 0.02, 4, '#b7ba8c'); hill(400, 25, 0.016, 1, '#e2d3b2')
    const dino = (x: number, y: number, k: number) => {
      g.fillStyle = '#6f7d52'; g.beginPath(); g.ellipse(x, y, 60 * k, 30 * k, 0, 0, Math.PI * 2); g.fill()
      g.beginPath(); g.moveTo(x + 40 * k, y - 15 * k); g.quadraticCurveTo(x + 70 * k, y - 110 * k, x + 100 * k, y - 120 * k); g.lineTo(x + 110 * k, y - 108 * k); g.quadraticCurveTo(x + 80 * k, y - 95 * k, x + 60 * k, y); g.fill()
      g.beginPath(); g.moveTo(x - 55 * k, y); g.quadraticCurveTo(x - 110 * k, y + 5 * k, x - 140 * k, y + 30 * k); g.lineTo(x - 50 * k, y + 15 * k); g.fill()
      for (const dx of [-35, -10, 20, 40]) g.fillRect(x + dx * k, y + 15 * k, 12 * k, 45 * k)
    }
    dino(330, 330, 1.2); dino(120, 380, 0.75)
    g.strokeStyle = '#7f8c5c'; g.lineWidth = 3
    for (let i = 0; i < 9; i++) { const x = 20 + r() * (S - 40), y = 330 + r() * 120; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + k * 10, y - 50, x + k * 18, y - 80 - r() * 30); g.stroke() } }
  } else return null
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  return { tex, repeat }
}

/** Photo scanned PBR sets (Poly Haven, CC0; public/textures/LICENSE.txt), by material name.
 *  size = real width of one texture tile in metres (UVs are in metres); tint = how far the material colour goes to white. */
const SCAN: Record<string, { set: string; size: number; tint: number; rough?: number }> = {
  MAT_Floor_Oak: { set: 'laminate_floor_02', size: 1.7, tint: 0.85, rough: 1 },
  MAT_Walnut: { set: 'black_oak_veneer', size: 1.0, tint: 0.8, rough: 0.9 },
  MAT_Ash: { set: 'oak_veneer_01', size: 1.83, tint: 0.85, rough: 0.9 },
  MAT_Parking_Epoxy: { set: 'smooth_concrete_floor', size: 2.0, tint: 0.7, rough: 0.9 },
  MAT_Fabric_Ivory: { set: 'rough_linen', size: 0.6, tint: 0.2 },
  MAT_Fabric_Taupe: { set: 'rough_linen', size: 0.6, tint: 0 },
  MAT_Fabric_Cognac: { set: 'rough_linen', size: 0.6, tint: 0 },
  MAT_Rug: { set: 'rough_linen', size: 0.9, tint: 0 },
}
const scanCache = new Map<string, { diff: THREE.Texture; nor: THREE.Texture; rough: THREE.Texture }>()
const loadScan = (set: string, size: number) => {
  const key = set + size
  if (!scanCache.has(key)) {
    const L = new THREE.TextureLoader(), base = import.meta.env.BASE_URL + 'textures/' + set + '/'
    const t = (n: string, srgb: boolean) => { const x = L.load(base + n + '.jpg'); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(1 / size, 1 / size); x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x }
    scanCache.set(key, { diff: t('diff', true), nor: t('nor', false), rough: t('rough', false) })
  }
  return scanCache.get(key)!
}

export const applyProcTextures = (materials: Record<string, THREE.Material>) => {
  for (const m of Object.values(materials)) {
    const sc = SCAN[m.name]
    if (sc) {
      const sm = m as THREE.MeshStandardMaterial
      if (sm.userData.scanned) continue
      const t = loadScan(sc.set, sc.size)
      sm.map = t.diff; sm.normalMap = t.nor; sm.roughnessMap = t.rough
      if (sc.rough !== undefined) sm.roughness = sc.rough
      sm.color.lerp(new THREE.Color('#ffffff'), sc.tint)
      sm.userData.scanned = true; sm.needsUpdate = true
      continue
    }
    const kind = m.userData?.procTex as string | undefined
    const sm = m as THREE.MeshStandardMaterial
    if (!kind || sm.map) continue
    if (!cache.has(kind)) { const t = make(kind); if (!t) continue; t.tex.repeat.set(t.repeat, t.repeat); cache.set(kind, t.tex) }
    sm.map = cache.get(kind)!
    if (kind === 'onyx') { sm.emissiveMap = sm.map; sm.emissive.set('#ffffff') }   // backlit: the veins glow
    // texture carries the pattern; keep the material colour as a tint, lifted toward white
    sm.color.lerp(new THREE.Color('#ffffff'), kind === 'art' || ['granite', 'basalt', 'darkMarbleTile', 'linearPanel', 'mosaic', 'onyx', 'carpet', 'mural'].includes(kind) ? 1 : 0.35)
    sm.needsUpdate = true
  }
}
