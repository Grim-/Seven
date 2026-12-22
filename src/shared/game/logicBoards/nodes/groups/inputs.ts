import { registerLogicNodeGroup } from '../../../../extensions/logicBoards/nodes'

registerLogicNodeGroup(
  {
    id: 'inputs',
    label: 'Inputs',
    order: 3,
    subgroups: [
      { id: 'basic', label: 'Basic' },
      { id: 'gameRules', label: 'Game Rules' },
      { id: 'characters', label: 'Characters & Creatures' },
      { id: 'world', label: 'World' },
      { id: 'maps', label: 'Maps & Environment' },
      { id: 'boards', label: 'Boards & Effects' }
    ]
  },
  'builtin'
)
