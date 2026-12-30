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
  tone: 'default',
  family: 'Text & Choices',
  order: 20,
  inline: (raw) => (typeof raw === 'string' ? { kind: 'enum', value: raw } : null),
  describe: (value) => (value.kind === 'enum' ? value.value : 'Choice')
})
registerGraphType({
  id: 'tile',
  label: 'Tile',
  domain: 'tile',
  discrete: true,
  unfolds: [
    { id: 'id', label: 'Tile Code', type: 'int' },
    { id: 'walkable', label: 'Walkable', type: 'bool' },
    { id: 'liquid', label: 'Liquid', type: 'bool' },
    { id: 'solid', label: 'Solid', type: 'bool' },
    { id: 'empty', label: 'Empty', type: 'bool' },
    { id: 'moveCost', label: 'Move Cost', type: 'float' },
    { id: 'heat', label: 'Heat', type: 'float' },
    { id: 'color', label: 'Color', type: 'color' }
  ],
  partLabels: {
    id: 'Tile Code',
    walkable: 'Walkable',
    liquid: 'Liquid',
    solid: 'Solid',
    empty: 'Empty',
    moveCost: 'Move Cost',
    heat: 'Heat',
    color: 'Color'
  },
  partHints: {
    id: 'The Tile’s number (0 is Empty)',
    walkable: 'True where it can be walked on',
    liquid: 'True where it is a liquid (water, lava…)',
    solid: 'True where it is solid (rock, walls…)',
    empty: 'True where there is no Tile',
    moveCost: 'How much walking across it costs (1 is normal)',
    heat: 'How hot it is',
    color: 'Its colour'
  },
  modes: ['code', 'ramp'],
  fieldable: true,
  widget: 'tile',
  tone: 'teal',
  family: 'World & Maps',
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
    { id: 'id', label: 'Biome Code', type: 'int' },
    { id: 'main', label: 'Main Tile', type: 'tile' }
  ],
  partLabels: { id: 'Biome Code', main: 'Main Tile' },
  partHints: { id: 'The Biome’s number (0 when it is a single Tile)', main: 'The Tile it mostly paints' },
  modes: ['code', 'ramp'],
  fieldable: true,
  widget: 'biome',
  tone: 'teal',
  family: 'World & Maps',
  order: 31,
  valueNode: { id: 'logic_biome_ref', subgroup: 'maps', icon: 'Trees' },
  inline(raw) {
    const code = codeOf(raw, (id) => mapGenBiomeRegistry.get(id))
    if (code !== null) return { kind: 'biome', id: code, main: biomeMainTile(biomeOfCode(code)) }
    // A Tile's id stands for that Tile promoted to a constant Biome: fixed, unlike a real Biome's rules.
    const tile = typeof raw === 'string' ? mapGenMaterialRegistry.get(raw)?.code : undefined
    return tile === undefined ? null : { kind: 'biome', id: 0, main: tile }
  },
  describe: (value) => (value.kind === 'biome' && typeof value.id === 'number' ? (mapGenBiomeRegistry.list().find((b) => b.code === value.id)?.label ?? `Biome ${value.id}`) : 'Biomes')
})
registerGraphType({
  id: 'map',
  label: 'Map Grid',
  domain: 'map',
  partLabels: {
    land: 'Land',
    height: 'Height',
    moisture: 'Moisture',
    temperature: 'Temperature',
    water: 'Water',
    road: 'Roads',
    floor: 'Floor',
    path: 'Path',
    mask: 'Mask',
    tiles: 'Tiles',
    biome: 'Biome'
  },
  partHints: {
    land: 'How much each cell is land rather than water, 0–1',
    height: 'How high each cell is, 0–1',
    moisture: 'How wet each cell is, 0–1',
    temperature: 'How hot each cell is, 0–1',
    water: 'How much water each cell holds, 0–1',
    road: 'Where roads run, 0–1 (Biomes paint paths at 0.5 and above)',
    floor: 'Walkable floor carved by corridors: 1 on floor, 0 elsewhere',
    path: 'Where Carve Path carved: 1 on the path, 0 elsewhere',
    mask: 'Which cells a stamp covers, 0–1',
    tiles: 'The Tile on each cell (worked out from its Biome)',
    biome: 'The Biome on each cell'
  },
  fieldable: false,
  widget: null,
  tone: 'ok',
  shape: 'collection',
  family: 'World & Maps',
  order: 50
})
