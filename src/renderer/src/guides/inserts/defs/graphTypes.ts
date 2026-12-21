import { graphTypeRegistry } from '@shared/graphTypes'
import { describeEach, ownerTag, registerGuideInsert } from '../registry'

registerGuideInsert({
  id: 'graphTypes',
  text: () =>
    describeEach(
      graphTypeRegistry.list(),
      (t) => `- ${t.id} — ${t.label} (${t.domain})${ownerTag(graphTypeRegistry, t.id)}`,
      (t) => t.id
    )
})
