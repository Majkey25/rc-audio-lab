import { Plot } from './Plot'
import { engineering as eng, format, transient } from './physics'
import type { Direction } from './physics'
import type { Translator } from './ui'

const BLUE = '#2675cd', RUST = '#c4582e'

type State = ReturnType<typeof transient>
export type TimeState = State & { n: number }

interface Props {
  t: Translator
  resistance: number
  capacitance: number
  voltage: number
  direction: Direction
  normalized: boolean
  tau: number
  time: number
  position: number
  playing: boolean
  state: State
  timeStates: TimeState[]
  scale: number
  onSeek: (value: number) => void
  onPlayPause: () => void
}

export function TimeView(props: Props) {
  function curve(read: (sample: State) => number) {
    return {
      points: props.timeStates.map<[number, number]>(s => [s.n, read(s)]),
      valueAt: (n: number) => read(transient({ resistance: props.resistance, capacitance: props.capacitance }, props.normalized ? 1 : props.voltage, n * props.tau, props.direction)),
    }
  }

  return <>
    <div class="transport">
      <button class="primary" onClick={props.onPlayPause}>{props.playing ? props.t('Pozastavit', 'Pause') : props.t('Spustit děj', 'Play transition')}</button>
      <button onClick={() => props.onSeek(0)}>{props.t('Od začátku', 'Reset')}</button>
      <button onClick={() => props.onSeek(1)}>{props.t('Přejít na τ', 'Jump to τ')}</button>
      <label>
        {props.t('Čas', 'Time')}: <output>{format(props.position)}τ · {eng(props.time, 's')}</output>
        <input aria-label={props.t('Čas v násobcích tau', 'Time in time constants')} type="range" min="0" max="5" step="0.01" value={props.position} onInput={e => props.onSeek(Number(e.currentTarget.value))}/>
      </label>
    </div>
    <p class="micro">
      {props.t('Animace je zpomalená: jedna τ trvá na obrazovce 2 sekundy. V obvodu je to', 'Animation is slowed: one τ takes 2 screen seconds. In the circuit it is')} {eng(props.tau, 's')}. {props.t('Nic se nespouští automaticky.', 'Nothing starts automatically.')}
    </p>
    <div class="plot-grid">
      <section class="instrument">
        <h2>{props.t('Jak se rozděluje napětí', 'Where the voltage goes')}</h2>
        <Plot
          t={props.t}
          title={props.t('Napětí na C a R', 'Voltages across C and R')}
          traces={[
            { name: 'uC', color: BLUE, ...curve(s => s.uc) },
            { name: 'uR', color: RUST, ...curve(s => s.ur) },
          ]}
          xDomain={[0, 5]}
          yDomain={[props.direction === 'charging' ? 0 : -props.scale, props.scale]}
          xTicks={[0, 1, 2, 3, 4, 5]}
          yTicks={props.direction === 'charging' ? [0, props.scale / 2, props.scale] : [-props.scale, 0, props.scale]}
          xLabel={props.t('Čas / τ', 'Time / τ')}
          yLabel={props.normalized ? props.t('Napětí / U', 'Voltage / U') : props.t('Napětí [V]', 'Voltage [V]')}
          marker={1}
          markerLabel="τ"
          cursor={props.position}
        />
        <div class="readout-row">
          <div><small>{props.t('Kondenzátor', 'Capacitor')} uC</small><strong data-testid="uc">{eng(props.state.uc, 'V')}</strong></div>
          <div><small>{props.t('Rezistor', 'Resistor')} uR</small><strong>{eng(props.state.ur, 'V')}</strong></div>
        </div>
      </section>
      <section class="instrument">
        <h2>{props.t('Proud rezistorem', 'Current through R')}</h2>
        <Plot
          t={props.t}
          title={props.t('Proud během přechodu', 'Transition current')}
          traces={[{ name: 'i', color: RUST, ...curve(s => props.normalized ? s.current * props.resistance : s.current * 1e6) }]}
          xDomain={[0, 5]}
          yDomain={props.direction === 'charging' ? [0, props.normalized ? 1 : props.scale / props.resistance * 1e6] : [-(props.normalized ? 1 : props.scale / props.resistance * 1e6), 0]}
          xTicks={[0, 1, 2, 3, 4, 5]}
          yTicks={props.direction === 'charging' ? [0, props.normalized ? 1 : props.scale / props.resistance * 1e6] : [-(props.normalized ? 1 : props.scale / props.resistance * 1e6), 0]}
          xLabel={props.t('Čas / τ', 'Time / τ')}
          yLabel={props.normalized ? 'i / (U/R)' : props.t('Proud [µA]', 'Current [µA]')}
          marker={1}
          markerLabel="τ"
          cursor={props.position}
        />
        <div class="readout-row">
          <div><small>{props.t('Proud', 'Current')} i</small><strong>{eng(props.state.current, 'A')}</strong></div>
          <div><small>{props.t('Výkon', 'Power')} i²R</small><strong>{eng(props.state.power, 'W')}</strong></div>
        </div>
      </section>
    </div>
    <section class="energy-strip">
      <h2>{props.t('Energie se neztrácí', 'Energy does not disappear')}</h2>
      <p>{props.direction === 'charging'
        ? props.t('Energie zdroje = energie elektrického pole + teplo na R.', 'Source energy = electric-field energy + heat in R.')
        : props.t('Počáteční energie kondenzátoru = zbývající energie pole + teplo. Zdroj nic nedodává.', 'Initial capacitor energy = remaining field energy + heat. The source supplies nothing.')}</p>
      <div class="energy-values">
        <span>{props.t('Uloženo', 'Stored')}<strong>{eng(props.state.stored, 'J')}</strong></span>
        <span>{props.t('Teplo na R', 'Heat in R')}<strong data-testid="heat">{eng(props.state.heat, 'J')}</strong></span>
        <span>{props.direction === 'charging' ? props.t('Ze zdroje', 'From source') : props.t('Počáteční energie', 'Initial energy')}<strong>{eng(props.direction === 'charging' ? props.state.supplied : .5 * props.capacitance * props.voltage ** 2, 'J')}</strong></span>
      </div>
      <p class="checkpoint">
        {props.t('V čase τ', 'At τ')}: {props.direction === 'charging' ? 'uC = 63.212% U; uR = 36.788% U.' : 'uC = 36.788% U; i < 0.'} WR = ½CU²(1 − e⁻²) = 0.432332 CU².
      </p>
    </section>
  </>
}
