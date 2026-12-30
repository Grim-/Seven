import { registerPieceListConversion, storedPiecePlans } from '../pieceLists'
import { withTraitsListed } from '../trees/looseTraits'
import { convertTraitReactions } from '../trees/traitReactions'

registerPieceListConversion({
  id: 'trait-reactions-v1',
  domain: 'trait-reactions',
  title: 'Traits hold reactions',
  description:
    'A trait that reacted to one signal now holds that as a Reaction inside it, with the same signal, conditions, target, chance, cooldown and effects; its passive parts stay on the trait. A Reaction that stood on its own on a character or object goes into a trait of its own. The old "cooldown" consume choice becomes "none" (the cooldown is on the reaction now).',
  done: 'Reaction',
  plans: () => storedPiecePlans(withTraitsListed(convertTraitReactions))
})
