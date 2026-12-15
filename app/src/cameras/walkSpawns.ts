import { TOUR } from './tour'
import { RAM } from '../config/towers'

/** Places a walker can jump to (the lift buttons). The walker stands on whatever floor is found
 *  straight below `from` (x, y, z), facing `look` (x, z). Positions reuse the checked tour stops. */
export interface Spawn { id: string; label: string; floor: string; from: [number, number, number]; look: [number, number] }

const stop = (id: string) => TOUR.find((t) => t.id === id)!
const fl = (id: string) => RAM.levels.find((l) => l.id === id)!.fl
const fromStop = (id: string, label: string, floor: string, dy = 0.4): Spawn => {
  const s = stop(id)
  return { id: 'w_' + id.slice(2), label, floor, from: [s.pos[0], s.pos[1] + dy, s.pos[2]], look: [s.target[0], s.target[2]] }
}

export const SPAWNS: Spawn[] = [
  // inside the podium glazing line, on the driveway, facing the drop off
  { ...fromStop('t_drive', 'Drop off', 'Ground'), id: 'w_drop', from: [stop('t_drive').pos[0], 2.0, stop('t_drive').pos[2] - 6], look: [stop('t_drive').target[0], stop('t_drive').target[2]] },
  fromStop('t_lobby', 'Sai lobby', 'Ground'),
  // outside the open entrance doors, looking in (walk straight ahead to enter)
  { id: 'w_ramdoor', label: 'Ram lobby doors', floor: 'Ground', from: [23.1, 2.0, 4.1], look: [16.4, 10.1] },
  { id: 'w_lift', label: 'Ram lift (ground)', floor: 'Ground', from: [3.55, 2.0, 17.3], look: [3.55, 12.0] },
  { id: 'w_saidoor', label: 'Sai lobby doors', floor: 'Ground', from: [8.2, 2.0, -27.4], look: [-0.44, -29.9] },
  fromStop('t_parking', 'Parking', 'Podium 1'),
  fromStop('t_pool', 'Swimming pool', '6th floor deck'),
  fromStop('t_sculpture', 'Sculpture plaza', '6th floor deck'),
  fromStop('t_party', 'Party lawn', '6th floor deck'),
  fromStop('t_lounge', "Reader's lounge and creche", '7th floor'),
  fromStop('t_banquet', 'Banquet and spa', '6th floor'),
  fromStop('t_games', 'Indoor games', '7th floor'),
  { id: 'w_lift20', label: 'Lift lobby, 3BHK', floor: '20th floor', from: [5.2, fl('RAM_R20') + 2, 17.3], look: [-2.8, 19.3] },
  fromStop('t_living', '3BHK living, west', '20th floor'),
  fromStop('t_toplobby', 'Top lift lobby', '36th floor'),
  { ...fromStop('t_terrace', 'Terrace pool', 'Terrace'), from: [stop('t_terrace').pos[0], stop('t_terrace').pos[1] - 0.6, stop('t_terrace').pos[2]] },
]
