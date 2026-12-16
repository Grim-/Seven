import { biomeOfCode, mapGenBiomeRegistry, mapGenMaterialRegistry, materialOfCode } from '@shared/extensions/mapGen/materials'
import { compAt, graphTypeRegistry, type GraphInputSpec, type GraphValue } from '@shared/graphTypes'
import { useExtensions } from '../../../../../lib/useExtensions'
import { HexColor, Popover, ScrubNumber, Toggle, VectorField } from '../../../../ui'
import { PresetCardPicker } from '../../materials/PresetCardPicker'
import { registerPortEditor, type PortEditorProps } from './registry'

const lane = (v: GraphValue | undefined, k = 0): number => (v?.kind === 'number' && v.lanes[k] !== undefined ? compAt(v.lanes[k], 0, 1) : 0)
const spanOf = (spec: GraphInputSpec) => ({ min: spec.span?.min ?? 0, max: spec.span?.max ?? 1, step: spec.span?.step ?? 0.01 })
const hex = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0')
const lanesOf = (spec: GraphInputSpec) => graphTypeRegistry.get(spec.type.type)?.lanes ?? 1
const defaultLanes = (spec: GraphInputSpec) => Array.from({ length: lanesOf(spec) }, (_, k) => lane(spec.default, k))

function ScrubEditor({ spec, value, onChange }: PortEditorProps) {
  const fallback = lane(spec.default)
  const shown = typeof value === 'number' ? value : Array.isArray(value) && typeof value[0] === 'number' ? value[0] : fallback
  return <ScrubNumber {...spanOf(spec)} value={shown} defaultValue={fallback} title={spec.hint} onChange={onChange} className="h-5 w-24" />
}

function VectorEditor({ spec, value, onChange }: PortEditorProps) {
  const fallback = defaultLanes(spec)
  const shown = Array.isArray(value) && value.length === fallback.length ? value.map(Number) : fallback
  return <VectorField dense {...spanOf(spec)} value={shown} defaultValue={fallback} onChange={onChange} className="w-40" />
}

function ColorEditor({ spec, value, onChange }: PortEditorProps) {
  const fallback = `#${[0, 1, 2, 3].map((k) => hex(lane(spec.default, k))).join('')}`
  const shown = typeof value === 'string' ? value : fallback
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[260px] p-2"
      title={spec.label}
      trigger={<span title={spec.hint} className="block h-5 w-10 cursor-pointer border border-line/55 hover:border-accent" style={{ background: shown }} />}
    >
      <HexColor alpha value={shown} onChange={onChange} />
    </Popover>
  )
}

function ToggleEditor({ spec, value, onChange }: PortEditorProps) {
  return <Toggle checked={typeof value === 'boolean' ? value : lane(spec.default) > 0} onChange={onChange} />
}

/** The id a Tile / Biome port holds by default: its stored id, else its default value's registered id. */
function defaultIdentity(spec: GraphInputSpec): string {
  if (typeof spec.stored === 'string') return spec.stored
  const d = spec.default
  if (d?.kind === 'tile') return materialOfCode(compAt(d.code, 0, 1))?.id ?? ''
  if (d?.kind !== 'biome') return ''
  const id = compAt(d.id, 0, 1)
  return id ? (biomeOfCode(id)?.id ?? '') : (materialOfCode(compAt(d.main, 0, 1))?.id ?? '')
}

/** Tile / Biome picker: Tiles always; Biomes too on a Biome port (a Tile there is a constant Biome). */
function identityEditor(withBiomes: boolean) {
  return function IdentityEditor({ spec, value, onChange }: PortEditorProps) {
    const biomes = useExtensions(mapGenBiomeRegistry)
    const tiles = useExtensions(mapGenMaterialRegistry)
    const cards = [
      ...(withBiomes ? biomes.map((b) => ({ id: b.id, label: b.label, description: b.description, materials: b.rules.map((r) => r.material) })) : []),
      ...tiles.map((m) => ({ id: m.id, label: m.label, description: m.description, materials: [m.id] }))
    ]
    return (
      <span className="block w-32">
        <PresetCardPicker dense cards={cards} value={typeof value === 'string' ? value : defaultIdentity(spec)} title={`Pick ${spec.label.toLowerCase()}`} onChange={onChange} />
      </span>
    )
  }
}

registerPortEditor({ id: 'scrub', component: ScrubEditor })
registerPortEditor({ id: 'vector', component: VectorEditor })
registerPortEditor({ id: 'color', component: ColorEditor })
registerPortEditor({ id: 'toggle', component: ToggleEditor })
registerPortEditor({ id: 'tile', component: identityEditor(false) })
registerPortEditor({ id: 'biome', component: identityEditor(true) })
