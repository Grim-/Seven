import { compAt, curveStopsOf, graphTypeRegistry, type MapInputSpec, type GraphValue } from '@shared/graphTypes'
import { CurveField, curvePath, curveSpan, HexColor, Popover, ScrubNumber, Toggle, VectorField } from '../../ui'
import { registerPortEditor, shownValue, type PortEditorProps } from './registry'

const lane = (v: GraphValue | undefined, k = 0): number => (v?.kind === 'number' && v.lanes[k] !== undefined ? compAt(v.lanes[k], 0, 1) : 0)
const spanOf = (spec: MapInputSpec) => ({ min: spec.span?.min ?? 0, max: spec.span?.max ?? 1, step: spec.span?.step ?? 0.01 })
const hex = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0')
const lanesOf = (spec: MapInputSpec) => graphTypeRegistry.get(spec.type.type)?.lanes ?? 1
const defaultLanes = (spec: MapInputSpec) => Array.from({ length: lanesOf(spec) }, (_, k) => lane(shownValue(spec), k))

function ScrubEditor({ spec, value, onChange }: PortEditorProps) {
  const fallback = lane(shownValue(spec))
  const shown = typeof value === 'number' ? value : Array.isArray(value) && typeof value[0] === 'number' ? value[0] : fallback
  return <ScrubNumber {...spanOf(spec)} commitOnRelease value={shown} defaultValue={fallback} title={spec.hint} onChange={onChange} className="h-6 w-28" />
}

function VectorEditor({ spec, value, onChange }: PortEditorProps) {
  const fallback = defaultLanes(spec)
  const shown = Array.isArray(value) && value.length === fallback.length ? value.map(Number) : fallback
  return (
    <VectorField
      dense
      commitOnRelease
      {...spanOf(spec)}
      value={shown}
      defaultValue={fallback}
      onChange={onChange}
      className={fallback.length > 2 ? 'w-60' : 'w-52'}
    />
  )
}

function ColorEditor({ spec, value, onChange }: PortEditorProps) {
  const fallback = `#${[0, 1, 2, 3].map((k) => hex(lane(shownValue(spec), k))).join('')}`
  const shown = typeof value === 'string' ? value : fallback
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[260px] p-2"
      title={spec.label}
      trigger={<span title={spec.hint} className="block h-6 w-10 cursor-pointer border border-line/55 hover:border-accent" style={{ background: shown }} />}
    >
      <HexColor alpha inline value={shown} onChange={onChange} />
    </Popover>
  )
}

function ToggleEditor({ spec, value, onChange }: PortEditorProps) {
  return <Toggle checked={typeof value === 'boolean' ? value : lane(shownValue(spec)) > 0} onChange={onChange} />
}

/** A Curve port: its curve drawn small; click to edit it in a `CurveField`. */
function CurveEditor({ spec, value, onChange }: PortEditorProps) {
  const shown = shownValue(spec)
  const stops = curveStopsOf(value) ?? (shown?.kind === 'curve' ? shown.stops : [])
  const span = spanOf(spec)
  const { lo, hi } = curveSpan(stops, span.min, span.max)
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[300px] p-2"
      title={spec.label}
      trigger={
        <span title={spec.hint} className="block h-6 w-28 cursor-pointer border border-line/55 tone-well-50 hover:border-accent">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="block h-full w-full">
            <path d={curvePath(stops, lo, hi)} fill="none" stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </svg>
        </span>
      }
    >
      <CurveField stops={stops} min={span.min} max={span.max} step={span.step} onChange={onChange} />
    </Popover>
  )
}

const defaultColor = (spec: MapInputSpec) => `#${[0, 1, 2, 3].map((k) => hex(lane(shownValue(spec), k))).join('')}`
const defaultCurve = (spec: MapInputSpec) => {
  const shown = shownValue(spec)
  return shown?.kind === 'curve' ? shown.stops : []
}

registerPortEditor({ id: 'scrub', component: ScrubEditor, readDefault: (spec) => lane(shownValue(spec)) })
registerPortEditor({ id: 'vector', component: VectorEditor, readDefault: defaultLanes })
registerPortEditor({ id: 'color', component: ColorEditor, readDefault: defaultColor })
registerPortEditor({ id: 'toggle', component: ToggleEditor, readDefault: (spec) => lane(shownValue(spec)) > 0 })
registerPortEditor({ id: 'curve', component: CurveEditor, readDefault: defaultCurve })
