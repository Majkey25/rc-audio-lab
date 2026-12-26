import { engineering } from './physics'
import type { Translator } from './ui'
export function Knob(props: { value: number; onChange: (value: number) => void; t: Translator }) {
  let drag: { y: number; value: number } | null = null
  const proportion = () => (Math.log10(props.value) - 4) / 2
  const angle = () => -135 + proportion() * 270
  const update = (next: number) => props.onChange(Math.max(10000, Math.min(1000000, next)))
  return <div class="knob-control"><div class="knob" role="slider" tabindex={0} aria-label={props.t('Otočný ovladač odporu','Rotary resistance control')} aria-valuemin={10000} aria-valuemax={1000000} aria-valuenow={Math.round(props.value)} aria-valuetext={engineering(props.value,'Ω')}
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag = { y: e.clientY, value: props.value } }}
    onPointerMove={e => { if (drag) update(drag.value * 10 ** ((drag.y - e.clientY) / 75)) }}
    onPointerUp={() => { drag = null }} onPointerCancel={() => { drag = null }}
    onKeyDown={e => { const actions: Record<string,number> = { ArrowUp: props.value * 10 ** .025, ArrowRight: props.value * 10 ** .025, ArrowDown: props.value / 10 ** .025, ArrowLeft: props.value / 10 ** .025, Home: 10000, End: 1000000 }; if(e.key in actions){e.preventDefault(); update(actions[e.key])} }}>
    <svg viewBox="0 0 170 170" aria-hidden="true"><path d="M35 128 A65 65 0 1 1 135 128" fill="none" stroke="#d2dce5" stroke-width="7" /><circle cx="85" cy="80" r="47" fill="#213a54" stroke="#10273c" stroke-width="2"/><g transform={`rotate(${angle()} 85 80)`}><path d="M85 44V58" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g><text x="85" y="148" text-anchor="middle">{engineering(props.value,'Ω')}</text></svg>
  </div><p class="micro">{props.t('R · táhni svisle nebo použij šipky','R · drag vertically or use arrow keys')}</p></div>
}
