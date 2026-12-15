import { RAM } from '../../../config/towers'
import { buildTower } from '../buildTower'
import type { MaterialLib } from '../../../materials/materials'
/** Ram Tower: 4 wing pinwheel, 8 flats per floor (PDF p47), section heights PDF p24. */
export const buildRamTower = (M: MaterialLib) => buildTower(RAM, M)
