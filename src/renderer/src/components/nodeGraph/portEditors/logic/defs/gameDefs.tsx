import { useMemo } from 'react'
import { defTypes, type DefType } from '@shared/game/defs'
import { gameDefWidget } from '@shared/game/logicBoards/ports'
import { GameArtTile } from '../../../../../game/ui/GameArtTile'
import type { BrowseOption } from '../../../../ui'
import { useGameDefs } from '../../../../game/useGameDefs'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown, strOf } from '../PortPick'

/** Picks one game definition of `def` (Items, Abilities, Stats…), with its artwork. */
function makeGameDefPortEditor(def: DefType) {
  return function GameDefPortEditor({ spec, value, onChange }: PortEditorProps) {
    const { list } = useGameDefs(def.type)
    const options = useMemo<BrowseOption[]>(
      () =>
        (list ?? []).map((d) => ({
          value: d.id,
          label: d.name,
          group: def.plural,
          note: d.notes ? d.notes.slice(0, 64) : undefined,
          leading: <GameArtTile image={strOf(d.values.image)} label={d.name} size="xs" />
        })),
      [list]
    )
    return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
  }
}

for (const def of defTypes()) {
  if (def.port) registerPortEditor({ id: gameDefWidget(def.type), component: makeGameDefPortEditor(def) })
}
