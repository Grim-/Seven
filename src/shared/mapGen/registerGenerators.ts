import {
  BUILTIN_DUNGEONS,
  generateDungeon,
  generateMap,
  listDungeonKinds,
  listShaperKinds
} from 'agent_map_gen'
import { registerMapGenerator } from '@shared/extensions/mapGen/registry'

// Auto-register every Overworld Shaper from `agent_map_gen` (zero hardcoded lists!)
for (const [idx, s] of listShaperKinds().entries()) {
  const groups = [...new Set(s.fields.map((f) => f.group))].slice(0, 3)
  registerMapGenerator({
    id: `overworld:${s.id}`,
    kind: 'overworld',
    label: s.label,
    description: s.description,
    tags: groups,
    order: 10 + idx * 10,
    fields: s.fields,
    defaultConfig: s.defaultConfig,
    generate: ({ width, height, seed, config }) =>
      generateMap({ shaper: s.id, width, height, seed, config })
  })
}

// Auto-register every Dungeon Blueprint from `agent_map_gen`
for (const [idx, d] of listDungeonKinds().entries()) {
  const full = BUILTIN_DUNGEONS[d.id]
  registerMapGenerator({
    id: `dungeon:${d.id}`,
    kind: 'dungeon',
    label: d.label,
    description: d.description,
    tags: d.corridorStyles.slice(0, 3),
    order: 10 + idx * 10,
    fields: [],
    defaultConfig: full ? structuredClone(full) : {},
    generate: ({ width, height, seed, config }) =>
      generateDungeon({ kind: d.id, width, height, seed, config })
  })
}
