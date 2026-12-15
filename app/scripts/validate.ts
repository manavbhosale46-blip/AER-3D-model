// Architectural validation: measures the built model and compares it with values read from the PDF.
// Usage: npm run validate  ->  ../validation/metrics.json (+ console table)
import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { buildDevelopment } from '../src/models/buildDevelopment'
import { RAM, SAI, TowerConfig } from '../src/config/towers'
import { SITE } from '../src/config/site'
import { EDECK_6_FL, terraceLevel, TYPICAL_FTF, EDECK_FTF, P5_FTF, podiumLevels } from '../src/config/levels'
import { signedArea, centroid } from '../src/utils/geometry'

const out = path.resolve(process.argv[2] || '../validation')
fs.mkdirSync(out, { recursive: true })
const dev = buildDevelopment()
const FT = 0.3048
const ftin = (f: number, i: number) => +(f * FT + i * 0.0254).toFixed(4)

// principal axis dimensions of a plate (minimum area rectangle by rotating calipers on 1 deg steps)
const dims = (pts: [number, number][]) => {
  let best = { a: 0, w: 0, d: 0, area: Infinity }
  for (let deg = 0; deg < 90; deg += 0.5) {
    const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
    const xs = pts.map(([x, y]) => x * c + y * s), ys = pts.map(([x, y]) => -x * s + y * c)
    const w = Math.max(...xs) - Math.min(...xs), d = Math.max(...ys) - Math.min(...ys)
    if (w * d < best.area) best = { a: deg, w, d, area: w * d }
  }
  return { width: +best.w.toFixed(2), depth: +best.d.toFixed(2), angleDeg: best.a }
}

const towerReport = (cfg: TowerConfig, grp: THREE.Group) => {
  const lv = grp.children.filter((c) => c.userData.kind === 'level')
  const res = lv.filter((c) => ['residential', 'refuge', 'services'].includes(c.userData.use))
  const box = new THREE.Box3().setFromObject(grp)
  const terr = lv.find((c) => c.userData.use === 'terrace')!
  const typ = res.find((c) => c.userData.use === 'residential')!
  const edeck = lv.filter((c) => c.userData.use === 'amenity_edeck')
  return {
    tower: cfg.name,
    levelsModelled: lv.length,
    habitableFloorsAboveEdeck: res.length,
    refugeFloors: res.filter((c) => c.userData.use === 'refuge').map((c) => c.userData.label),
    edeckLevels: edeck.length,
    typicalFloorToFloor: typ.userData.height,
    edeckFloorToFloor: edeck[0].userData.height,
    firstResidentialFL: res[0].userData.fl,
    terraceFL: +terr.userData.fl.toFixed(2),
    modelTopIncludingCrownAndCore: +box.max.y.toFixed(2),
    plateArea_m2: +Math.abs(signedArea(cfg.plate)).toFixed(1),
    plateDims_m: dims(cfg.plate),
    flatsPerFloor: cfg.flatsPerFloor,
    wings: cfg.wings,
    centroid: centroid(cfg.plate).map((v) => +v.toFixed(2)),
  }
}

const ram = towerReport(RAM, dev.ram), sai = towerReport(SAI, dev.sai)
const st = SITE.stats as Record<string, number>

type Check = { item: string; reference: string; source: string; model: string; delta: string; status: 'PASS' | 'NOTE' | 'FLAG' }
const checks: Check[] = []
const add = (item: string, ref: number | string, source: string, model: number | string, tol?: number, unit = '') => {
  let delta = '', status: Check['status'] = 'NOTE'
  if (typeof ref === 'number' && typeof model === 'number') {
    const d = model - ref; delta = `${d >= 0 ? '+' : ''}${d.toFixed(3)}${unit}`
    status = tol !== undefined ? (Math.abs(d) <= tol ? 'PASS' : 'FLAG') : 'NOTE'
  } else status = ref === model ? 'PASS' : 'FLAG'
  checks.push({ item, reference: `${ref}${typeof ref === 'number' ? unit : ''}`, source, model: `${model}${typeof model === 'number' ? unit : ''}`, delta, status })
}

