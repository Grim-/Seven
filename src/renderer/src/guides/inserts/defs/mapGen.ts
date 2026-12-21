import { mapGenBiomeRegistry, mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { mapRecipeRegistry } from '@shared/extensions/mapGen/recipes'
import { nodeInputs, nodeOutputs } from '@shared/graphTypes'
import { describeEach, fieldsLine, ownerTag, portsLine, registerGuideInsert } from '../registry'

registerGuideInsert({
  id: 'mapNodes',
  text: () =>
    describeEach(
      [...mapNodeRegistry.list()].sort((a, b) => (a.group ?? '').localeCompare(b.group ?? '') || (a.order ?? 100) - (b.order ?? 100)),
      (n) =>
        [`- ${n.id} — ${n.label} [${n.group ?? 'Nodes'}]${ownerTag(mapNodeRegistry, n.id)}`, `  ${portsLine(nodeInputs(n, {}), nodeOutputs(n, {}))}`, fieldsLine(n.params) && `  ${fieldsLine(n.params)}`]
          .filter(Boolean)
          .join('\n'),
      (n) => n.id
    )
})

registerGuideInsert({
  id: 'mapBiomes',
  text: () =>
    describeEach(
      mapGenBiomeRegistry.list(),
      (b) => `- ${b.id} — ${b.label}${ownerTag(mapGenBiomeRegistry, b.id)}`,
      (b) => b.id
    )
})

registerGuideInsert({
  id: 'mapTiles',
  text: () =>
    describeEach(
      mapGenMaterialRegistry.list(),
      (m) => `- ${m.id} — ${m.label}${ownerTag(mapGenMaterialRegistry, m.id)}`,
      (m) => m.id
    )
})

registerGuideInsert({
  id: 'mapRecipes',
  text: () => describeEach(mapRecipeRegistry.list(), (r) => `- ${r.id} — ${r.name} (${r.category})${ownerTag(mapRecipeRegistry, r.id)}`, (r) => r.id)
})
