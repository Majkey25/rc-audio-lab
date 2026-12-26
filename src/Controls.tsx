import { engineering } from './physics'
import type { Translator } from './ui'
interface Props { t: Translator; label: string; value: number; min: number; max: number; unit: string; onChange: (value: number) => void; log?: boolean; step?: number }
export function Control(props: Props) {
  return <label class="control"><span>{props.label}<output>{engineering(props.value, props.unit)}</output></span>
    <input type="range" aria-label={props.label} aria-valuetext={engineering(props.value, props.unit)} min={props.log ? Math.log10(props.min) : props.min} max={props.log ? Math.log10(props.max) : props.max} step={props.log ? 0.005 : props.step ?? 'any'} value={props.log ? Math.log10(props.value) : props.value} onInput={e => props.onChange(props.log ? 10 ** Number(e.currentTarget.value) : Number(e.currentTarget.value))} />
    <span class="range-ends"><span>{engineering(props.min, props.unit)}</span><span>{props.log ? props.t('logaritmicky','logarithmic') : ''}</span><span>{engineering(props.max, props.unit)}</span></span>
  </label>
}
