import { createEffect, createMemo, createSignal, onSettled } from 'solid-js'
import { Circuit } from './Circuit'
import { Control } from './Controls'
import { AudioView } from './AudioView'
import { TimeView } from './TimeView'
import { Explanation } from './Explanation'
import { AudioEngine } from './audio'
import { AudioControls, type AudioBusy } from './AudioControls'
import type { AudioSettings, Sound } from './audio'
import { PRESETS, cutoff, engineering as eng, format, response, timeConstant, transient } from './physics'
import type { Direction, Tap } from './physics'
import { REPO } from './ui'
import type { Language, Translator } from './ui'
import './App.css'

const samples = (count: number, start: number, end: number) => Array.from({ length: count }, (_, i) => start + (end - start) * i / (count - 1))
const sinePoints = samples(220, 0, 2)
const frequencies = samples(250, Math.log10(20), Math.log10(20000)).map(n => 10 ** n)
const timePoints = samples(201, 0, 5)
const presetCs = ['Dolní propust, 1,59 kHz', 'Dolní propust, 339 Hz', 'Dolní propust, 72 Hz', 'Vazba, plné basy', 'Vazba, ořezané basy', 'Vazba, výrazná ukázka']

function initialLanguage(): Language {
  try { return localStorage.getItem('rc-language') === 'en' ? 'en' : 'cs' } catch { return 'cs' }
}

