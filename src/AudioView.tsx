import { createEffect, createMemo, createSignal, type ComponentProps } from 'solid-js'
import { Plot, type Trace } from './Plot'
import { digitalResponse, engineering as eng, format, response } from './physics'
import type { Circuit, Tap } from './physics'
import type { AudioEngine, Measurement } from './audio'
import type { Translator } from './ui'

const BLUE = '#2675cd', RUST = '#c4582e', GREEN = '#38754f', VIOLET = '#7a4fa3'

interface Props {
  t: Translator
  circuit: Circuit
  tap: Tap
  frequency: number
  fc: number
  hp: ReturnType<typeof response>
  phase: number
  sampleRate: number | null
  sinePoints: number[]
  frequencies: number[]
  engine: AudioEngine | null
}

function curve(samples: number[], valueAt: (x: number) => number) {
  return { points: samples.map<[number, number]>(x => [x, valueAt(x)]), valueAt }
}

// The FFT gives ~1700 usable bins; averaging them into log-spaced buckets keeps the curve readable.
function buckets({ frequencies, gainDb }: Measurement, count = 96) {
  const low = Math.log10(20), high = Math.log10(20000), width = (high - low) / count
  const slotFor = (f: number) => Math.min(count - 1, Math.floor((Math.log10(f) - low) / width))
  const sums = new Float64Array(count), totals = new Uint32Array(count)
  for (let i = 0; i < frequencies.length; i++) {
    const slot = slotFor(frequencies[i])
    sums[slot] += gainDb[i]; totals[slot]++
  }
  const first = frequencies[0], last = frequencies[frequencies.length - 1]
  const edge = (slot: number) => 10 ** (low + slot * width)
  const points: Trace['points'] = []
  for (let slot = 0; slot < count; slot++) {
    if (!totals[slot]) continue
    const gain = sums[slot] / totals[slot]
    // Break the line at empty buckets. Draw even an isolated bucket over its supported range.
    const start = !totals[slot - 1], end = !totals[slot + 1]
    if (start) points.push([Math.max(first, edge(slot)), gain, true])
    if (!start && !end) points.push([edge(slot + .5), gain])
    if (end) points.push([Math.min(last, edge(slot + 1)), gain])
  }
  function valueAt(f: number) {
    if (f < first || f > last) return undefined
    const slot = slotFor(f)
    return totals[slot] ? sums[slot] / totals[slot] : undefined
  }
  return { points, valueAt }
}

