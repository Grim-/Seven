import { registerPieceListConversion, storedPiecePlans } from '../pieceLists'
import { convertConditionGroups } from '../trees/conditionGroups'

registerPieceListConversion({
  id: 'condition-groups-v1',
  domain: 'condition-groups',
  title: 'All, Any and Not conditions keep their conditions where they are read',
  description:
    'Some All, Any and Not conditions (mostly from converted map triggers) kept what they hold under an old field the checks no longer read, so they never passed or failed as set. They move to the field the editor and the checks use. Run it before playing those worlds.',
  done: 'condition groups',
  plans: () => storedPiecePlans((value) => convertConditionGroups(value))
})
