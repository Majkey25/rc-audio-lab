import { useState, type PointerEvent } from 'react'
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
export function Plot({ t, title, traces, xDomain, yDomain, xLabel, yLabel, xTicks, yTicks, log, marker, markerLabel, cursor }: Props) {
  const [selection, setSelection] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const position = hover ?? selection
  const width = 440, height = 250, left = 60, right = 28, top = marker === undefined ? 22 : 32, bottom = 44
  const transform = (v: number) => log ? Math.log10(v) : v
  const start = transform(xDomain[0]), span = transform(xDomain[1]) - start
  const fraction = (v: number) => (transform(v) - start) / span
  const x = (v: number) => left + fraction(v) * (width - left - right)
  const y = (v: number) => top + (yDomain[1] - Math.max(yDomain[0], Math.min(yDomain[1], v))) / (yDomain[1] - yDomain[0]) * (height - top - bottom)

  function valueAt(ratio: number) {
    if (ratio <= 0) return xDomain[0]
    if (ratio >= 1) return xDomain[1]
    const scaled = start + ratio * span
    return log ? 10 ** scaled : scaled
  }

  const hint = t('Hodnoty zjistíš dotykem, myší nebo šipkami.', 'Tap, hover or use arrow keys to inspect values.')
  const initial = cursor ?? xDomain[0]
  const value = position === null ? initial : valueAt(position)
  const readout = position === null ? null : `${format(value)}${log ? ' Hz' : ''} · ` + traces.map(trace => {
    const reading = trace.valueAt(value)
    return `${trace.name}: ${reading === undefined ? t('bez dat', 'no data') : format(reading)}`
  }).join(' · ')

  function select(ratio: number | null) {
    setHover(null)
    setSelection(ratio)
  }

  function inspect(event: PointerEvent<SVGSVGElement>) {
    // The height limit can leave empty space on either side of the SVG viewBox.
    const matrix = event.currentTarget.getScreenCTM()
    if (!matrix) return
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    const ratio = Math.max(0, Math.min(1, (point.x - left) / (width - left - right)))
    if (event.pointerType === 'touch' || event.buttons) select(ratio)
    else setHover(ratio)
  }

  return <figure className="plot">
    <svg viewBox={`0 0 ${width} ${height}`} role="slider" tabIndex={0} aria-label={`${title}. ${xLabel}; ${yLabel}.`} aria-description={hint}
      aria-valuemin={xDomain[0]} aria-valuemax={xDomain[1]} aria-valuenow={value} aria-valuetext={readout ?? undefined}
      onPointerDown={inspect} onPointerMove={inspect}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={() => select(null)} onBlur={() => select(null)}
      onFocus={() => setSelection(current => current ?? fraction(initial))}
      onKeyDown={event => {
        const current = position ?? fraction(initial), step = 1 / (traces[0].points.length - 1)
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
      {xTicks.map(tick => <g key={tick}>
        <line className="gridline" x1={x(tick)} y1={top} x2={x(tick)} y2={height - bottom} />
        <text x={x(tick)} y={height - bottom + 17} textAnchor="middle">{log && tick >= 1000 ? `${format(tick / 1000)}k` : format(tick)}</text>
      </g>)}
      {yTicks.map(t => <g key={t}><line className="gridline" x1={left} y1={y(t)} x2={width - right} y2={y(t)} /><text x={left - 12} y={y(t) + 4} textAnchor="end">{format(t)}</text></g>)}
      {traces.map(trace => <path key={trace.name} data-testid={trace.id}
        d={trace.points.map(([px, py, breakBefore], i) => `${!i || breakBefore ? 'M' : 'L'}${x(px).toFixed(2)},${y(py).toFixed(2)}`).join(' ')}
        fill="none" stroke={trace.color} strokeWidth="2.3" strokeDasharray={trace.dashed ? '6 4' : undefined} />)}
      {marker !== undefined && marker >= xDomain[0] && marker <= xDomain[1] && <g>
        <line className="marker" x1={x(marker)} x2={x(marker)} y1={top} y2={height - bottom} />
        <text className="marker-label" x={x(marker)} y={top / 2} textAnchor="middle">{markerLabel}</text>
      </g>}
      {cursor !== undefined && <line className="cursor" x1={x(cursor)} x2={x(cursor)} y1={top} y2={height - bottom} />}
      {position !== null && <line className="hoverline" x1={x(value)} x2={x(value)} y1={top} y2={height - bottom} />}
      <text x={width / 2} y={height - 6} textAnchor="middle">{xLabel}</text>
      <text transform={`translate(17 ${height / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>
    </svg>
    <figcaption>
      <span className="legend">{traces.map(trace => <span key={trace.name}><i style={{ borderColor: trace.color, borderTopStyle: trace.dashed ? 'dashed' : 'solid' }} />{trace.name}</span>)}</span>
      <span className="plot-readout">{readout ?? hint}</span>
    </figcaption>
  </figure>
}
