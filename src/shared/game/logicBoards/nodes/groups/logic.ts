import { registerLogicNodeGroup } from '../../../../extensions/logicBoards/nodes'

registerLogicNodeGroup(
  {
    id: 'logic',
    label: 'Logic',
    order: 1,
    subgroups: [
      { id: 'entry', label: 'Entry' },
      { id: 'branching', label: 'Branching' },
      { id: 'loops', label: 'Loops' },
      { id: 'guards', label: 'Guards' },
      { id: 'compare', label: 'Compare' }
    ]
  },
  'builtin'
)
