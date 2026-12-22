import { biomeOfCode, mapGenBiomeRegistry, mapGenMaterialRegistry } from '../../extensions/mapGen/materials'
import { biomeMainTile } from '../biomes'
import { registerGraphType } from '../types'

/** A code a control stored (a code, or the id of a registered thing with one), else null. */
const codeOf = (raw: unknown, byId: (id: string) => { code: number } | undefined): number | null =>
  typeof raw === 'number' && Number.isInteger(raw) ? raw : typeof raw === 'string' ? (byId(raw)?.code ?? null) : null

registerGraphType({
  id: 'enum',
  label: 'Choice',
  domain: 'enum',
  discrete: true,
  fieldable: false,
  widget: 'enum',
  order: 20,
  inline: (raw) => (typeof raw === 'string' ? { kind: 'enum', value: raw } : null)
})
registerGraphType({
  id: 'tile',
  label: 'Tile',
  domain: 'tile',
  discrete: true,
  unfolds: [
    { id: 'id', type: 'int' },
    { id: 'walkable', type: 'bool' },
    { id: 'liquid', type: 'bool' },
    { id: 'solid', type: 'bool' },
    { id: 'empty', type: 'bool' },
    { id: 'moveCost', type: 'float' },
    { id: 'heat', type: 'float' },
    { id: 'color', type: 'color' }
  ],
  modes: ['code', 'ramp'],
  fieldable: true,
  widget: 'tile',
  tone: 'cyan',
  order: 30,
  inline(raw) {
    const code = codeOf(raw, (id) => mapGenMaterialRegistry.get(id))
    return code === null ? null : { kind: 'tile', code }
  }
})
registerGraphType({
  id: 'biome',
  label: 'Biome',
  domain: 'biome',
  discrete: true,
  unfolds: [
    { id: 'id', type: 'int' },
    { id: 'main', type: 'tile' }
  ],
  modes: ['code', 'ramp'],
  fieldable: true,
  widget: 'biome',
  tone: 'accent',
  order: 31,
  valueNode: { id: 'logic_biome_ref', subgroup: 'maps', icon: 'Trees' },
  inline(raw) {
    const code = codeOf(raw, (id) => mapGenBiomeRegistry.get(id))
    if (code !== null) return { kind: 'biome', id: code, main: biomeMainTile(biomeOfCode(code)) }
    // A Tile's id stands for that Tile promoted to a constant Biome: fixed, unlike a real Biome's rules.
    const tile = typeof raw === 'string' ? mapGenMaterialRegistry.get(raw)?.code : undefined
    return tile === undefined ? null : { kind: 'biome', id: 0, main: tile }
  }
})
registerGraphType({ id: 'map', label: 'Map', domain: 'map', fieldable: false, widget: null, tone: 'orange', order: 50 })
