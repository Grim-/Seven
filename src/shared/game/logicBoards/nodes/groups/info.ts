import { registerLogicNodeGroup } from '../../../../extensions/logicBoards/nodes'

registerLogicNodeGroup(
  {
    id: 'info',
    label: 'World & Character Info',
    order: 4,
    subgroups: [
      { id: 'characters', label: 'Characters' },
      { id: 'groups', label: 'Groups' },
      { id: 'tags', label: 'Tags' },
      { id: 'factions', label: 'Factions' },
      { id: 'world', label: 'World' },
      { id: 'maps', label: 'Maps' }
    ]
  },
  'builtin'
)
