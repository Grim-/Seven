import { compAt, curveStopsOf, graphTypeRegistry, type MapInputSpec, type GraphValue } from '@shared/graphTypes'
import { BrowsePick, CurveField, curvePath, curveSpan, HexColor, Popover, ScrubNumber, Toggle, VectorField } from '../../ui'
import { portSpan, registerPortEditor, shownValue, type PortEditorProps } from './registry'

const lane = (v: GraphValue | undefined, k = 0): number => (v?.kind === 'number' && v.lanes[k] !== undefined ? compAt(v.lanes[k], 0, 1) : 0)
const hex = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0')
const lanesOf = (spec: MapInputSpec) => graphTypeRegistry.get(spec.type.type)?.lanes ?? 1
const defaultLanes = (spec: MapInputSpec) => Array.from({ length: lanesOf(spec) }, (_, k) => lane(shownValue(spec), k))

function ScrubEditor({ spec, value, onChange, wide, compact }: PortEditorProps) {
  const fallback = lane(shownValue(spec))
  const shown = typeof value === 'number' ? value : Array.isArray(value) && typeof value[0] === 'number' ? value[0] : fallback
  return (
    <ScrubNumber
      {...portSpan(spec)}
      commitOnRelease
      label={compact ? spec.label : undefined}
      value={shown}
      defaultValue={fallback}
      title={spec.hint}
      onChange={onChange}
      className={compact || wide ? 'h-7 w-full' : 'h-6 w-28'}
    />
  )
}

function VectorEditor({ spec, value, onChange, wide }: PortEditorProps) {
  const fallback = defaultLanes(spec)
  const shown = Array.isArray(value) && value.length === fallback.length ? value.map(Number) : fallback
  return (
    <VectorField
      dense={!wide}
      commitOnRelease
      {...portSpan(spec)}
      value={shown}
      defaultValue={fallback}
      onChange={onChange}
      className={wide ? 'w-full' : fallback.length > 2 ? 'w-60' : 'w-52'}
    />
  )
}

function ColorEditor({ spec, value, onChange, wide, compact }: PortEditorProps) {
  const fallback = `#${[0, 1, 2, 3].map((k) => hex(lane(shownValue(spec), k))).join('')}`
  const shown = typeof value === 'string' ? value : fallback
  if (wide && !compact) return <HexColor alpha inline value={shown} onChange={onChange} />
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[260px] p-2"
      title={spec.label}
      trigger={
        compact ? (
          <span title={spec.hint} className="flex h-7 w-full cursor-pointer items-center justify-between gap-2 border border-line/55 tone-well-60 px-2 hover:border-accent">
            <span className="truncate font-label text-[9.5px] caps-8 text-dim">{spec.label}</span>
            <span className="h-4 w-5 shrink-0 border border-line/60" style={{ background: shown }} />
          </span>
        ) : (
          <span title={spec.hint} className="block h-6 w-10 cursor-pointer border border-line/55 hover:border-accent" style={{ background: shown }} />
        )
      }
    >
      <HexColor alpha inline value={shown} onChange={onChange} />
    </Popover>
  )
}

function ToggleEditor({ spec, value, onChange, compact }: PortEditorProps) {
  const checked = typeof value === 'boolean' ? value : lane(shownValue(spec)) > 0
  if (compact) {
    return (
      <button
        type="button"
        title={spec.hint}
        onClick={() => onChange(!checked)}
        className={`flex h-7 w-full items-center justify-between gap-2 border px-2 font-ui text-[11px] transition-colors cursor-pointer ${
          checked ? 'border-accent/70 bg-accent/10 text-ink' : 'border-line/50 tone-well-60 text-dim hover:border-line hover:text-ink'
        }`}
      >
        <span className="truncate">{spec.label}</span>
        <span className={`font-label text-[9.5px] font-semibold caps-8 ${checked ? 'text-accent' : 'text-faint'}`}>{checked ? 'On' : 'Off'}</span>
      </button>
    )
  }
  return <Toggle checked={checked} onChange={onChange} />
}

function EnumEditor({ spec, value, onChange, wide }: PortEditorProps) {
  const shown = shownValue(spec)
  const fallback = shown?.kind === 'enum' ? shown.value : shown?.kind === 'string' ? shown.value : (spec.choices?.[0]?.value ?? '')
  const current = typeof value === 'string' ? value : fallback
  const options = (spec.choices ?? []).map((c) => ({ value: c.value, label: c.label, group: spec.label }))
  return (
    <div className={wide ? 'w-full' : 'w-36'}>
      <BrowsePick
        value={current || null}
        options={options}
        placeholder={spec.label}
        searchable={options.length > 6}
        clearable={spec.optional}
        onChange={(next) => onChange(next ?? fallback)}
      />
    </div>
  )
}

/** A Curve port: its curve drawn small; click to edit it in a `CurveField`. */
function CurveEditor({ spec, value, onChange, wide }: PortEditorProps) {
  const shown = shownValue(spec)
  const stops = curveStopsOf(value) ?? (shown?.kind === 'curve' ? shown.stops : [])
  const span = portSpan(spec)
  const { lo, hi } = curveSpan(stops, span.min, span.max)
  if (wide) return <CurveField stops={stops} min={span.min} max={span.max} step={span.step} onChange={onChange} />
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

registerPortEditor({ id: 'scrub', component: ScrubEditor, readDefault: (spec) => lane(shownValue(spec)), ranged: true, compact: true })
registerPortEditor({ id: 'vector', component: VectorEditor, readDefault: defaultLanes, ranged: true })
registerPortEditor({ id: 'color', component: ColorEditor, readDefault: defaultColor, compact: true })
registerPortEditor({ id: 'toggle', component: ToggleEditor, readDefault: (spec) => lane(shownValue(spec)) > 0, compact: true })
registerPortEditor({
  id: 'enum',
  component: EnumEditor,
  readDefault: (spec) => {
    const shown = shownValue(spec)
    return shown?.kind === 'enum' ? shown.value : shown?.kind === 'string' ? shown.value : spec.choices?.[0]?.value
  }
})
registerPortEditor({ id: 'curve', component: CurveEditor, readDefault: defaultCurve, ranged: true })