function App() {
  const [language, setLanguage] = createSignal(initialLanguage())
  const t: Translator = (cs, en) => language() === 'cs' ? cs : en
  const [mode, setMode] = createSignal<'audio' | 'time'>('audio')
  const [resistance, setR] = createSignal<number>(10000)
  const [capacitance, setC] = createSignal<number>(1.38e-9)
  const [tap, setTap] = createSignal<Tap>('resistor')
  const [frequency, setFrequency] = createSignal(306)
  const [voltage, setVoltage] = createSignal(5)
  const [direction, setDirection] = createSignal<Direction>('charging')
  const [position, setPosition] = createSignal(1)
  const [playing, setPlaying] = createSignal(false)
  const [normalized, setNormalized] = createSignal(false)
  // Keep the starting engine cancellable, but only publish it to the plot once it plays.
  let engine: AudioEngine | null = null
  let audioRequest = 0
  const [activeEngine, setActiveEngine] = createSignal<AudioEngine | null>(null)
  const audioOn = () => activeEngine() !== null
  const [busy, setBusy] = createSignal<AudioBusy>(null)
  const [sound, setSound] = createSignal<Sound>('guitar')
  const [bypass, setBypass] = createSignal(false)
  const [volume, setVolume] = createSignal(.3)
  const [sampleRate, setSampleRate] = createSignal<number | null>(null)
  const [error, setError] = createSignal('')
  const circuit = createMemo(() => ({ resistance: resistance(), capacitance: capacitance() }))
  const settings = createMemo<AudioSettings>(() => ({ ...circuit(), frequency: frequency(), bypass: bypass(), volume: volume(), tap: tap() }))
  const tau = createMemo(() => timeConstant(circuit()))
  const fc = createMemo(() => cutoff(circuit()))
  const time = () => position() * tau()
  const state = createMemo(() => transient(circuit(), voltage(), time(), direction()))
  const hp = createMemo(() => response(circuit(), frequency(), tap()))
  const phase = () => hp().phase ?? 0
  const exactPreset = createMemo(() => PRESETS.findIndex(p => p.resistance === resistance() && p.capacitance === capacitance() && p.tap === tap()))

  function seek(value: number) { setPlaying(false); setPosition(value) }
  function changeCircuit(r: number, c: number) { setR(r); setC(c); seek(0) }
  function playPause() {
    if (position() >= 5) setPosition(0)
    setPlaying(!playing())
  }

  createEffect(language, lang => {
    document.documentElement.lang = lang
    try { localStorage.setItem('rc-language', lang) } catch { /* Storage is optional. */ }
  })
  createEffect(playing, running => {
    if (!running) return
    let frame = 0, previous = performance.now()
    function tick(now: number) {
      // The first frame timestamp can predate the effect.
      const delta = Math.min(Math.max(now - previous, 0), 100)
      previous = now
      const next = Math.min(5, position() + delta / 2000)
      setPosition(next)
      if (next < 5) frame = requestAnimationFrame(tick)
      else setPlaying(false)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  })
  onSettled(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const stop = () => { if (query.matches) setPlaying(false) }
    const hide = () => { if (document.hidden) setPlaying(false) }
    query.addEventListener('change', stop)
    document.addEventListener('visibilitychange', hide)
    return () => {
      query.removeEventListener('change', stop)
      document.removeEventListener('visibilitychange', hide)
      audioRequest++
      void engine?.stop()
    }
  })
  createEffect(settings, next => engine?.update(next))

  async function changeSound(next: Sound) {
    setError('')
    if (!engine) { setSound(next); return }
    const request = ++audioRequest
    setBusy('sound')
    try {
      await engine.setSound(next)
      if (request === audioRequest) setSound(next)
    } catch (cause) {
      if (request === audioRequest) setError(cause instanceof Error ? cause.message : 'Audio error')
    } finally { if (request === audioRequest) setBusy(null) }
  }

  async function toggleAudio() {
    const request = ++audioRequest
    setBusy('toggle'); setError('')
    try {
      if (engine) {
        const old = engine; engine = null
        setActiveEngine(null); await old.stop()
      } else {
        const next = await AudioEngine.create(settings())
        if (request !== audioRequest) { await next.stop(); return }
        engine = next
        next.update(settings())
        setBusy('sound')
        await next.start(sound())
        if (request !== audioRequest) return
        setSampleRate(next.sampleRate); setActiveEngine(next)
      }
    } catch (cause) {
      if (request !== audioRequest) return
      setBusy('toggle')
      if (engine) { await engine.stop(); engine = null }
      setActiveEngine(null); setError(cause instanceof Error ? cause.message : 'Audio error')
    } finally { if (request === audioRequest) setBusy(null) }
  }

  const normalizePlot = () => normalized() && voltage() > 0
  const timeStates = createMemo(() => mode() === 'time'
    ? timePoints.map(n => ({ n, ...transient(circuit(), normalizePlot() ? 1 : voltage(), n * tau(), direction()) }))
    : [])
  const scale = () => normalizePlot() ? 1 : voltage() || 1

  return <>
    <a class="skip-link" href="#lab">{t('Přejít na simulaci', 'Skip to simulator')}</a>
    <header class="site-header">
      <a class="brand" href="#"><span aria-hidden="true">─┤├─</span> RC Audio Lab</a>
      <nav aria-label={t('Projekt', 'Project')}>
        <a href={`${REPO}/blob/main/docs/project-report.md`}>{t('Zápočtový projekt', 'Project report')} ↗</a>
        <a href={`${REPO}/blob/main/docs/references.md`}>{t('Zdroje', 'Sources')} ↗</a>
        <a href={REPO}>GitHub ↗</a>
        <button class="language" onClick={() => setLanguage(language() === 'cs' ? 'en' : 'cs')} aria-label={t('Switch to English', 'Přepnout do češtiny')}>{language() === 'cs' ? 'English' : 'Čeština'}</button>
      </nav>
    </header>
    <main>
      <div class="intro">
        <h1>{t('Simulace RC obvodu', 'RC circuit simulation')}</h1>
        <p>{t('Nabíjení a vybíjení kondenzátoru, horní a dolní propust a filtrace zvuku.', 'Capacitor charging and discharging, high-pass and low-pass response, and audio filtering.')}</p>
      </div>
      <div class="mode-tabs" role="group" aria-label={t('Režim simulace', 'Simulation mode')}>
        <button aria-pressed={mode() === 'audio' ? 'true' : 'false'} onClick={() => { setMode('audio'); setPlaying(false) }}>{t('Zvuk a frekvence', 'Audio & frequency')}</button>
        <button aria-pressed={mode() === 'time' ? 'true' : 'false'} onClick={() => { setMode('time'); setPlaying(false) }}>{t('Nabíjení a energie', 'Charging & energy')}</button>
      </div>
      <div class="workbench" id="lab">
        <aside class="parameter-rail" aria-label={t('Parametry obvodu', 'Circuit parameters')}>
          <label class="select-label">
            {t('Výukové nastavení', 'Educational preset')}
            <select aria-label={t('Výukové nastavení', 'Educational preset')} value={exactPreset() < 0 ? 'custom' : String(exactPreset())} onChange={e => { const p = PRESETS[Number(e.currentTarget.value)]; if (p) { changeCircuit(p.resistance, p.capacitance); setTap(p.tap) } }}>
              <option value="custom" disabled>{t('Vlastní hodnoty', 'Custom values')}</option>
              {PRESETS.map((p, i) => <option value={String(i)}>{t(presetCs[i], p.name)}</option>)}
            </select>
          </label>
          <div class="tap-choice" role="group" aria-label={t('Odbočka výstupu', 'Output tap')}>
            <span>{t('Výstup měříme na', 'Output taken across')}</span>
            <button aria-pressed={tap() === 'capacitor' ? 'true' : 'false'} onClick={() => setTap('capacitor')}>{t('kondenzátoru · dolní propust', 'capacitor · low-pass')}</button>
            <button aria-pressed={tap() === 'resistor' ? 'true' : 'false'} onClick={() => setTap('resistor')}>{t('rezistoru · horní propust', 'resistor · high-pass')}</button>
          </div>
          <p class="preset-note">{t('Modelové hodnoty, nikoli kopie konkrétního výrobku.', 'Teaching values, not a model of a named product.')}</p>
          <Control t={t} label={t('Odpor R', 'Resistance R')} value={resistance()} min={10000} max={1000000} unit="Ω" log onChange={r => changeCircuit(r, capacitance())}/>
          <Control t={t} label={t('Kapacita C', 'Capacitance C')} value={capacitance()} min={1e-9} max={1e-6} unit="F" log onChange={c => changeCircuit(resistance(), c)}/>
          {mode() === 'audio' ? <>
            <Control t={t} label={t('Frekvence f', 'Frequency f')} value={frequency()} min={20} max={20000} unit="Hz" log onChange={setFrequency}/>
            <button class="text-button" disabled={fc() < 20 || fc() > 20000} onClick={() => setFrequency(fc())}>{t('Nastavit f na mezní frekvenci', 'Set f to cutoff frequency')}</button>
          </> : <>
            <Control t={t} label={t('Napětí zdroje U', 'Source voltage U')} value={voltage()} min={0} max={12} step={.1} unit="V" onChange={u => { setVoltage(u); seek(0) }}/>
            <label class="select-label">
              {t('Děj', 'Process')}
              <select value={direction()} onChange={e => { setDirection(e.currentTarget.value as Direction); seek(0) }}>
                <option value="charging">{t('Nabíjení z 0 V', 'Charge from 0 V')}</option>
                <option value="discharging">{t('Vybíjení z U', 'Discharge from U')}</option>
              </select>
            </label>
            <label class="checkbox"><input type="checkbox" checked={normalizePlot()} disabled={voltage() === 0} onInput={e => setNormalized(e.currentTarget.checked)}/>{t('Normalizovat grafy k U', 'Normalize plots to U')}</label>
          </>}
          <div class="parameter-summary">
            <div><span class="symbol">τ</span><span><strong data-testid="tau">{eng(tau(), 's')}</strong><small>{t('časová konstanta', 'time constant')} · R × C</small></span></div>
            <div><span class="symbol">f<sub>c</sub></span><span><strong data-testid="cutoff">{eng(fc(), 'Hz')}</strong><small>{t('mezní frekvence', 'cutoff')} · 1 / (2πRC)</small></span></div>
          </div>
        </aside>
        <section class="instruments" aria-label={t('Schéma a grafy', 'Circuit and plots')}>
          <div class="instrument schematic">
            <div class="instrument-heading">
              <h2>{tap() === 'capacitor' ? t('Dolní propust', 'Low-pass filter') : t('Vazební člen', 'Coupling stage')}</h2>
              <span>{tap() === 'capacitor' ? t('Dolní propust · výstup na C', 'Low-pass · output across C') : t('Horní propust · výstup na R', 'High-pass · output across R')}</span>
            </div>
            <Circuit t={t} tap={tap()} r={resistance()} c={capacitance()} audio={mode() === 'audio'} charge={voltage() ? state().uc / voltage() : 0} current={state().current} voltage={voltage()} discharging={direction() === 'discharging'} onResistanceChange={r => changeCircuit(r, capacitance())}/>
          </div>
          <AudioControls t={t} audioOn={audioOn()} busy={busy()} sound={sound()} bypass={bypass()} volume={volume()} onToggle={() => void toggleAudio()} onSound={next => void changeSound(next)} onBypass={setBypass} onVolume={setVolume}/>
          {mode() === 'audio'
            ? <AudioView t={t} circuit={circuit()} tap={tap()} frequency={frequency()} fc={fc()} hp={hp()} phase={phase()} sampleRate={sampleRate()} sinePoints={sinePoints} frequencies={frequencies} engine={activeEngine()}/>
            : <TimeView t={t} resistance={resistance()} capacitance={capacitance()} voltage={voltage()} direction={direction()} normalized={normalizePlot()} tau={tau()} time={time()} position={position()} playing={playing()} state={state()} timeStates={timeStates()} scale={scale()} onSeek={seek} onPlayPause={playPause}/>}
        </section>
        <Explanation t={t} tap={tap()} mode={mode()} direction={direction()} frequency={frequency()} resistance={resistance()} capacitance={capacitance()} voltage={voltage()} position={position()} tau={tau()} fc={fc()} hp={hp()} phase={phase()} state={state()}/>
      </div>
      <p class="micro audio-note">{audioOn() ? `${t('Vzorkování', 'Sample rate')}: ${format(sampleRate() ?? 48000, 5)} Hz. ` : ''}{t('Zelená přerušovaná křivka ukazuje přenos digitálního filtru. Graf sinusovek zobrazuje ideální analogový obvod.', 'The green dashed curve shows the digital filter response. Sine plots show the ideal analog circuit.')}</p>
      {error() && <p class="error" role="alert">{t('Zvuk se nepodařilo spustit nebo aktualizovat', 'Could not start or update audio')}: {error()}</p>}
    </main>
    <footer class="site-footer">
      <a href={`${import.meta.env.BASE_URL}privacy.html${language() === 'en' ? '#english' : ''}`}>{t('Soukromí a podmínky', 'Privacy & terms')}</a>
      <span>Matěj Teplý · <a href="mailto:majkeylab@gmail.com">majkeylab@gmail.com</a></span>
    </footer>
  </>
}
export default App
