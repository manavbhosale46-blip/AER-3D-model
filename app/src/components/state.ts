import type { LightMode } from '../materials/materials'

export type Key = 'RAM' | 'SAI' | 'PODIUM'
export interface LevelInfo { tower: Key; id: string; label: string; fl: number; height: number; use: string; source: string; index: number }

export interface ViewState {
  show: { RAM: boolean; SAI: boolean; podium: boolean; landscape: boolean; context: boolean }
  mode: LightMode
  shadows: boolean
  explode: number
  cut: Record<Key, number>
  isolate: { tower: Key; id: string } | null
  section: { on: boolean; axis: 'x' | 'z' | 'y'; pos: number }
  selected: LevelInfo | null
  preset: { id: string; n: number }
  instant: boolean
  hq: boolean
  /** first person walk: on/off and the spawn point to jump to (n bumps on every jump) */
  walk: { on: boolean; spawn: string; n: number }
  /** drive a car from the gate up the ramps to podium 5: auto follows the CAD route keeping left, else keyboard */
  drive: { on: boolean; auto: boolean; n: number; from: number }
  /** CAD space markers (name, L x W, height) on one floor: 0 ground, 1 to 5 podiums; follows the camera when walking or driving */
  marks: { on: boolean; floor: number }
}

export const initialState = (q: URLSearchParams): ViewState => ({
  show: { RAM: q.get('ram') !== '0', SAI: q.get('sai') !== '0', podium: q.get('podium') !== '0', landscape: q.get('landscape') !== '0', context: q.get('context') !== '0' },
  mode: (q.get('mode') as LightMode) || 'evening',
  shadows: q.get('shadows') !== '0',
  explode: Number(q.get('explode') || 0),
  cut: { RAM: Number(q.get('cut') ?? 99), SAI: Number(q.get('cut') ?? 99), PODIUM: 99 },
  isolate: null,
  section: { on: false, axis: 'x', pos: 0 },
  selected: null,
  preset: { id: q.get('view') || 'hero', n: 0 },
  instant: q.get('render') === '1',
  hq: q.get('hq') === '1' || q.get('render') === '1',
  walk: { on: q.get('walk') === '1', spawn: q.get('spawn') || 'w_drop', n: 0 },
  drive: { on: q.get('drive') === '1', auto: q.get('auto') !== '0', n: 0, from: Number(q.get('dfrom') || 0) },
  marks: { on: q.get('marks') === '1', floor: Number(q.get('mfloor') || 0) },
})
