import { registerLogicNodeGroup } from '../../../../extensions/logicBoards/nodes'

registerLogicNodeGroup(
  {
    id: 'actions',
    label: 'World & Character Actions',
    order: 5,
    subgroups: [
      { id: 'characters', label: 'Characters' },
      { id: 'inventory', label: 'Inventory & Loot' },
      { id: 'factions', label: 'Factions' },
      { id: 'world', label: 'World' },
      { id: 'maps', label: 'Maps' },
      { id: 'encounters', label: 'Encounters & Services' }
    ]
  },
  'builtin'
)
