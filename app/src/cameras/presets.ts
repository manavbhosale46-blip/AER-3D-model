import { SITE } from '../config/site'
import { centroid, distToPoly, pointInPoly } from '../utils/geometry'
import { terraceLevel, EDECK_6_FL } from '../config/levels'

const ram = centroid(SITE.ramPlate), sai = centroid(SITE.saiPlate)
const mid: [number, number] = [(ram[0] + sai[0]) / 2, (ram[1] + sai[1]) / 2]
const H = terraceLevel()
// a point on the jogging track (tree free band) on the east side of the deck
const clearance = (p: [number, number]) =>
  pointInPoly(p, SITE.ramPlate) || pointInPoly(p, SITE.saiPlate) ? -1 : Math.min(distToPoly(p, SITE.ramPlate), distToPoly(p, SITE.saiPlate))
const tp = SITE.trackInner.reduce((a, b) => (clearance(b) > clearance(a) ? b : a))
const r18 = SITE.road18, f = [(r18[0][0] + r18[1][0]) / 2, (r18[0][1] + r18[1][1]) / 2]

const HS = [0.771 * 40, 0.637 * 40]   // shift along the hero view's screen left

export interface CamPreset { id: string; label: string; pos: [number, number, number]; target: [number, number, number]; fov: number }
/** world = (x east, y up, z south) */
export const PRESETS: CamPreset[] = [
  // opening view and Reset view: both towers whole, crown to street, set right of centre so the side panel does not cover them
  { id: 'hero', label: 'Hero aerial', pos: [mid[0] - 0.637 * 380 - HS[0], 150, mid[1] + 0.771 * 380 - HS[1]], target: [mid[0] - HS[0], 62, mid[1] - HS[1]], fov: 35 },
  { id: 'front', label: 'Front elevation', pos: [mid[0], 70, mid[1] + 420], target: [mid[0], 68, mid[1]], fov: 28 },
  { id: 'rear', label: 'Rear elevation', pos: [mid[0], 70, mid[1] - 420], target: [mid[0], 68, mid[1]], fov: 28 },
  { id: 'east', label: 'East elevation', pos: [mid[0] + 420, 70, mid[1]], target: [mid[0], 68, mid[1]], fov: 28 },
  { id: 'west', label: 'West elevation', pos: [mid[0] - 420, 70, mid[1]], target: [mid[0], 68, mid[1]], fov: 28 },
  { id: 'threequarter', label: 'Three quarter', pos: [mid[0] + 210, 95, mid[1] + 250], target: [mid[0], 60, mid[1]], fov: 32 },
  { id: 'top', label: 'Top view', pos: [mid[0], 1500, mid[1] + 0.01], target: [mid[0], 0, mid[1]], fov: 7 },
  { id: 'entrance', label: 'Ground entrance', pos: [f[0] - 14, 1.7, f[1] + 19.5], target: [f[0] + 4, 9, f[1] - 10], fov: 62 },
  { id: 'podium', label: 'Podium view', pos: [mid[0] + 75, EDECK_6_FL + 30, mid[1] + 70], target: [mid[0], EDECK_6_FL + 4, mid[1]], fov: 45 },
  { id: 'landscape', label: 'Landscape view', pos: [tp[0] + 0.8, EDECK_6_FL + 1.7, tp[1]], target: [mid[0], EDECK_6_FL + 14, mid[1] - 6], fov: 66 },
  { id: 'ram', label: 'Ram Tower hero', pos: [ram[0] + 125, 28, ram[1] + 175], target: [ram[0], 70, ram[1]], fov: 42 },
  { id: 'sai', label: 'Sai Tower hero', pos: [sai[0] - 120, 28, sai[1] - 175], target: [sai[0], 70, sai[1]], fov: 42 },
  { id: 'facade', label: 'Façade close up', pos: [ram[0] + 34, 92, ram[1] + 40], target: [ram[0] + 8, 98, ram[1] + 10], fov: 40 },
  { id: 'street', label: 'Street view', pos: [ram[0] - 105, 7, ram[1] + 125], target: [mid[0] + 6, 58, mid[1]], fov: 44 },
  { id: 'crown', label: 'Crown close up', pos: [sai[0] + 40, H + 18, sai[1] + 45], target: [sai[0], H, sai[1]], fov: 40 },
]
