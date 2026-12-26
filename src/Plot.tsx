import { createSignal, createMemo, For } from 'solid-js'
import { format } from './physics'
import type { Translator } from './ui'

export interface Trace {
  name: string; color: string; dashed?: boolean; id?: string
  points: [x: number, y: number, breakBefore?: boolean][]
  valueAt: (x: number) => number | undefined
}
interface Props {
  t: Translator;
  title: string; traces: Trace[]; xDomain: [number, number]; yDomain: [number, number]
  xLabel: string; yLabel: string; xTicks: number[]; yTicks: number[]
  log?: boolean; marker?: number; markerLabel?: string; cursor?: number
}
export function Plot(props: Props) {
  const [selection, setSelection] = createSignal<number | null>(null)
  const [hover, setHover] = createSignal<number | null>(null)
  const position = () => hover() ?? selection()
  const width = 440, height = 250, left = 60, right = 28, top = () => props.marker === undefined ? 22 : 32, bottom = 44
  const transform = (v: number) => props.log ? Math.log10(v) : v
  const start = () => transform(props.xDomain[0]), span = () => transform(props.xDomain[1]) - start()
  const fraction = (v: number) => (transform(v) - start()) / span()
  const x = (v: number) => left + fraction(v) * (width - left - right)
  const y = (v: number) => top() + (props.yDomain[1] - Math.max(props.yDomain[0], Math.min(props.yDomain[1], v))) / (props.yDomain[1] - props.yDomain[0]) * (height - top() - bottom)

  function valueAt(ratio: number) {
    if (ratio <= 0) return props.xDomain[0]
    if (ratio >= 1) return props.xDomain[1]
    const scaled = start() + ratio * span()
    return props.log ? 10 ** scaled : scaled
  }

  const hint = () => props.t('Hodnoty zjistíš dotykem, myší nebo šipkami.', 'Tap, hover or use arrow keys to inspect values.')
  const initial = () => props.cursor ?? props.xDomain[0]
  const value = () => position() === null ? initial() : valueAt(position()!)
  const readout = createMemo(() => position() === null ? null : `${format(value())}${props.log ? ' Hz' : ''} · ` + props.traces.map(trace => {
    const reading = trace.valueAt(value())
    return `${trace.name}: ${reading === undefined ? props.t('bez dat', 'no data') : format(reading)}`
  }).join(' · '))

  function select(ratio: number | null) {
    setHover(null)
    setSelection(ratio)
  }

  function inspect(event: PointerEvent & { currentTarget: SVGSVGElement }) {
    // The height limit can leave empty space on either side of the SVG viewBox.
    const matrix = event.currentTarget.getScreenCTM()
    if (!matrix) return
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    const ratio = Math.max(0, Math.min(1, (point.x - left) / (width - left - right)))
    if (event.pointerType === 'touch' || event.buttons) select(ratio)
    else setHover(ratio)
  }

  return <figure class="plot">
    <svg viewBox={`0 0 ${width} ${height}`} role="slider" tabindex={0} aria-label={`${props.title}. ${props.xLabel}; ${props.yLabel}.`} aria-description={hint()}
      aria-valuemin={props.xDomain[0]} aria-valuemax={props.xDomain[1]} aria-valuenow={value()} aria-valuetext={readout() ?? undefined}
      onPointerDown={inspect} onPointerMove={inspect}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={() => select(null)} onBlur={() => select(null)}
      onFocus={() => setSelection(current => current ?? fraction(initial()))}
      onKeyDown={event => {
        const current = position() ?? fraction(initial()), step = 1 / (props.traces[0].points.length - 1)
        let next: number
        switch (event.key) {
          case 'Home': next = 0; break
          case 'End': next = 1; break
          case 'ArrowLeft': case 'ArrowDown': next = current - step; break
          case 'ArrowRight': case 'ArrowUp': next = current + step; break
          default: return
        }
        event.preventDefault()
        select(Math.max(0, Math.min(1, next)))
      }}>
      {props.xTicks.map(tick => <g>
        <line class="gridline" x1={x(tick)} y1={top()} x2={x(tick)} y2={height - bottom} />
        <text x={x(tick)} y={height - bottom + 17} text-anchor="middle">{props.log && tick >= 1000 ? `${format(tick / 1000)}k` : format(tick)}</text>
      </g>)}
      {props.yTicks.map(tick => <g><line class="gridline" x1={left} y1={y(tick)} x2={width - right} y2={y(tick)} /><text x={left - 12} y={y(tick) + 4} text-anchor="end">{format(tick)}</text></g>)}
      {/* Series keep their slots across new samples, tap changes and translations. */}
      <For each={props.traces} keyed={false}>{trace =>
        <path data-testid={trace().id}
          d={trace().points.map(([px, py, breakBefore], i) => `${!i || breakBefore ? 'M' : 'L'}${x(px).toFixed(2)},${y(py).toFixed(2)}`).join(' ')}
          fill="none" stroke={trace().color} stroke-width="2.3" stroke-dasharray={trace().dashed ? '6 4' : undefined} />
      }</For>
      {props.marker !== undefined && props.marker >= props.xDomain[0] && props.marker <= props.xDomain[1] && <g>
        <line class="marker" x1={x(props.marker!)} x2={x(props.marker!)} y1={top()} y2={height - bottom} />
        <text class="marker-label" x={x(props.marker!)} y={top() / 2} text-anchor="middle">{props.markerLabel}</text>
      </g>}
      {props.cursor !== undefined && <line class="cursor" x1={x(props.cursor!)} x2={x(props.cursor!)} y1={top()} y2={height - bottom} />}
      {position() !== null && <line class="hoverline" x1={x(value())} x2={x(value())} y1={top()} y2={height - bottom} />}
      <text x={width / 2} y={height - 6} text-anchor="middle">{props.xLabel}</text>
      <text transform={`translate(17 ${height / 2}) rotate(-90)`} text-anchor="middle">{props.yLabel}</text>
    </svg>
    <figcaption>
      <span class="legend">
        <For each={props.traces} keyed={false}>{trace =>
          <span><i style={{ 'border-color': trace().color, 'border-top-style': trace().dashed ? 'dashed' : 'solid' }} />{trace().name}</span>
        }</For>
      </span>
      <span class="plot-readout">{readout() ?? hint()}</span>
    </figcaption>
  </figure>
}
