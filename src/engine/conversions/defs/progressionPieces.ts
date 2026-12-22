import { CLASS_TEMPLATES } from '@shared/game/defs'
import { registerPieceListConversion, storedPiecePlans } from '../pieceLists'
import { convertProgressionPieces, dropClassCurves } from '../trees/progressionPieces'

registerPieceListConversion({
  id: 'progression-pieces-v1',
  domain: 'progression-pieces',
  title: 'Merge Classes and Skills into Progression',
  description:
    'Level & XP, Classes and Skills become one Progression piece on every character and template. Classes keep their levels and rewards; the character level becomes at least the sum of class levels. Each class’s own XP and every XP curve are dropped (one XP pool now, D&D 5e table by default). Skill ranks become flat skill bonuses, so check totals stay the same.',
  done: 'Progression',
  plans: () => storedPiecePlans(convertProgressionPieces, { defs: { type: CLASS_TEMPLATES, convert: dropClassCurves } })
})
