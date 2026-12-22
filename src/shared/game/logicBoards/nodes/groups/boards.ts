import { registerLogicNodeGroup } from '../../../../extensions/logicBoards/nodes'

registerLogicNodeGroup(
  {
    id: 'boards',
    label: 'Boards & Signals',
    order: 6,
    subgroups: [
      { id: 'signals', label: 'Signals' },
      { id: 'boards', label: 'Boards' }
    ]
  },
  'builtin'
)
