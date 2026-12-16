import { useExtensions } from '../../../../lib/useExtensions'
import { mapGenBiomeRegistry } from '@shared/extensions/mapGen/materials'
import type { ParamControlProps } from '../../../canvasEditor/paramControls'
import { PresetCardPicker } from '../materials/PresetCardPicker'

/** Biome preset cards, each showing the materials its rules paint. */
export function BiomePicker({ value, onChange }: ParamControlProps) {
  const biomes = useExtensions(mapGenBiomeRegistry)
  const cards = biomes.map((b) => ({ id: b.id, label: b.label, description: b.description, materials: b.rules.map((r) => r.material) }))
  return <PresetCardPicker cards={cards} value={value} title="Pick biome preset" onChange={onChange} />
}
