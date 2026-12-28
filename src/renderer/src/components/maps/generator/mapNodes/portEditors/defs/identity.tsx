import { biomeOfCode, mapGenBiomeRegistry, mapGenMaterialRegistry, materialOfCode } from '@shared/extensions/mapGen/materials'
import { compAt, type MapInputSpec } from '@shared/graphTypes'
import { useExtensions } from '../../../../../../lib/useExtensions'
import { registerPortEditor, type PortEditorProps } from '../../../../../nodeGraph/portEditors'
import { PresetCardPicker } from '../../../materials/PresetCardPicker'

/** The id a Tile / Biome port holds by default: its stored id, else its default value's registered id. */
function defaultIdentity(spec: MapInputSpec): string {
  if (typeof spec.stored === 'string') return spec.stored
  const d = spec.default
  if (d?.kind === 'tile') return materialOfCode(compAt(d.code, 0, 1))?.id ?? ''
  if (d?.kind !== 'biome') return ''
  const id = compAt(d.id, 0, 1)
  return id ? (biomeOfCode(id)?.id ?? '') : (materialOfCode(compAt(d.main, 0, 1))?.id ?? '')
}

/** Tile / Biome picker: Tiles always; Biomes too on a Biome port (a Tile there is a constant Biome). */
function identityEditor(withBiomes: boolean) {
  return function IdentityEditor({ spec, value, onChange, wide }: PortEditorProps) {
    const biomes = useExtensions(mapGenBiomeRegistry)
    const tiles = useExtensions(mapGenMaterialRegistry)
    const cards = [
      ...(withBiomes ? biomes.map((b) => ({ id: b.id, label: b.label, description: b.description, group: 'Biomes', materials: b.rules.map((r) => r.material) })) : []),
      ...tiles.map((m) => ({ id: m.id, label: m.label, description: m.description, group: withBiomes ? 'Tiles' : undefined, materials: [m.id] }))
    ]
    return (
      <span className={wide ? 'block w-full' : 'block w-44'}>
        <PresetCardPicker dense={!wide} cards={cards} value={typeof value === 'string' ? value : defaultIdentity(spec)} title={`Pick ${spec.label.toLowerCase()}`} onChange={onChange} />
      </span>
    )
  }
}

registerPortEditor({ id: 'tile', component: identityEditor(false), readDefault: defaultIdentity })
registerPortEditor({ id: 'biome', component: identityEditor(true), readDefault: defaultIdentity })
