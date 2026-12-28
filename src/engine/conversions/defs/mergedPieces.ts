import { registerPieceListConversion, storedPiecePlans, storyboardPlans } from '../pieceLists'
import { convertMergedPieces } from '../trees/mergedPieces'

registerPieceListConversion({
  id: 'merged-pieces-v1',
  domain: 'merged-pieces',
  title: 'Duplicate pieces merged',
  description:
    'World Effects becomes Effects, which runs the same pieces. Reset Spawner becomes Control Spawner set to reset; with no spawner picked it still resets them all. Run it before opening or playing those worlds.',
  done: 'the merged pieces',
  plans: () => [...storedPiecePlans((value) => convertMergedPieces(value)), ...storyboardPlans((value) => convertMergedPieces(value))]
})
