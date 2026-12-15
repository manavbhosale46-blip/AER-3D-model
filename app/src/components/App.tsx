import { useCallback, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { Scene } from './Scene'
import { LIFT, STOPS } from './lift'
import { initialState, ViewState, Key, LevelInfo } from './state'
import { PRESETS } from '../cameras/presets'
import { RAM, SAI } from '../config/towers'
import { podiumLevels, EDECK_6_FL, terraceLevel } from '../config/levels'
import { SITE } from '../config/site'
import { schedule, mixText, towerTotals } from '../config/fsi'
import type { Development } from '../models/buildDevelopment'
import { exportGlb } from '../utils/exportGlb'
import { SHOTS } from '../cameras/walkthrough'
import { TOUR } from '../cameras/tour'
import { SPAWNS } from '../cameras/walkSpawns'
import type { DriveInfo } from './Driver'
import { FLOOR_NAMES, carsOn } from './Markers'
import { useEffect } from 'react'
import '@fontsource/montserrat/latin-300.css'
import '@fontsource/montserrat/latin-400.css'
import '@fontsource/montserrat/latin-500.css'
import './app.css'

const USE_LABEL: Record<string, string> = {
  retail_entrance: 'Retail and entrance lobby', parking: 'Parking podium', parking_transfer: 'Parking podium, girder transfer zone',
  deck: 'Podium deck, landscaped RG', amenity_edeck: 'E deck amenities', residential: 'Residential, typical floor',
  refuge: 'Refuge floor', services: 'Service band (unlabelled in massing)', terrace: 'Terrace garden, LMR and OHT core',
}
const SOURCE_LABEL: Record<string, string> = {
  drawing: 'Read from drawing', massing: 'Counted from massing', derived: 'Derived, see register',
}

const EXTERIOR = ['hero', 'threequarter', 'street', 'podium', 'ram', 'sai', 'crown', 'top']

export default function App() {
  const q = useMemo(() => new URLSearchParams(location.search), [])
  const [s, setS] = useState<ViewState>(() => initialState(q))
  const [tab, setTab] = useState<Key>('RAM')
  const devRef = useRef<Development | null>(null)
  const set = (p: Partial<ViewState>) => setS((o) => ({ ...o, ...p }))

  // walkthrough API used by scripts/recordWalkthrough.mjs (and the Play walkthrough button)
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    const cam = () => w.__cam as (c: unknown) => void
    w.__walk = {
      shots: SHOTS.map((x) => ({ id: x.id, seconds: x.seconds, mode: x.mode })),
      prepare: async (i: number) => {
        const sh = SHOTS[i]
        setS((o) => ({ ...o, mode: sh.mode, isolate: sh.isolate ?? null, explode: 0, selected: null,
          show: { ...o.show, RAM: true, SAI: true, context: sh.context ?? true } }))
        const t0 = performance.now()
        while ((w.__hdriMode as string) !== sh.mode && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 100))
        await new Promise((r) => setTimeout(r, 300))
      },
      frame: (i: number, u: number) => {
        const sh = SHOTS[i]
        cam()(sh.cam(u))
        if (sh.explode) setS((o) => ({ ...o, explode: sh.explode!(u) }))
      },
      clearTitle: () => undefined,
    }
    w.__setView = (id: string, mode?: string) => setS((o) => ({ ...o, preset: { id, n: o.preset.n + 1 }, instant: true, mode: (mode as ViewState['mode']) ?? o.mode, isolate: null, explode: 0 }))
  }, [])
  // ---------------------------------------------------------------- guided tour (auto play of the walkthrough storyboard)
  const [play, setPlay] = useState<{ i: number; paused: boolean } | null>(null)
  const [fade, setFade] = useState(0)
  const pr = useRef({ token: 0, paused: false, skip: false })
  const raf = () => new Promise<number>((res) => requestAnimationFrame(res))
  const wait = (ms: number) => new Promise((res) => setTimeout(res, ms))
  const stopTour = () => {
    pr.current.token++; setPlay(null); setFade(0)
    setS((o) => ({ ...o, isolate: null, explode: 0, show: { ...o.show, context: true } }))
  }
  const playTour = async (from = 0) => {
    const tok = ++pr.current.token; pr.current.paused = false
    const w = window as unknown as { __walk: { prepare: (i: number) => Promise<void>; frame: (i: number, u: number) => void } }
    setS((o) => ({ ...o, walk: { ...o.walk, on: false }, selected: null, section: { ...o.section, on: false } }))
    for (let i = from; i < SHOTS.length; i++) {
      if (pr.current.token !== tok) return
      setPlay({ i, paused: pr.current.paused }); setFade(1); await wait(380)
      await w.__walk.prepare(i)
      if (pr.current.token !== tok) return
      w.__walk.frame(i, 0); await raf(); setFade(0)
      const dur = SHOTS[i].seconds * 1000
      let t = 0, last = performance.now(); pr.current.skip = false
      while (t < dur && !pr.current.skip) {
        const now = await raf(); if (pr.current.token !== tok) return
        if (!pr.current.paused) t += now - last
        last = now
        w.__walk.frame(i, Math.min(1, t / dur))
      }
    }
    if (pr.current.token === tok) stopTour()
  }
  const togglePause = () => { pr.current.paused = !pr.current.paused; setPlay((p) => (p ? { ...p, paused: pr.current.paused } : p)) }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Space' && play) { e.preventDefault(); togglePause() } if (e.code === 'Escape' && play) stopTour() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  // ---------------------------------------------------------------- walk as a person
  const [walkWhere, setWalkWhere] = useState('')
  // clean view: only the 3D model on screen (no menus, panels, labels or banners); H toggles, ?clean=1 opens in it
  const [clean, setClean] = useState(() => new URLSearchParams(location.search).get('clean') === '1')
  const [cleanHint, setCleanHint] = useState(false)
  const cleanRef = useRef(clean); cleanRef.current = clean
  const toggleClean = useCallback(() => { const v = !cleanRef.current; setClean(v); setCleanHint(v); if (v) window.setTimeout(() => setCleanHint(false), 2200) }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.tagName === 'INPUT') return; if (e.code === 'KeyH') toggleClean() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [toggleClean])
  // amenity banner: the current area, and the last one kept briefly so it can fade out
  const [area, setArea] = useState<{ label: string; sub?: string; out?: boolean } | null>(null)
  const areaTimer = useRef<number | undefined>(undefined)
  const onWalkArea = useCallback((a: { label: string; sub?: string } | null) => {
    window.clearTimeout(areaTimer.current)
    if (a) setArea(a)
    else { setArea((p) => (p ? { ...p, out: true } : null)); areaTimer.current = window.setTimeout(() => setArea(null), 420) }
  }, [])
  const walkTo = (spawn: string) => {
    pr.current.token++; setPlay(null)
    setS((o) => ({ ...o, walk: { on: true, spawn, n: o.walk.n + 1 }, drive: { ...o.drive, on: false }, isolate: null, explode: 0, selected: null,
      cut: { RAM: 99, SAI: 99, PODIUM: 99 }, section: { ...o.section, on: false }, show: { ...o.show, RAM: true, SAI: true, podium: true, landscape: true } }))
  }
  const startWalk = () => {
    // start where the visitor is looking: the tour stop on screen if there is one, else the drop off
    const sp = SPAWNS.find((p) => p.id === 'w_' + s.preset.id.slice(2))
    walkTo(sp ? sp.id : 'w_drop')
  }
  const exitWalk = () => set({ walk: { ...s.walk, on: false } })

  // ---------------------------------------------------------------- drive a car (gate to podium 5, keep left)
  const [drv, setDrv] = useState<DriveInfo | null>(null)
  const [seat, setSeat] = useState(false)
  const startDrive = (from = 0, auto = true) => {
    pr.current.token++; setPlay(null); setSeat(false)
    setS((o) => ({ ...o, drive: { on: true, auto, n: o.drive.n + 1, from }, walk: { ...o.walk, on: false }, isolate: null, explode: 0, selected: null,
      cut: { RAM: 99, SAI: 99, PODIUM: 99 }, section: { ...o.section, on: false }, show: { ...o.show, RAM: true, SAI: true, podium: true, landscape: true } }))
  }
  const exitDrive = () => set({ drive: { ...s.drive, on: false } })
  const toggleSeat = () => { const v = !seat; setSeat(v); (window as unknown as { __drive?: { seat: (b: boolean) => void } }).__drive?.seat(v) }
  const marksToggle = () => set({ marks: { ...s.marks, on: !s.marks.on } })
  const showFloor = (k: number) => set({ marks: { on: true, floor: k }, isolate: { tower: 'PODIUM', id: k ? `POD_P${k}` : 'POD_G' }, selected: null, explode: 0 })

  const ui = q.get('ui') !== '0' && !clean
  const stop = TOUR.find((t) => t.id === s.preset.id)
  const levels = tab === 'RAM' ? RAM.levels : tab === 'SAI' ? SAI.levels : podiumLevels()
  const maxIdx = levels.length - 1 + (tab === 'PODIUM' ? 1 : 0)

  const towers = (mode: 'both' | 'RAM' | 'SAI') =>
    set({ show: { ...s.show, RAM: mode !== 'SAI', SAI: mode !== 'RAM' }, isolate: null })
  // back to the opening view: hero aerial, both towers, every floor, nothing isolated, cut or exploded
  const resetView = () => setS((o) => ({ ...o, preset: { id: 'hero', n: o.preset.n + 1 }, instant: false, isolate: null, explode: 0, selected: null,
    section: { ...o.section, on: false }, cut: { RAM: 99, SAI: 99, PODIUM: 99 }, marks: { ...o.marks, on: false },
    show: { ...o.show, RAM: true, SAI: true, podium: true, landscape: true, context: true } }))
  const go = (id: string) => set({ preset: { id, n: s.preset.n + 1 }, instant: false })

  return (
    <div className={`app${clean ? ' clean' : ''}`}>
      <Canvas shadows="soft" gl={{ antialias: false, preserveDrawingBuffer: true, toneMapping: THREE.NoToneMapping }}
        dpr={[1, 2]} camera={{ position: [-200, 170, 230], fov: 35, near: 0.5, far: 6000 }}>
        <Scene state={s} devRef={devRef} onSelect={(l: LevelInfo | null) => set({ selected: l })} onWalkFloor={setWalkWhere} onWalkArea={onWalkArea} onDrive={setDrv}
          onReady={() => { (window as unknown as { __READY: boolean }).__READY = true }} />
      </Canvas>

      <div className="fade" style={{ opacity: fade }} />
      {cleanHint && <div className="cleanhint">Clean view · press H to show the menus again</div>}

      {ui && play && (
        <div className="hud tourhud">
          <span className="cnt">{play.i + 1} / {SHOTS.length} · {SHOTS[play.i].title}</span>
          <button onClick={togglePause}>{play.paused ? 'Resume' : 'Pause'}</button>
          <button onClick={() => { pr.current.skip = true }}>Next</button>
          <button onClick={stopTour}>Stop tour</button>
        </div>
      )}

      {ui && s.walk.on && area && (
        <div key={area.label} className={`amenity${area.out ? ' out' : ''}`}>
          {area.sub && <div className="sub">{area.sub}</div>}
          <div className="nm">{area.label}</div>
        </div>
      )}
      {ui && s.walk.on && (
        <>
          <div className="hud walkhud">
            <div className="where">{walkWhere}</div>
            <div className="keys">Click to look · W A S D walk · Shift run · Space up · C down · Esc release · H model only</div>
          </div>
          <aside className="panel lift">
            <header>
              <div className="eyebrow">Walk through</div>
              <h1>Go to</h1>
            </header>
            <section>
              {[...new Set(SPAWNS.map((p) => p.floor))].map((floor) => (
                <div key={floor} className="tour">
                  <div className="tg">{floor}</div>
                  <div className="grid">
                    {SPAWNS.filter((p) => p.floor === floor).map((p) => (
                      <button key={p.id} className={s.walk.spawn === p.id ? 'on' : ''} onClick={() => walkTo(p.id)}>{p.label}</button>
                    ))}
                  </div>
                </div>
              ))}
            </section>
            <section>
              <h2>Light</h2>
              <div className="seg">
                {(['day', 'evening', 'night'] as const).map((m) => <button key={m} className={s.mode === m ? 'on' : ''} onClick={() => set({ mode: m })}>{m[0].toUpperCase() + m.slice(1)}</button>)}
              </div>
            </section>
            <section>
              <h2>Height</h2>
              <div className="seg">
                {([['Space', 'Rise · Space'], ['KeyC', 'Lower · C']] as const).map(([c, l]) => (
                  <button key={c} onPointerDown={() => (window as unknown as { __walker?: { key: (c: string, d: boolean) => void } }).__walker?.key(c, true)}
                    onPointerUp={() => (window as unknown as { __walker?: { key: (c: string, d: boolean) => void } }).__walker?.key(c, false)}
                    onPointerLeave={() => (window as unknown as { __walker?: { key: (c: string, d: boolean) => void } }).__walker?.key(c, false)}>{l}</button>))}
              </div>
            </section>
            <section>
              <h2>Spaces</h2>
              <div className="seg"><button className={s.marks.on ? 'on' : ''} onClick={marksToggle}>{s.marks.on ? 'Hide' : 'Show'} space sizes</button></div>
            </section>
            <div className="cta"><button className="primary alt" onClick={exitWalk}>Exit walk</button></div>
          </aside>
          <LiftPanel />
        </>
      )}

      {ui && s.drive.on && (
        <>
          <div className="hud drivehud">
            <div className="where">{drv?.where ?? 'Ground floor'}<span className="kmh">{Math.round(drv?.kmh ?? 0)} km/h</span></div>
            {drv?.caption ? <div className="cap">{drv.caption}</div> : null}
            <div className="keys">{s.drive.auto ? 'Auto tour: CAD vehicle path, left lane, Ramp 1 to podium 5 · V driver\'s seat' : 'W / S drive and brake (reverse when stopped) · A / D steer · Space hand brake · V driver\'s seat'}</div>
            <div className="bar"><i style={{ width: `${Math.round((drv?.u ?? 0) * 100)}%` }} /></div>
          </div>
          <aside className="panel lift">
            <header>
              <div className="eyebrow">Driving · keep left</div>
              <h1>Car</h1>
            </header>
            <section>
              <div className="seg">
                <button className={s.drive.auto ? 'on' : ''} onClick={() => set({ drive: { ...s.drive, auto: true } })}>Auto tour</button>
                <button className={!s.drive.auto ? 'on' : ''} onClick={() => set({ drive: { ...s.drive, auto: false } })}>Drive yourself</button>
              </div>
            </section>
            <section>
              <h2>Start from</h2>
              <div className="grid">
                {FLOOR_NAMES.map((f, k) => <button key={f} className={drv?.floor === k ? 'on' : ''} onClick={() => startDrive(k, s.drive.auto)}>{k ? f : 'Gate'}</button>)}
              </div>
            </section>
            <section>
              <h2>View</h2>
              <div className="seg">
                <button className={!seat ? 'on' : ''} onClick={() => seat && toggleSeat()}>Chase</button>
                <button className={seat ? 'on' : ''} onClick={() => !seat && toggleSeat()}>Driver's seat</button>
              </div>
              <div className="seg"><button className={s.marks.on ? 'on' : ''} onClick={marksToggle}>{s.marks.on ? 'Hide' : 'Show'} space sizes (CAD)</button></div>
              <div className="seg">
                {(['day', 'evening', 'night'] as const).map((m) => <button key={m} className={s.mode === m ? 'on' : ''} onClick={() => set({ mode: m })}>{m[0].toUpperCase() + m.slice(1)}</button>)}
              </div>
            </section>
            <button className="primary" onClick={exitDrive}>Exit drive</button>
          </aside>
        </>
      )}

      {ui && !s.walk.on && !s.drive.on && !play && (
        <>
          <aside className="panel">
            <header>
              <div className="eyebrow">Digital twin</div>
              <h1>Ram <span>&amp;</span> Sai Towers</h1>
            </header>

            <div className="cta">
              <button className="primary" onClick={startWalk}>Walk through</button>
              <button className="primary alt" onClick={() => playTour(0)}>Guided tour</button>
              <button className="primary alt" onClick={() => startDrive(0)}>Drive to podium 5</button>
            </div>

            <section>
              <h2>Parking</h2>
              <div className="grid">
                {FLOOR_NAMES.map((f, k) => <button key={f} className={s.marks.on && s.marks.floor === k && s.isolate ? 'on' : ''} onClick={() => showFloor(k)}>{k ? f.replace('Podium ', 'P') : 'GF'} · {carsOn(k)} cars</button>)}
              </div>
              <div className="seg">
                <button className={s.marks.on ? 'on' : ''} onClick={marksToggle}>{s.marks.on ? 'Hide' : 'Show'} space sizes</button>
                {s.isolate ? <button onClick={() => set({ isolate: null })}>Show all floors</button> : null}
              </div>
            </section>

            <section>
              <h2>Places</h2>
              {(['Arrival', 'Deck', 'Amenities', 'Residence'] as const).map((grp) => (
                <div key={grp} className="tour">
                  <div className="tg">{grp}</div>
                  <div className="grid">
                    {TOUR.filter((t) => t.group === grp && t.menu !== false).map((t) => (
                      <button key={t.id} className={s.preset.id === t.id ? 'on' : ''}
                        onClick={() => set({ preset: { id: t.id, n: s.preset.n + 1 }, instant: false, isolate: null, explode: 0, ...(t.mode ? { mode: t.mode } : {}) })}>{t.label}</button>
                    ))}
                  </div>
                </div>
              ))}
            </section>

            <section>
              <h2>Exterior</h2>
              <div className="grid">
                {EXTERIOR.map((id) => PRESETS.find((p) => p.id === id)!).map((p) => <button key={p.id} className={s.preset.id === p.id ? 'on' : ''} onClick={() => go(p.id)}>{p.label}</button>)}
              </div>
              <div className="seg">
                <button className={s.show.RAM && s.show.SAI ? 'on' : ''} onClick={() => towers('both')}>Both towers</button>
                <button className={s.show.RAM && !s.show.SAI ? 'on' : ''} onClick={() => towers('RAM')}>Ram</button>
                <button className={!s.show.RAM && s.show.SAI ? 'on' : ''} onClick={() => towers('SAI')}>Sai</button>
              </div>
            </section>

            <section>
              <h2>Light</h2>
              <div className="seg">
                {(['day', 'evening', 'night'] as const).map((m) => <button key={m} className={s.mode === m ? 'on' : ''} onClick={() => set({ mode: m })}>{m[0].toUpperCase() + m.slice(1)}</button>)}
              </div>
            </section>

            <details className="adv">
              <summary>Floors and sections</summary>
              <div className="seg">
                {(['RAM', 'SAI', 'PODIUM'] as Key[]).map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{k === 'PODIUM' ? 'Podium' : k === 'RAM' ? 'Ram' : 'Sai'}</button>)}
              </div>
                {tab !== 'PODIUM' && (() => { const t = towerTotals(tab); return <small className="mix tot">{t.flats} flats · {Object.entries(t.mix).map(([k, v]) => `${v}×${k}`).join(' · ')} · {Math.round(t.carpet).toLocaleString()} sq ft carpet</small> })()}
              <div className="slider">
                <span>Show up to</span>
                <input type="range" min={0} max={maxIdx} value={Math.min(s.cut[tab], maxIdx)}
                  onChange={(e) => set({ cut: { ...s.cut, [tab]: Number(e.target.value) } })} />
                <b>{Math.min(s.cut[tab], maxIdx) >= levels.length ? 'Deck' : levels[Math.min(s.cut[tab], maxIdx)].label}</b>
              </div>
              <div className="levels">
                {[...levels].reverse().map((lv) => {
                  const iso = s.isolate?.id === lv.id
                  return (
                    <div key={lv.id} className={`lv ${lv.use} ${s.selected?.id === lv.id ? 'sel' : ''}`}>
                      <span className="nm">{lv.label}{(() => { const sc = tab !== 'PODIUM' ? schedule(tab, lv.id) : null; return sc && sc.flats.length ? <small className="mix">{sc.flats.length} flats · {mixText(sc)}</small> : null })()}</span>
                      <span className="fl">+{lv.fl.toFixed(2)}</span>
                      <button className={iso ? 'on' : ''} onClick={() => set({ isolate: iso ? null : { tower: tab, id: lv.id }, selected: iso ? null : { tower: tab, id: lv.id, label: lv.label, fl: lv.fl, height: lv.height, use: lv.use, source: lv.source, index: levels.indexOf(lv) } })}>{iso ? 'Show all' : 'Isolate'}</button>
                    </div>
                  )
                })}
              </div>
              <div className="slider">
                <span>Explode</span>
                <input type="range" min={0} max={6} step={0.1} value={s.explode} onChange={(e) => set({ explode: Number(e.target.value) })} />
                <b>{s.explode.toFixed(1)} m</b>
              </div>
              <div className="row">
                <label><input type="checkbox" checked={s.section.on} onChange={(e) => set({ section: { ...s.section, on: e.target.checked } })} /> Section cut</label>
                <select value={s.section.axis} onChange={(e) => set({ section: { ...s.section, axis: e.target.value as 'x' | 'z' | 'y' } })}>
                  <option value="x">East west</option><option value="z">North south</option><option value="y">Horizontal</option>
                </select>
              </div>
              {s.section.on && (
                <div className="slider">
                  <span>Plane</span>
                  <input type="range" min={s.section.axis === 'y' ? 0 : -70} max={s.section.axis === 'y' ? 140 : 70} step={0.5} value={s.section.pos}
                    onChange={(e) => set({ section: { ...s.section, pos: Number(e.target.value) } })} />
                  <b>{s.section.pos.toFixed(1)} m</b>
                </div>
              )}
              <div className="row">
                <label><input type="checkbox" checked={s.show.context} onChange={(e) => set({ show: { ...s.show, context: e.target.checked } })} /> Surrounding blocks</label>
                <label><input type="checkbox" checked={s.show.landscape} onChange={(e) => set({ show: { ...s.show, landscape: e.target.checked } })} /> Landscape</label>
              </div>
              <div className="seg"><button onClick={() => devRef.current && exportGlb(devRef.current.root, 'RAM_SAI_SITE.glb')}>Download 3D model (GLB)</button></div>
            </details>
            <p className="fine">Terrace +{terraceLevel().toFixed(2)} m · Podium deck +{EDECK_6_FL.toFixed(2)} m · Plot {Number(SITE.stats.plotArea).toFixed(0)} m²<br />Illustrative, subject to municipal approval. Internal material.</p>
          </aside>

          <div className="topbar">
            <button onClick={toggleClean} title="Only the 3D model on screen; press H to bring the menus back">Model only · H</button>
            <button onClick={resetView}>Reset</button>
            <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>Full screen</button>
          </div>

          {stop && !s.selected && (
            <div className="card stop">
              <div className="eyebrow">{stop.group}</div>
              <h3>{stop.label}</h3>
              <p>{stop.note}</p>
              <p className="hint">Drag to look around, wheel to move closer</p>
            </div>
          )}

          {s.selected && (
            <div className="card">
              <div className="eyebrow">{s.selected.tower === 'PODIUM' ? 'Shared podium' : s.selected.tower === 'RAM' ? 'Ram Tower' : 'Sai Tower'}</div>
              <h3>{s.selected.label}</h3>
              <dl>
                <dt>Floor level</dt><dd>+{s.selected.fl.toFixed(2)} m</dd>
                <dt>Floor to floor</dt><dd>{s.selected.height.toFixed(2)} m</dd>
                <dt>Use</dt><dd>{USE_LABEL[s.selected.use] ?? s.selected.use}</dd>
                <dt>Source</dt><dd>{SOURCE_LABEL[s.selected.source] ?? s.selected.source}</dd>
              </dl>
              {(() => {
                const sc = s.selected.tower !== 'PODIUM' ? schedule(s.selected.tower, s.selected.id) : null
                if (!sc || !sc.flats.length) return null
                return (
                  <div className="flats">
                    <div className="eyebrow">Flats on this floor · CAD FSI statement</div>
                    <table>
                      <thead><tr><th>Flat</th><th>Type*</th><th>Carpet</th></tr></thead>
                      <tbody>{sc.flats.map((f) => <tr key={f.no}><td>{f.no.replace('-', '+')}</td><td>{f.type}</td><td>{f.carpet.toLocaleString()} sq ft</td></tr>)}</tbody>
                    </table>
                    <p className="hint">{sc.flats.length} flats · total carpet {sc.totalCarpetSqft.toLocaleString()} sq ft · FSI {sc.fsiSqm.toFixed(2)} m²{sc.other.length ? ' · also ' + sc.other.map((o) => o === 'HC' ? 'health club' : o === 'BPT' ? 'BPT' : o.toLowerCase()).join(', ') : ''}<br />*type indicative from carpet area</p>
                  </div>
                )
              })()}
            </div>
          )}

        </>
      )}
    </div>
  )
}

