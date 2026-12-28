import { BUILTIN_DUNGEONS, listDungeonKinds, listShaperKinds, planDungeon, planMap } from 'agent_map_gen'
import { keptShapes } from '@shared/graphTypes'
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
    plan: ({ width, height, seed, config, grid }) => planMap({ shaper: s.id, width, height, seed, config, grid })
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
    plan: async ({ width, height, seed, config }) => {
      const planned = await planDungeon({ kind: d.id, width, height, seed, config })
      // Its shapes come numbered over all of the map: each area keeps only those it holds, numbered again.
      return {
        over: (area) => {
          const map = planned.over(area)
          return { ...map, collections: Object.fromEntries(Object.entries(map.collections).map(([k, c]) => [k, keptShapes(c, c.index, c.width, c.height, 0, 0)])) }
        }
      }
    }
  })
}
