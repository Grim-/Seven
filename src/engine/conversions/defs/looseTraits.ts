import { registerPieceListConversion, storedPiecePlans } from '../pieceLists'
import { gatherLooseTraits } from '../trees/looseTraits'

registerPieceListConversion({
  id: 'loose-traits-v1',
  domain: 'loose-traits',
  title: 'Traits move into their own list',
  description:
    'Earlier versions could keep a trait loose among the pieces of a character, creature or map object. Each one moves into that character’s or object’s own list of traits, with its settings, uses and cooldowns as they were. Run it before opening or playing those worlds: until then loose traits are left out.',
  done: 'traits in their own list',
  plans: () => storedPiecePlans(gatherLooseTraits)
})