/** lift buttons: inside the car, every floor; at a landing, a call button */
function LiftPanel() {
  const [st, setSt] = useState({ rider: false, near: -1, at: 0, target: 0, moving: false, y: 0 })
  useEffect(() => { const t = setInterval(() => setSt({ rider: LIFT.rider, near: LIFT.nearStop, at: LIFT.at, target: LIFT.target, moving: LIFT.phase === 'moving', y: LIFT.y }), 200); return () => clearInterval(t) }, [])
  if (!st.rider && st.near < 0) return null
  const cur = LIFT.stopIndexAt(st.y)
  return (
    <div className="hud liftpanel">
      <div className="lt">Ram lift · {cur >= 0 ? STOPS[cur].label : 'between floors'}{st.moving ? ` → ${STOPS[st.target].short}` : ''}</div>
      {st.rider
        ? <div className="lbtns">{STOPS.map((s, i) => <button key={i} className={i === st.target && st.moving ? 'on' : i === st.at ? 'here' : ''} onClick={() => LIFT.go(i)} title={s.label}>{s.short}</button>)}</div>
        : <button className="primary" onClick={() => LIFT.go(st.near)}>{st.at === st.near && !st.moving ? 'Open doors' : 'Call lift'}</button>}
      {st.rider ? <div className="lh">Pick a floor, wait for the doors, walk out.</div> : null}
    </div>
  )
}
