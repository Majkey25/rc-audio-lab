import { engineering, format } from './physics'
import type { Tap } from './physics'
import type { Translator } from './ui'
import { REPO } from './ui'
import { Knob } from './Knob'

interface Props {
  t: Translator; tap: Tap; r: number; c: number; audio: boolean
  charge: number; current: number; voltage: number; discharging: boolean
  onResistanceChange: (value: number) => void
}

export function Circuit(props: Props) {
  const lowPass = () => props.tap === 'capacitor'
  const count = () => Math.min(8, Math.max(0, Math.round(Math.abs(props.charge) * 8)))
  // Low-pass takes the output across the shunt capacitor, so the two components swap places.
  const seriesLabel = () => lowPass() ? `R · ${engineering(props.r, 'Ω')}` : `C · ${engineering(props.c, 'F')}`
  const shuntLabel = () => lowPass() ? 'C' : 'R'
  const shuntValue = () => lowPass() ? engineering(props.c, 'F') : engineering(props.r, 'Ω')
  const knobLeader = () => lowPass() ? 'M298 78V152H624' : 'M493 115H624'
  return <div class="circuit-wrap"><div class="circuit-stage"><svg class="circuit" viewBox="0 0 790 205" role="group"
    aria-label={`${props.t('Zdroj', 'Source')}, ${lowPass() ? props.t('sériový rezistor', 'series resistor') : props.t('sériový kondenzátor', 'series capacitor')} R ${engineering(props.r, 'Ω')}, C ${engineering(props.c, 'F')}. ${lowPass() ? props.t('Výstup na C.', 'Output across C.') : props.t('Výstup na R.', 'Output across R.')} ${props.audio ? 'AC' : `i = ${engineering(props.current, 'A')}`}`}>
    <g class="wire">
      <path d="M100 99V62H274 M322 62H480V91 M480 139V171 M100 139V171 M480 62H552" />
      <circle cx="100" cy="119" r="20" />
      <path d="M87 171H113M91 177H109M96 183H104M467 171H493M471 177H489M476 183H484" />
      {lowPass()
        ? <><rect x="274" y="50" width="48" height="24" fill="#fff" /><path d="M480 91V107M480 123V139" /></>
        : <><path d="M274 62H292M304 62H322M292 38V86M304 38V86" /><rect x="471" y="91" width="18" height="48" /></>}
    </g>
    {lowPass() && <path d="M456 107H504M456 123H504" class="wire" />}
    <circle cx="480" cy="62" r="4" fill="currentColor" /><circle cx="552" cy="62" r="3" fill="currentColor" />
    <path d={knobLeader()} class="knob-leader" />
    <foreignObject x="628" y="40" width="140" height="168"><Knob value={props.r} onChange={props.onResistanceChange} t={props.t}/></foreignObject>
    {props.audio ? <path d="M87 119Q94 101 100 119T113 119" class="wire" /> : <text x="100" y="125" text-anchor="middle" class="source-symbol">{props.discharging ? '0' : '+'}</text>}
    <text x="70" y="117" text-anchor="end">{props.audio ? 'Vin' : props.discharging ? '0 V' : `${format(props.voltage)} V`}</text>
    <text x="298" y="24" text-anchor="middle" class="component-label">{seriesLabel()}</text>
    <text x="512" y="110" class="component-label">{shuntLabel()}</text><text x="512" y="130">{shuntValue()}</text>
    <text x="548" y="45" class="output-color">Vout = u{lowPass() ? 'C' : 'R'}</text>
    {!props.audio && (lowPass()
      ? Array.from({ length: count() }, (_, i) => <g><text x={444 + i * 8} y="105" class="charge-dot">+</text><text x={444 + i * 8} y="134" class="charge-dot">−</text></g>)
      : Array.from({ length: count() }, (_, i) => <g><text x="282" y={43 + i * 5.4} class="charge-dot">+</text><text x="311" y={43 + i * 5.4} class="charge-dot">−</text></g>))}
    <path d={props.current >= 0 ? 'M368 41H410L402 36M410 41L402 46' : 'M410 41H368L376 36M368 41L376 46'} fill="none" stroke="var(--rust)" stroke-width="1.8" opacity={props.audio ? .65 : Math.min(1, Math.abs(props.current) * props.r / (props.voltage || 1) + .12)} />
    <text x="390" y="25" text-anchor="middle">{props.audio ? props.t('i střídá směr', 'i alternates') : props.t('směr i', 'i reference')}</text>
    <text x="330" y="196" text-anchor="middle" class="schematic-note">{lowPass()
      ? props.t('Dolní propust · rezistor v sérii, výstup na kondenzátoru', 'Low-pass · series resistor, output across the capacitor')
      : props.t('Horní propust · kondenzátor v sérii, výstup na rezistoru', 'High-pass · series capacitor, output across the resistor')}</text>
  </svg></div><p class="micro">{props.audio ? props.t('Šipka značí referenční směr proudu.', 'The arrow marks the current reference.') : props.t('Značky u kondenzátoru představují náboj. Záporný proud teče opačně než při nabíjení.', 'Marks at the capacitor represent charge. Negative current flows opposite to charging.')}</p>
  <details class="hardware-details"><summary>{props.t('Skutečné součástky', 'Real components')}</summary><div class="component-photos"><figure><img src={`${import.meta.env.BASE_URL}components/potentiometer.jpg`} alt={props.t('Otočný potenciometr', 'Rotary potentiometer')} loading="lazy"/><figcaption>{props.t('Potenciometr: jezdec mění odpor při otáčení hřídele.', 'Potentiometer: the wiper changes resistance as the shaft turns.')} Richard Wheeler (Zephyris), CC BY-SA 3.0.</figcaption></figure><figure><img src={`${import.meta.env.BASE_URL}components/capacitor.jpg`} alt={props.t('Řez fóliovým kondenzátorem', 'Film capacitor cross section')} loading="lazy"/><figcaption>{props.t('Pevný kondenzátor 3,3 nF v řezu. Kapacitu zde měníme výměnou součástky, ne otáčením.', 'A sectioned fixed 3.3 nF capacitor. Change the component to change capacitance; it has no knob.')} TubeTimeUS, CC BY-SA 4.0.</figcaption></figure></div><a href={`${REPO}/blob/main/docs/references.md#photographs`}>{props.t('Zdroje fotografií a licence', 'Photo sources and licenses')}</a></details></div>
}
