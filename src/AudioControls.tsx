import type { Sound } from './audio'
import type { Translator } from './ui'
import { REPO } from './ui'
export type AudioBusy = 'toggle' | 'sound' | null
interface Props {
  t: Translator; audioOn: boolean; busy: AudioBusy; sound: Sound; bypass: boolean; volume: number
  onToggle: () => void; onSound: (sound: Sound) => void; onBypass: (value: boolean) => void; onVolume: (value: number) => void
}
export function AudioControls(props: Props) {
  const loading = () => props.t('Načítám zvuk…', 'Loading audio…')
  const action = () => props.busy === 'toggle' ? loading()
    : props.audioOn ? props.t('Zastavit zvuk', 'Stop audio')
    : props.busy === 'sound' ? props.t('Zrušit načítání', 'Cancel loading')
    : props.t('▶ Zapnout zvuk', '▶ Start audio')
  return <section class="listen-strip" aria-label={props.t('Zvuková ukázka', 'Audio demonstration')}>
    <div class="listen-heading"><h2>{props.t('Zvukový výstup', 'Audio output')}</h2><p>{props.t('Přehrávej a měň R, C nebo odbočku výstupu. Filtr reaguje okamžitě.', 'Play, then change R, C or the output tap. The filter responds immediately.')}</p></div>
    <div class="audio-controls">
      <button class="primary" aria-disabled={props.busy === 'toggle' ? 'true' : 'false'} onClick={() => { if (props.busy !== 'toggle') props.onToggle() }}>{action()}</button>
      <label class="select-label">{props.t('Ukázka', 'Sound')}<select value={props.busy === 'sound' ? 'loading' : props.sound} onChange={e => props.onSound(e.currentTarget.value as Sound)} disabled={props.busy !== null}>
        {props.busy === 'sound' && <option value="loading" disabled>{loading()}</option>}
        <option value="guitar">{props.t('Kytarová nahrávka · riff E2', 'Recorded guitar · E2 riff')}</option>
        <option value="bass">{props.t('Stejný riff o oktávu níž', 'Same riff one octave lower')}</option>
        <option value="sine">{props.t('Sinus při zvolené f', 'Sine at selected f')}</option>
        <option value="noise">{props.t('Bílý šum · měří přenos', 'White noise · measures the response')}</option>
      </select></label>
      <div class="ab-control" role="group" aria-label={props.t('Zvukový výstup', 'Audio output')}><button aria-pressed={props.bypass ? 'true' : 'false'} onClick={() => props.onBypass(true)}>A · {props.t('Bez filtru', 'Bypass')}</button><button aria-pressed={!props.bypass ? 'true' : 'false'} onClick={() => props.onBypass(false)}>B · {props.t('Přes filtr', 'Filtered')}</button></div>
      <label class="volume">{props.t('Hlasitost', 'Volume')}<input aria-label={props.t('Hlasitost', 'Volume')} type="range" min="0" max="1" step="0.01" value={props.volume} onInput={e => props.onVolume(Number(e.currentTarget.value))}/></label>
    </div>
    <p class="audio-caption">{props.t('A/B používá stejné vstupní zesílení, takže zeslabení patří k účinku filtru. Nejlépe je rozdíl slyšet na dolní propusti, kde ubývají výšky. Bílý šum vykreslí změřenou křivku přenosu. Posuvník f mění zvuk jen u sinusovky.', 'A/B keeps the same input gain, so attenuation is part of the filter effect. The difference is clearest on the low-pass, where treble disappears. White noise traces the measured response curve. The f slider changes audio only for the sine.')} <a href={`${REPO}/blob/main/docs/references.md#audio`}>FreePats · CC0</a></p>
  </section>
}