function MagnitudePlot(props: ComponentProps<typeof Plot> & { engine: AudioEngine | null }) {
  const [measured, setMeasured] = createSignal<ReturnType<typeof buckets> | null>(null)
  createEffect(() => props.engine, engine => {
    setMeasured(null)
    if (!engine) return
    let stop: (() => void) | undefined
    const sync = () => {
      if (document.hidden) {
        stop?.()
        stop = undefined
        setMeasured(null)
      } else {
        stop ??= engine.watchSpectrum(data => setMeasured(data.frequencies.length > 8 ? buckets(data) : null))
      }
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => { document.removeEventListener('visibilitychange', sync); stop?.() }
  })
  const traces = createMemo(() => props.engine && measured()
    ? [...props.traces, { id: 'measured-response', name: props.t('Odhad ze spekter', 'Spectrum estimate'), color: VIOLET, ...measured()! }]
    : props.traces)
  return <Plot {...props} traces={traces()}/>
}

export function AudioView(props: Props) {
  const lowPass = () => props.tap === 'capacitor'
  const times = createMemo(() => props.sinePoints.map(n => n / props.frequency * 1000))
  const angle = (ms: number) => ms / 1000 * props.frequency * 2 * Math.PI
  const filterName = () => lowPass() ? props.t('dolní propusti', 'low-pass') : props.t('horní propusti', 'high-pass')
  const leadLabel = () => props.phase >= 0 ? props.t('Výstup předbíhá o', 'Output leads by') : props.t('Výstup se zpožďuje o', 'Output lags by')
  return <>
    <div class="plot-grid">
      <section class="instrument">
        <h2>{props.t('Vstup a výstup', 'Input and output')}</h2>
        <p class="micro">
          {props.t('Sinusový vstup', 'Sine input')} {eng(props.frequency, 'Hz')}. {leadLabel()} {format(Math.abs(props.phase) * 180 / Math.PI)}°.
        </p>
        <Plot
          t={props.t}
          title={props.t('Vstupní a výstupní sinusovka', 'Input and output sine waves')}
          traces={[
            { name: props.t('Vstup · 1 V', 'Input · 1 V'), color: BLUE, ...curve(times(), ms => Math.sin(angle(ms))) },
            { name: lowPass() ? props.t('Výstup na C', 'Output across C') : props.t('Výstup na R', 'Output across R'), color: RUST, ...curve(times(), ms => props.hp.magnitude * Math.sin(angle(ms) + props.phase)) },
          ]}
          xDomain={[0, 2000 / props.frequency]}
          yDomain={[-1.1, 1.1]}
          xTicks={[0, 500 / props.frequency, 1000 / props.frequency, 1500 / props.frequency, 2000 / props.frequency]}
          yTicks={[-1, -.5, 0, .5, 1]}
          xLabel={props.t('Čas [ms]', 'Time [ms]')}
          yLabel={props.t('Napětí [V]', 'Voltage [V]')}
        />
        <div class="readout-row">
          <div><small>{props.t('Amplituda vstupu', 'Input amplitude')}</small><strong>1.00 V</strong></div>
          <div><small>{props.t('Amplituda výstupu', 'Output amplitude')}</small><strong class="output-color">{format(props.hp.magnitude)} V</strong></div>
        </div>
      </section>
      <section class="instrument">
        <h2>{props.t('Frekvenční charakteristika', 'Frequency response')}</h2>
        <p class="micro">
          {lowPass()
            ? props.t('Výšky slábnou. Nízké frekvence se blíží úrovni vstupu.', 'Treble fades. Low frequencies approach the input level.')
            : props.t('Basy slábnou. Vysoké frekvence se blíží úrovni vstupu.', 'Bass fades. High frequencies approach the input level.')}
          {' '}
          {props.engine
            ? props.t('Fialová křivka odhaduje přenos z aktuálních spekter. Pro srovnání použij bílý šum; v režimu A má být přenos přibližně 0 dB.', 'The violet curve estimates response from the current spectra. Use white noise for comparison; in mode A the response should be approximately 0 dB.')
            : props.t('Po zapnutí zvuku se doplní odhad ze spekter.', 'Start audio to add a spectrum-based estimate.')}
        </p>
        <MagnitudePlot
          engine={props.engine}
          t={props.t}
          title={props.t('Amplitudový přenos', 'Magnitude response')}
          traces={[
            { name: props.t('Ideální RC', 'Ideal RC'), color: RUST, ...curve(props.frequencies, f => response(props.circuit, f, props.tap).gainDb) },
            ...(props.sampleRate && props.fc < props.sampleRate / 2 ? [{
              name: props.t('Digitální filtr', 'Digital filter'),
              color: GREEN,
              dashed: true,
              ...curve(props.frequencies.filter(f => f < props.sampleRate! / 2), f => 20 * Math.log10(digitalResponse(props.circuit, f, props.sampleRate!, props.tap).magnitude)),
            }] : []),
          ]}
          xDomain={[20, 20000]}
          yDomain={[-60, 6]}
          log
          xTicks={[20, 100, 1000, 10000, 20000]}
          yTicks={[-60, -40, -20, 0]}
          marker={props.fc}
          markerLabel="fc · −3 dB"
          cursor={props.frequency}
          xLabel={props.t('Frekvence [Hz] · logaritmicky', 'Frequency [Hz] · logarithmic')}
          yLabel={props.t('Přenos [dB]', 'Gain [dB]')}
        />
        <div class="readout-row">
          <div><small>{props.t('Při', 'At')} {eng(props.frequency, 'Hz')}</small><strong data-testid="gain">{format(props.hp.gainDb)} dB</strong></div>
          <div><small>{props.t('Mezní frekvence', 'Cutoff')}</small><strong class="positive">{eng(props.fc, 'Hz')}</strong></div>
        </div>
        {props.fc < 20 && <p class="micro">{props.t('Mezní frekvence leží pod rozsahem grafu.', 'Cutoff is below the graph range.')}</p>}
      </section>
    </div>
    <details class="phase-panel">
      <summary>{props.t('Prozkoumat fázový posun', 'Explore the phase shift')}<span>{format(props.phase * 180 / Math.PI)}°</span></summary>
      <Plot
        t={props.t}
        title={props.t('Fázový posun', 'Phase shift')}
        traces={[{ name: props.t('Fáze výstupu', 'Output phase'), color: BLUE, ...curve(props.frequencies, f => (response(props.circuit, f, props.tap).phase ?? 0) * 180 / Math.PI) }]}
        xDomain={[20, 20000]}
        yDomain={lowPass() ? [-90, 0] : [0, 90]}
        log
        xTicks={[20, 100, 1000, 10000, 20000]}
        yTicks={lowPass() ? [-90, -60, -45, -30, 0] : [0, 30, 45, 60, 90]}
        marker={props.fc}
        markerLabel={lowPass() ? 'fc · −45°' : 'fc · +45°'}
        cursor={props.frequency}
        xLabel={props.t('Frekvence [Hz]', 'Frequency [Hz]')}
        yLabel={props.t('Fáze [°]', 'Phase [°]')}
      />
      <p>{lowPass()
        ? props.t('Záporná fáze znamená pozdější vrchol výstupní sinusovky v rámci cyklu. Daleko nad mezní frekvencí se zpoždění blíží 90°.', 'Negative phase means a later output peak within a cycle. Far above cutoff the lag approaches 90°.')
        : props.t('Kladná fáze znamená dřívější vrchol výstupní sinusovky v rámci cyklu. Obvod nepředpovídá budoucnost. Při nulové frekvenci je výstup nulový a fáze nedefinovaná.', 'Positive phase means an earlier output peak within a cycle. The circuit does not predict the future. At DC the output is zero and phase is undefined.')}
      </p>
      <p class="micro">{props.t('Přenos i fáze patří', 'Magnitude and phase belong to')} {filterName()}.</p>
    </details>
  </>
}
