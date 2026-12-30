import { boardNodeRegistry } from '@shared/extensions/nodes/registry'
import '@shared/game/storyboards/catalog'
import '@shared/game/storyboards/recipes'
import '@shared/game/logicBoards/recipes'
import { logicNodeRegistry } from '@shared/game/logicBoards/nodes'
import { nodeOutputs, type GraphNodeSpec } from '@shared/graphTypes'
import { storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import { describeEach, fieldsLine, ownerTag, registerGuideInsert } from '../registry'

registerGuideInsert({
  id: 'boardNodes',
  text: () =>
    describeEach(
      [...boardNodeRegistry.list()].sort((a, b) => a.graphScope.localeCompare(b.graphScope) || a.group.localeCompare(b.group)),
      (n) =>
        [
          `- ${n.id} — ${n.label} [${n.graphScope} · ${n.group}]${ownerTag(boardNodeRegistry, n.id)}`,
          `  outputs: ${n.outputs.map((o) => o.id).join(', ') || '-'}`,
          fieldsLine(n.params) && `  ${fieldsLine(n.params)}`
        ]
          .filter(Boolean)
          .join('\n'),
      (n) => n.id
    )
})

registerGuideInsert({
  id: 'logicNodes',
  text: () =>
    describeEach(
      [...logicNodeRegistry.list()].sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.id.localeCompare(b.id)),
      (n) =>
        [
          `- ${n.id} — ${n.label} [${n.group}${n.subgroup ? ` / ${n.subgroup}` : ''}]${ownerTag(logicNodeRegistry, n.id)}`,
          `  in: ${n.inputs.map((i) => `${i.id}:${i.type.type}`).join(', ') || '-'}`,
          `  out: ${nodeOutputs(n as GraphNodeSpec, {}).map((o) => `${o.id}:${o.type.type}`).join(', ') || '-'}`
        ].join('\n'),
      (n) => n.id
    )
})

registerGuideInsert({
  id: 'storyRecipes',
  text: () =>
    describeEach(
      [...storyRecipeRegistry.list()].sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.id.localeCompare(b.id)),
      (r) => `- ${r.id} — ${r.name} (${r.presentation ?? 'stage'}): ${r.description ?? ''}${ownerTag(storyRecipeRegistry, r.id)}`,
      (r) => r.id
    )
})

registerGuideInsert({
  id: 'logicRecipes',
  text: () =>
    describeEach(
      [...logicRecipeRegistry.list()].sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.id.localeCompare(b.id)),
      (r) => `- ${r.id} — ${r.name} [${r.category ?? 'mechanics'}]: ${r.description ?? ''}${ownerTag(logicRecipeRegistry, r.id)}`,
      (r) => r.id
    )
})
