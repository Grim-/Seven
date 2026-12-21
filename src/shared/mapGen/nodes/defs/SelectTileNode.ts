import { blurField } from 'agent_map_gen'
import { mapGenMaterialRegistry, type MapGenMaterialTag } from '@shared/extensions/mapGen/materials'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { compAt, gridOf, isGrid, numberValue, type GraphNodeIO, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'
import { BoolPort, FloatPort, IntPort, TilePort } from '../ports'

const TAG_SET = new Set<string>(['walkable', 'liquid', 'hot', 'solid'])

export class SelectTileNode extends MapNodeDef {
  readonly id = 'select_tile'
  readonly label = 'Select Tile'
  readonly group = 'Select & Analyze'
  readonly order = 310
  readonly description =
    'Builds a 0–1 mask from a Map or Tile grid: match one specific Tile, Empty cells, or any registered material category (Liquid, Walkable, Solid, Hot), with optional Invert and Blur.'
  readonly inputs: readonly MapInputSpec[] = [
    new TilePort('tiles', 'Tiles', { hint: 'The tiles to look in (a Map gives its own).' }),
    new TilePort('tile', 'Tile', { hint: 'The specific Tile to find (used when Match is Specific Tile).', optional: true }),
    new BoolPort('invert', 'Invert', { default: false, section: 'Selection', hint: 'Flip the selection (0 ↔ 1) before Blur.' }),
    new IntPort('blur', 'Blur', { default: 0, span: { min: 0, max: 16, step: 1 }, section: 'Selection' })
  ]
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'match',
      label: 'Match',
      default: 'tile',
      group: 'Selection',
      options: [
        { value: 'tile', label: 'Specific Tile' },
        { value: 'liquid', label: 'Any Liquid (Water / Lava)' },
        { value: 'walkable', label: 'Walkable Ground' },
        { value: 'solid', label: 'Solid / Blocking' },
        { value: 'hot', label: 'Hot (Lava / Magma)' },
        { value: 'empty', label: 'Empty (Unpainted)' }
      ]
    }
  ]
  readonly outputs: readonly MapOutputSpec[] = [new FloatPort('mask', 'Selection', { hint: '1 where matched, fading with Blur.' })]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const tiles = io.input('tiles')
    if (tiles?.kind !== 'tile' || !isGrid(tiles.code)) return {}

    const match = String(io.param('match') ?? 'tile')
    const invert = numIn(io, 'invert', 0) > 0
    const { width, height, values } = tiles.code
    const sel = new Float32Array(values.length)

    if (match === 'empty') {
      for (let i = 0; i < values.length; i++) sel[i] = (Math.round(values[i]) === 0) !== invert ? 1 : 0
    } else if (TAG_SET.has(match)) {
      const tag = match as MapGenMaterialTag
      const materials = mapGenMaterialRegistry.list()
      let maxCode = 0
      for (const m of materials) if (m.code > maxCode) maxCode = m.code
      const lut = new Uint8Array(maxCode + 1)
      for (const m of materials) if (m.tags.includes(tag)) lut[m.code] = 1
      for (let i = 0; i < values.length; i++) {
        const code = Math.round(values[i])
        const hit = code >= 0 && code <= maxCode && lut[code] === 1
        sel[i] = hit !== invert ? 1 : 0
      }
    } else {
      const tile = io.input('tile')
      if (tile?.kind !== 'tile') return {}
      const want = Math.round(compAt(tile.code, 0, width))
      for (let i = 0; i < values.length; i++) sel[i] = (Math.round(values[i]) === want) !== invert ? 1 : 0
    }

    const blur = Math.max(0, Math.round(numIn(io, 'blur', 0)))
    const out = blur > 0 ? blurField(sel, width, height, blur) : sel
    return { mask: numberValue('float', [gridOf(width, height, out)]) }
  }
}

registerMapNode(new SelectTileNode())
