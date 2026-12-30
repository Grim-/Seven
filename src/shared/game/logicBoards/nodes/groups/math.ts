import { registerLogicNodeGroup } from '../../../../extensions/logicBoards/nodes'

registerLogicNodeGroup(
  {
    id: 'math',
    label: 'Math',
    order: 2,
    subgroups: [
      { id: 'arithmetic', label: 'Arithmetic' },
      { id: 'random', label: 'Random & Dice' },
      { id: 'vectors', label: 'Vectors' },
      { id: 'text', label: 'Text' }
    ]
  },
  'builtin'
)