add('Typical floor to floor (both towers)', ftin(11, 6), 'p24, p31 note 5: 11\'6"', TYPICAL_FTF, 0.01, ' m')
add('E deck floor to floor', ftin(13, 9), 'p24, p28 note 1: 13\'9"', EDECK_FTF, 0.01, ' m')
add('Section dimension, typical', 3.5, 'p24 proposed section: 3500', ram.typicalFloorToFloor, 0.001, ' m')
add('Section dimension, E deck', 4.2, 'p24 proposed section: 4200', ram.edeckFloorToFloor, 0.001, ' m')
add('5th podium to 6th E deck', 4.8, 'p24 proposed section: 4800', P5_FTF, 0.001, ' m')
add('Total amenity height (2 levels)', ftin(27, 7), 'p28 note 2: 27\'7"', 2 * EDECK_FTF, 0.03, ' m')
add('Total amenity height (2 levels), alt. note', ftin(15, 9), 'p24 note 3: 15\'9" (conflict C1)', 2 * EDECK_FTF, 0.03, ' m')
add('Ram habitable floors above E deck', 29, 'massing p44, line count', ram.habitableFloorsAboveEdeck, 0)
add('Sai habitable floors above E deck', 29, 'massing p44, line count', sai.habitableFloorsAboveEdeck, 0)
add('E deck levels per tower', 2, 'p24, p28 to p30, massing p43', ram.edeckLevels, 0)
add('Podium levels above ground', 5, 'p24 "5th podium floor", p27 1st to 4th', podiumLevels().length - 1, 0)
add('Ram flats per floor', 8, 'p47 joint layout plate', RAM.flatsPerFloor, 0)
add('Sai flats per floor', 6, 'p47 joint layout plate', SAI.flatsPerFloor, 0)
add('Amenity open space short side', 12.9, 'p26 at 15 px/m (car stall 2.3 x 5.0 m)', st.amenitySides ? (st.amenitySides as unknown as number[])[0] : 0, 0.6, ' m')
add('Amenity open space long side', 31.3, 'p26 at 15 px/m', st.amenitySides ? (st.amenitySides as unknown as number[])[1] : 0, 0.8, ' m')
add('18.30 m road frontage length', 54.1, 'p26 at 15 px/m', st.frontage18, 1.5, ' m')
add('Jogging track length (location assumed, A9)', 250, 'p52 "jogging track of 250 mtrs"', st.trackCentrelineLength, undefined, ' m')
add('Podium deck level (podium RG)', 21.05, 'derived: P5 16.25 (A3) + 4.80', EDECK_6_FL, undefined, ' m')
add('Ram terrace level', 130.95, 'derived (A3)', ram.terraceFL, undefined, ' m')

const report = {
  generated: new Date().toISOString(),
  scale: { p47_px_per_m: 12.2, p26_px_per_m: 15.0, method: 'amenity open space 12.9 x 31.3 m and 54 m frontage on p26, car stall module on p26' },
  towers: { ram, sai },
  site: {
    plotArea_m2: st.plotArea, podiumArea_m2: st.podiumArea, podiumPerimeter_m: st.podiumPerimeter,
    towerCentroidSpacing_m: st.towerSpacing_centroids, towerClearGap_m: st.towerClearGap,
    rotationFromP47ToNorthUp_deg: (SITE as unknown as { rotation_deg_p47_to_north: number }).rotation_deg_p47_to_north,
  },
  checks,
}
fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(report, null, 2))
console.table(checks.map((c) => ({ status: c.status, item: c.item, ref: c.reference, model: c.model, delta: c.delta })))
console.log(JSON.stringify({ ram, sai, site: report.site }, null, 1))
