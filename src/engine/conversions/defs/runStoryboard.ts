import { registerPieceListConversion, storedPiecePlans, storyboardPlans } from '../pieceLists'
import { convertRunStoryboard } from '../trees/runStoryboard'

registerPieceListConversion({
  id: 'run-storyboard-v1',
  domain: 'run-storyboard',
  title: 'Trigger Actions are gone: Use Trigger Action becomes Run Storyboard',
  description:
    'Pieces stored as Use Trigger Action become Run Storyboard, which is what they always did. Run Trigger Action nodes on boards become Run pieces nodes running the same Storyboard on the same characters. Run it before opening or playing those worlds.',
  done: 'Run Storyboard',
  plans: () => [...storedPiecePlans((value) => convertRunStoryboard(value)), ...storyboardPlans((value) => convertRunStoryboard(value))]
})
