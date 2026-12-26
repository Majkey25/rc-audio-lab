import { engineering as eng, format } from './physics'
import type { Direction, Tap, response, transient } from './physics'
import type { Translator } from './ui'

function Calculation(props: { title: string; value: string; formula: string; substitution: string; meaning: string; open?: boolean }) {
  return <details class="calculation" open={props.open || undefined}>
    <summary><span>{props.title}</span><strong>{props.value}</strong></summary>
    <p class="formula">{props.formula}</p>
    <p class="substitution">{props.substitution}</p>
    <p>{props.meaning}</p>
  </details>
}

interface Props {
  t: Translator
  tap: Tap
  mode: 'audio' | 'time'
  direction: Direction
  frequency: number
  resistance: number
  capacitance: number
  voltage: number
  position: number
  tau: number
  fc: number
  hp: ReturnType<typeof response>
  phase: number
  state: ReturnType<typeof transient>
}

export function Explanation(props: Props) {
  return <aside class="explanation-rail" aria-label={props.t('Vysvětlení a výpočty', 'Explanation and calculations')}>
    <h2>{props.t('Proč se to děje', 'Why this happens')}</h2>
    <p>{props.mode === 'audio'
      ? props.tap === 'capacitor'
        ? props.t('Při nízké frekvenci má kondenzátor velkou reaktanci a většina napětí je na něm. S rostoucí frekvencí napětí na C klesá. Výstup proto obsahuje méně výšek.', 'At low frequencies the capacitor has a large reactance and most voltage falls across it. As frequency rises, the voltage across C falls, so the output contains less treble.')
        : props.t('Při nízké frekvenci má kondenzátor velkou reaktanci. Většina napětí zůstane na něm, méně na R. S rostoucí frekvencí reaktance klesá a na R zbývá větší část signálu.', 'At low frequencies the capacitor has a large reactance. Most voltage falls across it, leaving less across R. As frequency rises, its reactance falls and more signal appears across R.')
      : props.direction === 'charging'
        ? props.t('Zpočátku je kondenzátor vybitý. Proud přidává náboj na desky. Napětí na C roste, na R klesá, a proud se proto postupně zmenšuje.', 'At first the capacitor is empty. Current adds charge to the plates. Its voltage rises, leaving less across R, so the current gradually decreases.')
        : props.t('Nabitý kondenzátor napájí obvod. Jeho napětí exponenciálně klesá. Proud teče opačně než při nabíjení, ale výkon rezistoru zůstává kladný.', 'The charged capacitor supplies the circuit. Its voltage falls exponentially. Current reverses, but resistor power stays positive.')}</p>
    <Calculation
      title={props.t('Časová konstanta τ', 'Time constant τ')}
      value={eng(props.tau, 's')}
      formula="τ = RC"
      substitution={`${format(props.resistance, 5)} Ω × ${format(props.capacitance, 5)} F = ${format(props.tau, 5)} s`}
      meaning={props.t('Po jedné τ zbývá 36,8 % původního rozdílu do konečného napětí.', 'After one τ, 36.8% of the initial distance to the final voltage remains.')}
    />
    <Calculation
      title={props.t('Mezní frekvence fc', 'Cutoff frequency fc')}
      value={eng(props.fc, 'Hz')}
      formula="fc = 1 / (2πRC)"
      substitution={`1 / (2π × ${format(props.resistance, 5)} Ω × ${format(props.capacitance, 5)} F) = ${format(props.fc, 5)} Hz`}
      meaning={props.tap === 'capacitor'
        ? props.t('Zde je amplituda výstupu 1/√2 vstupu, tedy −3,0103 dB, a fáze se zpožďuje o 45°.', 'Here output amplitude is 1/√2 of input, so −3.0103 dB, and phase lags by 45°.')
        : props.t('Zde je amplituda výstupu 1/√2 vstupu, tedy −3,0103 dB, a fáze předbíhá o 45°.', 'Here output amplitude is 1/√2 of input, so −3.0103 dB, and phase leads by 45°.')}
      open
    />
    {props.mode === 'audio' ? <>
      <Calculation
        title={props.t('Úhlová frekvence ω', 'Angular frequency ω')}
        value={`${format(props.hp.omega)} rad/s`}
        formula="ω = 2πf"
        substitution={`2π × ${format(props.frequency)} Hz = ${format(props.hp.omega)} rad/s`}
        meaning={props.t('Jeden cyklus sinusovky odpovídá 2π radiánům.', 'One sine cycle corresponds to 2π radians.')}
      />
      <Calculation
        title={props.t('Velikost reaktance XC', 'Reactance magnitude XC')}
        value={eng(props.hp.reactance, 'Ω')}
        formula="XC = 1 / (2πfC)"
        substitution={`1 / (2π × ${format(props.frequency)} × ${format(props.capacitance)}) = ${eng(props.hp.reactance, 'Ω')}`}
        meaning={props.t('Míra, jak kondenzátor brání tomuto střídavému proudu. Při fc je XC = R.', 'How strongly the capacitor opposes this AC frequency. At fc, XC equals R.')}
      />
      <Calculation
        title={props.t('Poměr amplitud |H|', 'Amplitude ratio |H|')}
        value={format(props.hp.magnitude)}
        formula={props.tap === 'capacitor' ? '|H| = 1 / √(1 + x²); x = 2πfRC' : '|H| = x / √(1 + x²); x = 2πfRC'}
        substitution={`x = ${format(props.hp.omega * props.tau)} → ${props.tap === 'capacitor' ? '1' : format(props.hp.omega * props.tau)} / √(1 + ${format(props.hp.omega * props.tau)}²) = ${format(props.hp.magnitude)}`}
        meaning={props.t('Tímto bezrozměrným poměrem násobíš vstupní amplitudu.', 'Multiply the input amplitude by this dimensionless ratio.')}
      />
      <Calculation
        title={props.t('Přenos v decibelech', 'Gain in decibels')}
        value={`${format(props.hp.gainDb)} dB`}
        formula="G = 20 log₁₀ |H|"
        substitution={`20 × log₁₀(${format(props.hp.magnitude, 5)}) = ${format(props.hp.gainDb)} dB`}
        meaning={props.t('Záporná hodnota znamená zeslabení. −3 dB je asi 70,7 % amplitudy, ne 50 %.', 'Negative means attenuation. −3 dB is about 70.7% amplitude, not 50%.')}
      />
      <Calculation
        title={props.tap === 'capacitor' ? props.t('Fázové zpoždění φ', 'Phase lag φ') : props.t('Fázový předstih φ', 'Phase lead φ')}
        value={`${format(props.phase * 180 / Math.PI)}°`}
        formula={props.tap === 'capacitor' ? 'φ = −arctan(2πfRC)' : 'φ = atan2(1, 2πfRC)'}
        substitution={`${props.tap === 'capacitor' ? `−arctan(${format(props.hp.omega * props.tau)})` : `atan2(1, ${format(props.hp.omega * props.tau)})`} × 180/π = ${format(props.phase * 180 / Math.PI)}°`}
        meaning={props.t('Porovnej vrcholy obou sinusovek na stejné časové ose.', 'Compare the peaks of both sine waves on the same time axis.')}
      />
    </> : <>
      <Calculation
        title={props.t('Napětí kondenzátoru uC', 'Capacitor voltage uC')}
        value={eng(props.state.uc, 'V')}
        formula={props.direction === 'charging' ? 'uC = U(1 − e^(−t/τ))' : 'uC = Ue^(−t/τ)'}
        substitution={`U = ${format(props.voltage)} V; t/τ = ${format(props.position)} → uC = ${eng(props.state.uc, 'V')}`}
        meaning={props.t('Napětí kondenzátoru se při konečném proudu mění spojitě.', 'Capacitor voltage changes continuously for finite current.')}
        open
      />
      <Calculation
        title={props.t('Napětí rezistoru uR', 'Resistor voltage uR')}
        value={eng(props.state.ur, 'V')}
        formula={props.direction === 'charging' ? 'uR = U − uC' : 'uR = −uC'}
        substitution={`${props.direction === 'charging' ? `${format(props.voltage)} − ` : '−'}${format(props.state.uc)} = ${format(props.state.ur)} V`}
        meaning={props.t('Orientace napětí se mezi režimy nemění. Součet odpovídá přiloženému napětí.', 'Voltage references stay fixed between modes. The sum equals the applied voltage.')}
      />
      <Calculation
        title={props.t('Proud i', 'Current i')}
        value={eng(props.state.current, 'A')}
        formula="i = uR / R = C duC/dt"
        substitution={`${format(props.state.ur)} V / ${format(props.resistance)} Ω = ${eng(props.state.current, 'A')}`}
        meaning={props.t('Záporné znaménko znamená opačný směr než při nabíjení.', 'Negative means the opposite direction to charging.')}
      />
      <Calculation
        title={props.t('Teplo od začátku děje', 'Heat since t = 0')}
        value={eng(props.state.heat, 'J')}
        formula="WR = ∫ i²R dt = ½CU²(1 − e^(−2t/τ))"
        substitution={`½ × ${format(props.capacitance)} × ${format(props.voltage)}² × (1 − e^(−2 × ${format(props.position)})) = ${eng(props.state.heat, 'J')}`}
        meaning={props.t('Energie od t = 0, nikoli okamžitý výkon. Dvojka v exponentu vznikne umocněním proudu.', 'Accumulated energy, not instantaneous power. Squaring the current produces the factor 2 in the exponent.')}
      />
    </>}
  </aside>
}
