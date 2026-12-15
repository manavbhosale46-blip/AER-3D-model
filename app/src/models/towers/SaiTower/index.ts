import { SAI } from '../../../config/towers'
import { buildTower } from '../buildTower'
import type { MaterialLib } from '../../../materials/materials'
/** Sai Tower: 3 wing fan, 6 flats per floor (PDF p47), vertical scheme from massing p44. */
export const buildSaiTower = (M: MaterialLib) => buildTower(SAI, M)
