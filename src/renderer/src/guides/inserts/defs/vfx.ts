import { vfxNodeRegistry } from '@shared/extensions/vfx/nodes'
import { vfxRecipeRegistry } from '@shared/extensions/vfx/recipes'
import { nodeInputs, nodeOutputs } from '@shared/graphTypes'
import { VFX_SPRITE_CATALOG } from '@shared/vfx'
import { vfxBehaviorRegistry } from '@shared/vfx/behaviors/registry'
import { vfxMotionRegistry } from '@shared/vfx/motion/registry'
import { vfxSpawnShapeRegistry } from '@shared/vfx/shapes/registry'
import { vfxScreenImpactRegistry } from '../../../vfx/impacts/registry'
import { vfxSpriteRegistry } from '../../../vfx/sprites/registry'
import { describeEach, fieldsLine, ownerTag, portsLine, registerGuideInsert } from '../registry'

registerGuideInsert({
  id: 'vfxNodes',
  text: () =>
    describeEach(
      vfxNodeRegistry.list(),
      (n) =>
        [`- ${n.id} — ${n.label} [${n.group ?? 'Nodes'}]${ownerTag(vfxNodeRegistry, n.id)}`, `  ${portsLine(nodeInputs(n, {}), nodeOutputs(n, {}))}`, fieldsLine(n.params) && `  ${fieldsLine(n.params)}`]
          .filter(Boolean)
          .join('\n'),
      (n) => n.id
    )
})

registerGuideInsert({
  id: 'vfxBehaviors',
  text: () => describeEach(vfxBehaviorRegistry.list(), (b) => `- ${b.kind} — ${b.label}${ownerTag(vfxBehaviorRegistry, b.id)} ${fieldsLine(b.params)}`.trim(), (b) => b.id)
})

registerGuideInsert({
  id: 'vfxSpawnShapes',
  text: () => describeEach(vfxSpawnShapeRegistry.list(), (s) => `- ${s.kind} — ${s.label}${ownerTag(vfxSpawnShapeRegistry, s.id)} ${fieldsLine(s.params)}`.trim(), (s) => s.id)
})

registerGuideInsert({
  id: 'vfxMotion',
  text: () => describeEach(vfxMotionRegistry.list(), (m) => `- ${m.kind} — ${m.label}${m.travels ? ' (travels to a target)' : ''}${ownerTag(vfxMotionRegistry, m.id)} ${fieldsLine(m.params)}`.trim(), (m) => m.id)
})

registerGuideInsert({
  id: 'vfxRecipes',
  text: () => describeEach(vfxRecipeRegistry.list(), (r) => `- ${r.id} — ${r.name}${ownerTag(vfxRecipeRegistry, r.id)}`, (r) => r.id)
})

registerGuideInsert({
  id: 'vfxSprites',
  text: () => {
    const reg = vfxSpriteRegistry.list()
    if (reg.length) {
      return describeEach(reg, (s) => `- ${s.id} — ${s.label} [${s.category}]${ownerTag(vfxSpriteRegistry, s.id)}`, (s) => s.id)
    }
    return VFX_SPRITE_CATALOG.map((s) => `- ${s.key} — ${s.label} [${s.category}]`).join('\n')
  }
})

registerGuideInsert({
  id: 'vfxScreenImpacts',
  text: () => describeEach(vfxScreenImpactRegistry.list(), (i) => `- ${i.id} — ${i.label}`, (i) => i.id)
})
